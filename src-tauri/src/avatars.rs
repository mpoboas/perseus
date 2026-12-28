//! Profile pictures for commit authors.
//!
//! Where a picture can come from, in the order Perseus tries them:
//!
//! 1. a `…@users.noreply.github.com` address names the account (`ID+login@` or `login@`);
//! 2. the address of a profile that is signed in to GitHub uses that account's picture;
//! 3. for a GitHub repository, GitHub's own commit records: the account GitHub has linked to the
//!    address, which works even when it is private. One request covers the recent authors, so a
//!    commit that was never pushed does not leave its author without a picture;
//! 4. only when the user turned it on, Gravatar. That sends a hash of the address to a third party,
//!    which is why it is off by default.
//!
//! Every URL is assembled here from validated parts (digits, a GitHub login, a commit id), the
//! downloaded bytes are capped and must be an image, and the webview only ever receives a `data:`
//! URL, so the content-security policy does not need to allow any remote image source.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use tauri::State;

use crate::error::Result;
use crate::git::repo::RepoId;
use crate::hosting::{Kind, RepoRef};
use crate::ipc::channels::AppState;
use crate::ipc::commands::blocking;
use crate::ipc::hosting_commands::repo_ref;
use crate::ipc::signing_commands::DataDir;
use crate::profiles::ProfileStore;

const MAX_BYTES: u64 = 256 * 1024;
const NOREPLY: &str = "@users.noreply.github.com";

/// Where a picture for an e-mail address can be fetched from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Source {
    /// `https://avatars.githubusercontent.com/u/<id>`
    GithubId(u64),
    /// `https://github.com/<login>.png`, which redirects to the account's picture.
    GithubLogin(String),
}

fn valid_login(login: &str) -> bool {
    !login.is_empty()
        && login.len() <= 39
        && !login.starts_with('-')
        && !login.ends_with('-')
        && login.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// Understands GitHub's private addresses; anything else is not a source Perseus will use.
pub fn source_for(email: &str) -> Option<Source> {
    let email = email.trim().to_ascii_lowercase();
    let local = email.strip_suffix(NOREPLY)?;
    if let Some((id, login)) = local.split_once('+') {
        let id = id.parse::<u64>().ok().filter(|_| valid_login(login));
        return id.map(Source::GithubId);
    }
    valid_login(local).then(|| Source::GithubLogin(local.to_string()))
}

fn url_for(source: &Source) -> String {
    match source {
        Source::GithubId(id) => format!("https://avatars.githubusercontent.com/u/{id}?s=64"),
        Source::GithubLogin(login) => format!("https://github.com/{login}.png?size=64"),
    }
}

const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/// Standard base64 with padding (small enough not to need a dependency).
fn base64(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (u32::from(chunk[0]) << 16)
            | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8)
            | u32::from(*chunk.get(2).unwrap_or(&0));
        out.push(TABLE[(n >> 18) as usize & 63] as char);
        out.push(TABLE[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 {
            TABLE[(n >> 6) as usize & 63] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[n as usize & 63] as char
        } else {
            '='
        });
    }
    out
}

fn agent() -> ureq::Agent {
    use ureq::tls::{RootCerts, TlsConfig};
    ureq::Agent::config_builder()
        .max_redirects(3)
        .timeout_global(Some(Duration::from_secs(8)))
        .tls_config(
            TlsConfig::builder()
                .root_certs(RootCerts::PlatformVerifier)
                .build(),
        )
        .user_agent("Perseus")
        .build()
        .into()
}

/// Downloads a picture and returns it as a `data:` URL. `None` for anything that is not a small
/// image (a missing account, an error page, a huge file).
fn download(url: &str) -> Option<String> {
    let mut resp = agent().get(url).header("Accept", "image/*").call().ok()?;
    let kind = resp
        .headers()
        .get("content-type")?
        .to_str()
        .ok()?
        .split(';')
        .next()?
        .trim()
        .to_ascii_lowercase();
    if !matches!(
        kind.as_str(),
        "image/png" | "image/jpeg" | "image/gif" | "image/webp"
    ) {
        return None;
    }
    let bytes = resp
        .body_mut()
        .with_config()
        .limit(MAX_BYTES)
        .read_to_vec()
        .ok()?;
    Some(format!("data:{kind};base64,{}", base64(&bytes)))
}

/// The signed-in account's picture, when some profile has this address and is signed in to GitHub.
fn own_picture(profiles: &ProfileStore, email: &str) -> Option<String> {
    let known = profiles.snapshot().ok()?.profiles;
    let owner = known.iter().find(|p| {
        p.user_email.trim().eq_ignore_ascii_case(email)
            && p.credentials.iter().any(|c| c.host == "github.com")
    })?;
    let token = profiles
        .fresh(&owner.id, "github.com")
        .ok()?
        .credential?
        .token;
    let Answer::Json(json) = api_get("https://api.github.com/user", Some(&token)) else {
        return None;
    };
    download(&checked_avatar_url(json.get("avatar_url")?.as_str()?)?)
}

/// How a lookup ended: with a picture, with "this person has none", or with a failure that may
/// pass (rate limit, offline) and so must not be remembered.
enum Lookup {
    Found(String),
    NoPicture,
    Retry,
}

fn api_agent() -> ureq::Agent {
    use ureq::tls::{RootCerts, TlsConfig};
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(10)))
        .tls_config(
            TlsConfig::builder()
                .root_certs(RootCerts::PlatformVerifier)
                .build(),
        )
        .user_agent("Perseus")
        .build()
        .into()
}

/// `owner/repo` with nothing that could change the URL's meaning.
fn plain_repo_path(path: &str) -> Option<(&str, &str)> {
    let (owner, repo) = path.split_once('/')?;
    let ok = |s: &str| {
        !s.is_empty()
            && s.len() <= 100
            && s != "."
            && s != ".."
            && s.chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    };
    (ok(owner) && ok(repo)).then_some((owner, repo))
}

enum Answer {
    Json(serde_json::Value),
    /// GitHub does not know the thing asked about (an unpushed commit, a private repository).
    Unknown,
    /// Offline, rate limited or broken: worth asking again later.
    Failed,
}

fn api_get(url: &str, token: Option<&str>) -> Answer {
    let mut req = api_agent()
        .get(url)
        .header("Accept", "application/vnd.github+json");
    if let Some(t) = token {
        req = req.header("Authorization", format!("Bearer {t}"));
    }
    let Ok(mut resp) = req.call() else {
        return Answer::Failed;
    };
    match resp.status().as_u16() {
        200 => {}
        404 | 409 | 422 => return Answer::Unknown,
        _ => return Answer::Failed,
    }
    resp.body_mut()
        .with_config()
        .limit(4 * 1024 * 1024)
        .read_to_string()
        .ok()
        .and_then(|b| serde_json::from_str(&b).ok())
        .map_or(Answer::Failed, Answer::Json)
}

/// Every author and committer in GitHub's commit records with the picture of the account GitHub
/// linked to them, by lower-case address.
fn people(json: &serde_json::Value) -> HashMap<String, String> {
    let one = std::slice::from_ref(json);
    let commits = json.as_array().map_or(one, Vec::as_slice);
    let mut out = HashMap::new();
    for commit in commits {
        for role in ["author", "committer"] {
            let email = commit.pointer(&format!("/commit/{role}/email"));
            let picture = commit.pointer(&format!("/{role}/avatar_url"));
            if let (Some(email), Some(url)) = (
                email.and_then(|v| v.as_str()),
                picture
                    .and_then(|v| v.as_str())
                    .and_then(checked_avatar_url),
            ) {
                out.entry(email.trim().to_ascii_lowercase()).or_insert(url);
            }
        }
    }
    out
}

fn percent_encode(text: &str) -> String {
    url::form_urlencoded::byte_serialize(text.as_bytes()).collect()
}

/// How long the list of a repository's recent authors is reused before it is asked for again.
const PEOPLE_TTL: Duration = Duration::from_secs(15 * 60);

type People = HashMap<String, (Instant, HashMap<String, String>)>;

/// The repository's recent authors, fetched in one request the first time anybody is asked about.
/// The lock is held meanwhile, so that the first screenful of commits does not send several.
fn recent_people(token: Option<&str>, owner: &str, name: &str) -> HashMap<String, String> {
    static PEOPLE: OnceLock<Mutex<People>> = OnceLock::new();
    let mut known = PEOPLE
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let key = format!("{owner}/{name}|{}", token.is_some());
    if let Some((at, p)) = known.get(&key)
        && at.elapsed() < PEOPLE_TTL
    {
        return p.clone();
    }
    let url = format!("https://api.github.com/repos/{owner}/{name}/commits?per_page=100");
    match api_get(&url, token) {
        Answer::Json(json) => {
            let p = people(&json);
            known.insert(key, (Instant::now(), p.clone()));
            p
        }
        Answer::Unknown => {
            known.insert(key, (Instant::now(), HashMap::new()));
            HashMap::new()
        }
        Answer::Failed => HashMap::new(),
    }
}

/// The picture of the GitHub account behind an address, from the repository's commit records: the
/// recent commits, then any commit with that address, then the very commit on screen (which may be
/// on a branch the first two do not cover).
fn repo_picture(token: Option<&str>, repo: &RepoRef, email: &str, sha: Option<&str>) -> Lookup {
    let Some((owner, name)) = plain_repo_path(&repo.path) else {
        return Lookup::NoPicture;
    };
    let fetch = |url: &str| download(url).map_or(Lookup::Retry, Lookup::Found);
    if let Some(url) = recent_people(token, owner, name).get(email) {
        return fetch(url);
    }
    let base = format!("https://api.github.com/repos/{owner}/{name}/commits");
    let mut asks = vec![format!(
        "{base}?per_page=1&author={}",
        percent_encode(email)
    )];
    if let Some(sha) = sha.filter(|s| s.len() == 40 && s.chars().all(|c| c.is_ascii_hexdigit())) {
        asks.push(format!("{base}/{sha}"));
    }
    for url in asks {
        match api_get(&url, token) {
            Answer::Json(json) => {
                if let Some(url) = people(&json).get(email) {
                    return fetch(url);
                }
            }
            Answer::Unknown => {}
            Answer::Failed => return Lookup::Retry,
        }
    }
    Lookup::NoPicture
}

/// Only GitHub's own picture host, whatever a response says, plus a size.
fn checked_avatar_url(url: &str) -> Option<String> {
    let rest = url.strip_prefix("https://avatars.githubusercontent.com/")?;
    if rest.contains(['\\', '@', ' ', '#']) {
        return None;
    }
    let sep = if url.contains('?') { '&' } else { '?' };
    Some(format!("{url}{sep}s=64"))
}

fn gravatar_url(email: &str) -> String {
    let digest = Sha256::digest(email.trim().to_ascii_lowercase().as_bytes());
    let hex: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    format!("https://www.gravatar.com/avatar/{hex}?s=64&d=404")
}

type Cache = Mutex<HashMap<String, String>>;

fn cache() -> &'static Cache {
    static CACHE: OnceLock<Cache> = OnceLock::new();
    CACHE.get_or_init(Default::default)
}

/// Pictures on disk are used without asking for this long, and as a stand-in when offline after it.
const DISK_TTL: Duration = Duration::from_secs(7 * 24 * 3600);

/// Pictures found earlier, one file each, named by a hash so that no address is written to disk.
struct Disk(PathBuf);

impl Disk {
    fn file(&self, key: &str) -> PathBuf {
        let digest = Sha256::digest(key.as_bytes());
        let hex: String = digest.iter().map(|b| format!("{b:02x}")).collect();
        self.0.join(hex)
    }

    /// The picture and whether it is still fresh.
    fn get(&self, key: &str) -> Option<(String, bool)> {
        let path = self.file(key);
        let data = std::fs::read_to_string(&path).ok()?;
        if !data.starts_with("data:image/") {
            return None;
        }
        let age = std::fs::metadata(&path)
            .ok()?
            .modified()
            .ok()?
            .elapsed()
            .unwrap_or_default();
        Some((data, age < DISK_TTL))
    }

    fn put(&self, key: &str, data: &str) {
        let _ = std::fs::create_dir_all(&self.0);
        let _ = std::fs::write(self.file(key), data);
    }
}

/// Serves `key` from memory or disk, or runs `find` and remembers what it found. Only pictures are
/// remembered: somebody without one may have one after the next push or sign-in.
fn remembered(disk: &Disk, key: &str, find: impl FnOnce() -> Option<String>) -> Option<String> {
    if let Some(hit) = cache().lock().ok().and_then(|c| c.get(key).cloned()) {
        return Some(hit);
    }
    let stored = disk.get(key);
    let found = match stored {
        Some((data, true)) => Some(data),
        stale => match find() {
            Some(data) => {
                disk.put(key, &data);
                Some(data)
            }
            None => stale.map(|(data, _)| data),
        },
    }?;
    if let Ok(mut c) = cache().lock() {
        c.insert(key.to_string(), found.clone());
    }
    Some(found)
}

#[derive(serde::Serialize)]
pub struct Picture {
    /// A `data:` URL, or `None` when there is none to show.
    url: Option<String>,
    /// The lookup failed in a way that may pass (offline, rate limit).
    retry: bool,
}

/// The author's picture. Works without a repository or commit too (the user's own picture beside
/// the profile), just with fewer places to look.
#[tauri::command]
pub async fn author_avatar(
    state: State<'_, AppState>,
    profiles: State<'_, ProfileStore>,
    data_dir: State<'_, DataDir>,
    repo_id: Option<RepoId>,
    email: String,
    sha: Option<String>,
    gravatar: bool,
) -> Result<Picture> {
    let email = email.trim().to_ascii_lowercase();
    if email.is_empty() || email.len() > 254 {
        return Ok(Picture {
            url: None,
            retry: false,
        });
    }
    let git = repo_id.map(|id| state.repos.git(id)).transpose()?;
    let profiles = profiles.inner().clone();
    let disk = Disk(data_dir.0.join("avatars"));
    blocking(move || {
        let mut retry = false;
        let url = remembered(&disk, &format!("{email}|{gravatar}"), || {
            if let Some(source) = source_for(&email) {
                let found = download(&url_for(&source));
                retry = found.is_none();
                return found;
            }
            if let Some(d) = own_picture(&profiles, &email) {
                return Some(d);
            }
            let repo = git.as_ref().and_then(|g| repo_ref(g).ok().flatten());
            if let Some(repo) = repo.filter(|r| r.kind == Kind::GitHub && r.host == "github.com") {
                let token = profiles.fresh_token("github.com").ok().flatten();
                match repo_picture(token.as_deref(), &repo, &email, sha.as_deref()) {
                    Lookup::Found(d) => return Some(d),
                    Lookup::NoPicture => {}
                    Lookup::Retry => retry = true,
                }
            }
            gravatar.then(|| download(&gravatar_url(&email))).flatten()
        });
        Ok(Picture { url, retry })
    })
    .await
}

/// The picture of the account that owns the repository's GitHub remote (what GitKraken shows
/// beside a branch that exists on the remote).
#[tauri::command]
pub async fn remote_avatar(
    state: State<'_, AppState>,
    data_dir: State<'_, DataDir>,
    repo_id: RepoId,
) -> Result<Option<String>> {
    let disk = Disk(data_dir.0.join("avatars"));
    let git = state.repos.git(repo_id)?;
    blocking(move || {
        let Some(repo) =
            repo_ref(&git)?.filter(|r| r.kind == Kind::GitHub && r.host == "github.com")
        else {
            return Ok(None);
        };
        let Some((owner, _)) = plain_repo_path(&repo.path) else {
            return Ok(None);
        };
        if !valid_login(owner) {
            return Ok(None);
        }
        let key = format!("owner:{}", owner.to_ascii_lowercase());
        Ok(remembered(&disk, &key, || {
            download(&format!("https://github.com/{owner}.png?size=64"))
        }))
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn github_private_addresses_name_the_account() {
        assert_eq!(
            source_for("128170854+mpoboas@users.noreply.github.com"),
            Some(Source::GithubId(128170854))
        );
        assert_eq!(
            source_for("Octocat@users.noreply.github.com"),
            Some(Source::GithubLogin("octocat".into()))
        );
    }

    #[test]
    fn anything_else_is_not_looked_up() {
        for e in [
            "me@example.com",
            "x+y@users.noreply.gitlab.com",
            "../evil@users.noreply.github.com",
            "1+a b@users.noreply.github.com",
            "abc+login@users.noreply.github.com",
            "-bad@users.noreply.github.com",
            "@users.noreply.github.com",
        ] {
            assert_eq!(source_for(e), None, "{e}");
        }
    }

    #[test]
    fn urls_only_point_at_github() {
        assert_eq!(
            url_for(&Source::GithubId(7)),
            "https://avatars.githubusercontent.com/u/7?s=64"
        );
        assert_eq!(
            url_for(&Source::GithubLogin("a-b".into())),
            "https://github.com/a-b.png?size=64"
        );
    }

    #[test]
    fn picture_urls_must_stay_on_githubs_picture_host() {
        assert!(
            checked_avatar_url("https://avatars.githubusercontent.com/u/1?v=4")
                .unwrap()
                .ends_with("&s=64")
        );
        for bad in [
            "https://evil.example/u/1",
            "http://avatars.githubusercontent.com/u/1",
            "https://avatars.githubusercontent.com@evil.example/u/1",
            "https://avatars.githubusercontent.com/u/1 x",
        ] {
            assert_eq!(checked_avatar_url(bad), None, "{bad}");
        }
    }

    #[test]
    fn one_answer_names_every_linked_author() {
        let list = serde_json::json!([
            {"commit": {"author": {"email": "Ada@Example.com"}, "committer": {"email": "noreply@github.com"}},
             "author": {"avatar_url": "https://avatars.githubusercontent.com/u/1?v=4"}, "committer": null},
            {"commit": {"author": {"email": "bob@example.com"}},
             "author": {"avatar_url": "https://evil.example/u/2"}},
            {"commit": {"author": {"email": "unlinked@example.com"}}, "author": null},
        ]);
        let p = people(&list);
        assert_eq!(p.len(), 1);
        assert!(p["ada@example.com"].starts_with("https://avatars.githubusercontent.com/u/1"));
        // A single commit record reads the same way.
        assert_eq!(people(&list[0]).len(), 1);
        assert!(people(&serde_json::json!({"message": "x"})).is_empty());
        assert_eq!(percent_encode("a+b@x.com&c=d"), "a%2Bb%40x.com%26c%3Dd");
    }

    #[test]
    fn pictures_survive_a_restart_and_misses_are_not_remembered() {
        let dir = tempfile::tempdir().unwrap();
        let disk = Disk(dir.path().join("avatars"));
        let key = "restart@example.com|false";
        assert_eq!(remembered(&disk, key, || None), None);
        let png = "data:image/png;base64,AA==".to_string();
        assert_eq!(
            remembered(&disk, key, || Some(png.clone())),
            Some(png.clone())
        );
        cache().lock().unwrap().remove(key); // as after a restart
        assert_eq!(
            remembered(&disk, key, || panic!("asked again")),
            Some(png.clone())
        );
        let name = disk.file(key);
        assert!(!name.to_string_lossy().contains("restart"));
        // Something else in the file is not handed to the page.
        cache().lock().unwrap().remove(key);
        std::fs::write(name, "<script>").unwrap();
        assert_eq!(remembered(&disk, key, || None), None);
    }

    #[test]
    fn repository_paths_cannot_change_the_api_url() {
        assert_eq!(
            plain_repo_path("octo/hello.world"),
            Some(("octo", "hello.world"))
        );
        for bad in ["a", "a/b/c", "../x", "a/..", "a b/c", "a/b?x", ""] {
            assert_eq!(plain_repo_path(bad), None, "{bad}");
        }
    }

    #[test]
    fn gravatar_hashes_the_trimmed_lowercase_address() {
        assert_eq!(
            gravatar_url(" Me@Example.com "),
            gravatar_url("me@example.com")
        );
        assert!(gravatar_url("a@b.c").starts_with("https://www.gravatar.com/avatar/"));
        assert!(gravatar_url("a@b.c").ends_with("?s=64&d=404"));
    }

    #[test]
    fn base64_matches_the_standard_encoding() {
        assert_eq!(base64(b""), "");
        assert_eq!(base64(b"f"), "Zg==");
        assert_eq!(base64(b"fo"), "Zm8=");
        assert_eq!(base64(b"foo"), "Zm9v");
        assert_eq!(base64(b"foobar"), "Zm9vYmFy");
    }
}
