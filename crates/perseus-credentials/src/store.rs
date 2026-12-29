use std::collections::HashMap;
use std::fmt;
use std::sync::Mutex;
use std::time::Instant;

use serde::{Deserialize, Serialize};

use crate::oauth::now_unix;
use crate::refresh::needs_refresh;
use crate::validate;

const SERVICE: &str = "perseus";

/// What is needed to renew an OAuth access token without asking the user again.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OAuthState {
    /// Where to POST the refresh request; validated like every endpoint we contact.
    pub token_url: String,
    pub client_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refresh_token: Option<String>,
    /// Unix seconds. `None` means the access token does not expire (GitHub OAuth apps).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<u64>,
}

impl fmt::Debug for OAuthState {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("OAuthState")
            .field("token_url", &self.token_url)
            .field("client_id", &self.client_id)
            .field(
                "refresh_token",
                &self.refresh_token.as_ref().map(|_| "<redacted>"),
            )
            .field("expires_at", &self.expires_at)
            .finish()
    }
}

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Credential {
    pub username: String,
    pub token: String,
    /// Present for tokens obtained through an OAuth sign-in; absent for pasted tokens.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub oauth: Option<OAuthState>,
}

impl Credential {
    /// A plain token (personal access token, API token).
    pub fn new(username: impl Into<String>, token: impl Into<String>) -> Self {
        Self {
            username: username.into(),
            token: token.into(),
            oauth: None,
        }
    }
}

// Never print a token, even by accident in a log or panic message.
impl fmt::Debug for Credential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Credential")
            .field("username", &self.username)
            .field("token", &"<redacted>")
            .field("oauth", &self.oauth)
            .finish()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StoreError {
    /// A value failed validation and was not stored or looked up.
    Invalid(&'static str),
    /// The OS credential store reported a problem (locked, unavailable, ...).
    Backend(String),
}

impl fmt::Display for StoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            StoreError::Invalid(what) => write!(f, "invalid {what}"),
            StoreError::Backend(msg) => write!(f, "credential store error: {msg}"),
        }
    }
}

impl std::error::Error for StoreError {}

/// Tokens keyed by `(profile id, host)`.
pub trait SecretStore {
    fn get(&self, profile: &str, host: &str) -> Result<Option<Credential>, StoreError>;
    fn set(&self, profile: &str, host: &str, cred: &Credential) -> Result<(), StoreError>;
    /// Removing something that does not exist is not an error.
    fn delete(&self, profile: &str, host: &str) -> Result<(), StoreError>;
}

/// Validates the lookup key and returns the normalised host.
fn key(profile: &str, host: &str) -> Result<(String, String), StoreError> {
    if !validate::is_profile_id(profile) {
        return Err(StoreError::Invalid("profile id"));
    }
    let host = validate::host(host).ok_or(StoreError::Invalid("host"))?;
    Ok((format!("{profile}@{host}"), host))
}

fn check(cred: &Credential) -> Result<(), StoreError> {
    if !validate::is_plain_text(&cred.username) {
        return Err(StoreError::Invalid("username"));
    }
    if !validate::is_plain_text(&cred.token) {
        return Err(StoreError::Invalid("token"));
    }
    if let Some(o) = &cred.oauth {
        if !validate::endpoint_url(&o.token_url) {
            return Err(StoreError::Invalid("token endpoint"));
        }
        if !validate::is_plain_text(&o.client_id) {
            return Err(StoreError::Invalid("client id"));
        }
        if o.refresh_token
            .as_deref()
            .is_some_and(|r| !validate::is_plain_text(r))
        {
            return Err(StoreError::Invalid("refresh token"));
        }
    }
    Ok(())
}

/// The operating system's keychain. On macOS it is reached through Apple's `security` tool (see
/// `macos.rs`); elsewhere, and for what older versions stored on macOS, through its own interface.
pub struct KeyringStore;

fn native_entry(user: &str) -> Result<keyring::Entry, StoreError> {
    keyring::Entry::new(SERVICE, user).map_err(|e| StoreError::Backend(e.to_string()))
}

fn native_get(user: &str) -> Result<Option<String>, StoreError> {
    match native_entry(user)?.get_password() {
        Ok(json) => Ok(Some(json)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(StoreError::Backend(e.to_string())),
    }
}

fn native_set(user: &str, json: &str) -> Result<(), StoreError> {
    native_entry(user)?
        .set_password(json)
        .map_err(|e| StoreError::Backend(e.to_string()))
}

fn native_delete(user: &str) -> Result<(), StoreError> {
    match native_entry(user)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(StoreError::Backend(e.to_string())),
    }
}

#[cfg(not(target_os = "macos"))]
mod os {
    pub(super) use super::{native_delete as delete, native_get as get, native_set as set};
}

#[cfg(target_os = "macos")]
mod os {
    use super::{StoreError, native_delete, native_get, native_set};
    use crate::macos::{self, Failure};

    /// Not the name older versions used: an item keeps the access list it was made with, so theirs
    /// would go on asking even when `security` rewrites it.
    const SERVICE: &str = "perseus-git";

    fn backend(f: Failure) -> StoreError {
        StoreError::Backend(match f {
            Failure::TooLong => "the token is too long".into(),
            Failure::Tool(m) => m,
        })
    }

    pub fn get(user: &str) -> Result<Option<String>, StoreError> {
        if let Some(json) = macos::get(SERVICE, user).map_err(backend)? {
            return Ok(Some(json));
        }
        // Stored by an older version. macOS may ask one last time; then it moves over.
        let Some(json) = native_get(user)? else {
            return Ok(None);
        };
        if macos::set(SERVICE, user, &json).is_ok() {
            let _ = native_delete(user);
        }
        Ok(Some(json))
    }

    pub fn set(user: &str, json: &str) -> Result<(), StoreError> {
        match macos::set(SERVICE, user, json) {
            Ok(()) => {
                let _ = native_delete(user);
                Ok(())
            }
            // A few hosts give out very long tokens. Those keep the old way, prompts included.
            Err(Failure::TooLong) => {
                macos::delete(SERVICE, user).map_err(backend)?;
                native_set(user, json)
            }
            Err(e) => Err(backend(e)),
        }
    }

    pub fn delete(user: &str) -> Result<(), StoreError> {
        macos::delete(SERVICE, user).map_err(backend)?;
        native_delete(user)
    }
}

impl SecretStore for KeyringStore {
    fn get(&self, profile: &str, host: &str) -> Result<Option<Credential>, StoreError> {
        let (user, _) = key(profile, host)?;
        os::get(&user)?
            .map(|json| {
                serde_json::from_str(&json)
                    .map_err(|_| StoreError::Backend("stored credential is corrupt".into()))
            })
            .transpose()
    }

    fn set(&self, profile: &str, host: &str, cred: &Credential) -> Result<(), StoreError> {
        let (user, _) = key(profile, host)?;
        check(cred)?;
        os::set(
            &user,
            &serde_json::to_string(cred).expect("credential serialises"),
        )
    }

    fn delete(&self, profile: &str, host: &str) -> Result<(), StoreError> {
        let (user, _) = key(profile, host)?;
        os::delete(&user)
    }
}

/// How long a refusal by the keychain is remembered, so that saying no once is not followed by the
/// same question for every pull request, picture and fetch.
const REFUSAL_SECS: u64 = 10 * 60;

enum Remembered {
    Found(Credential),
    Refused(StoreError, Instant),
}

/// Reads each secret from the store behind it once and keeps it for the life of the process.
///
/// macOS may ask for the login password on every read it has not been told to always allow. The app
/// needs the token many times a minute, often from several threads at once, so one read has to serve
/// them all: the lock is held during the read, and whoever waited finds the answer.
pub struct CachedStore<S> {
    inner: S,
    seen: Mutex<HashMap<String, Remembered>>,
}

impl<S: SecretStore> CachedStore<S> {
    pub fn new(inner: S) -> Self {
        Self {
            inner,
            seen: Mutex::new(HashMap::new()),
        }
    }

    fn seen(&self) -> std::sync::MutexGuard<'_, HashMap<String, Remembered>> {
        self.seen.lock().unwrap_or_else(|e| e.into_inner())
    }
}

impl<S: SecretStore> SecretStore for CachedStore<S> {
    fn get(&self, profile: &str, host: &str) -> Result<Option<Credential>, StoreError> {
        let (user, _) = key(profile, host)?;
        let mut seen = self.seen();
        match seen.get(&user) {
            // A token that is due for renewal is read again: another Perseus may have renewed it.
            Some(Remembered::Found(c)) if !needs_refresh(c, now_unix()) => {
                return Ok(Some(c.clone()));
            }
            Some(Remembered::Refused(e, at)) if at.elapsed().as_secs() < REFUSAL_SECS => {
                return Err(e.clone());
            }
            _ => {}
        }
        let answer = self.inner.get(profile, host);
        match &answer {
            Ok(Some(c)) => {
                seen.insert(user, Remembered::Found(c.clone()));
            }
            Ok(None) => {
                seen.remove(&user);
            }
            Err(e) => {
                seen.insert(user, Remembered::Refused(e.clone(), Instant::now()));
            }
        }
        answer
    }

    fn set(&self, profile: &str, host: &str, cred: &Credential) -> Result<(), StoreError> {
        let (user, _) = key(profile, host)?;
        let mut seen = self.seen();
        seen.remove(&user);
        self.inner.set(profile, host, cred)?;
        seen.insert(user, Remembered::Found(cred.clone()));
        Ok(())
    }

    fn delete(&self, profile: &str, host: &str) -> Result<(), StoreError> {
        let (user, _) = key(profile, host)?;
        self.seen().remove(&user);
        self.inner.delete(profile, host)
    }
}

/// In-memory store for tests.
#[derive(Default)]
pub struct MemoryStore(Mutex<HashMap<String, Credential>>);

impl SecretStore for MemoryStore {
    fn get(&self, profile: &str, host: &str) -> Result<Option<Credential>, StoreError> {
        let (user, _) = key(profile, host)?;
        Ok(self.0.lock().unwrap().get(&user).cloned())
    }

    fn set(&self, profile: &str, host: &str, cred: &Credential) -> Result<(), StoreError> {
        let (user, _) = key(profile, host)?;
        check(cred)?;
        self.0.lock().unwrap().insert(user, cred.clone());
        Ok(())
    }

    fn delete(&self, profile: &str, host: &str) -> Result<(), StoreError> {
        let (user, _) = key(profile, host)?;
        self.0.lock().unwrap().remove(&user);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const P: &str = "0123456789abcdef0123456789abcdef";

    fn cred(token: &str) -> Credential {
        Credential::new("ada", token)
    }

    #[test]
    fn memory_store_roundtrip_and_isolation() {
        let s = MemoryStore::default();
        let other = "f".repeat(32);
        s.set(P, "GitHub.com", &cred("t1")).unwrap();

        assert_eq!(s.get(P, "github.com").unwrap(), Some(cred("t1")));
        assert_eq!(s.get(&other, "github.com").unwrap(), None);
        assert_eq!(s.get(P, "gitlab.com").unwrap(), None);

        s.delete(P, "github.com").unwrap();
        s.delete(P, "github.com").unwrap(); // idempotent
        assert_eq!(s.get(P, "github.com").unwrap(), None);
    }

    /// Counts reads, and refuses them when told to.
    #[derive(Default)]
    struct Counting {
        store: MemoryStore,
        reads: std::sync::atomic::AtomicUsize,
        refuse: bool,
    }

    impl SecretStore for Counting {
        fn get(&self, p: &str, h: &str) -> Result<Option<Credential>, StoreError> {
            self.reads.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            std::thread::sleep(std::time::Duration::from_millis(5));
            if self.refuse {
                return Err(StoreError::Backend("denied".into()));
            }
            self.store.get(p, h)
        }
        fn set(&self, p: &str, h: &str, c: &Credential) -> Result<(), StoreError> {
            self.store.set(p, h, c)
        }
        fn delete(&self, p: &str, h: &str) -> Result<(), StoreError> {
            self.store.delete(p, h)
        }
    }

    impl<S> CachedStore<S> {
        fn reads(&self) -> usize
        where
            S: std::borrow::Borrow<Counting>,
        {
            let c: &Counting = self.inner.borrow();
            c.reads.load(std::sync::atomic::Ordering::SeqCst)
        }
    }

    #[test]
    fn a_cached_secret_is_read_once_however_many_threads_ask() {
        let inner = Counting::default();
        inner.store.set(P, "github.com", &cred("t1")).unwrap();
        let s = CachedStore::new(inner);
        std::thread::scope(|scope| {
            for _ in 0..8 {
                scope.spawn(|| assert_eq!(s.get(P, "github.com").unwrap(), Some(cred("t1"))));
            }
        });
        assert_eq!(s.reads(), 1);

        // Signing in again and out again are seen at once.
        s.set(P, "github.com", &cred("t2")).unwrap();
        assert_eq!(s.get(P, "github.com").unwrap(), Some(cred("t2")));
        s.delete(P, "github.com").unwrap();
        assert_eq!(s.get(P, "github.com").unwrap(), None);
    }

    #[test]
    fn a_refusal_is_not_asked_about_again_until_a_new_sign_in() {
        let s = CachedStore::new(Counting {
            refuse: true,
            ..Default::default()
        });
        assert!(s.get(P, "github.com").is_err());
        assert!(s.get(P, "github.com").is_err());
        assert_eq!(s.reads(), 1);
        s.set(P, "github.com", &cred("new")).unwrap();
        assert_eq!(s.get(P, "github.com").unwrap(), Some(cred("new")));
    }

    #[test]
    fn a_token_due_for_renewal_is_read_again() {
        let mut due = cred("old");
        due.oauth = Some(OAuthState {
            token_url: "https://gitlab.com/oauth/token".into(),
            client_id: "cid".into(),
            refresh_token: Some("r".into()),
            expires_at: Some(1),
        });
        let inner = Counting::default();
        inner.store.set(P, "gitlab.com", &due).unwrap();
        let s = CachedStore::new(inner);
        s.get(P, "gitlab.com").unwrap();
        s.get(P, "gitlab.com").unwrap();
        assert_eq!(s.reads(), 2);
    }

    #[test]
    fn rejects_values_that_could_inject_protocol_lines() {
        let s = MemoryStore::default();
        for token in ["a\nhost=evil.com", "a\rb", "a\0b", ""] {
            assert_eq!(
                s.set(P, "github.com", &cred(token)),
                Err(StoreError::Invalid("token"))
            );
        }
        let bad_user = Credential::new("x\npassword=y", "t");
        assert_eq!(
            s.set(P, "github.com", &bad_user),
            Err(StoreError::Invalid("username"))
        );
        assert!(s.set("short", "github.com", &cred("t")).is_err());
        assert!(s.set(P, "bad host", &cred("t")).is_err());
    }

    #[test]
    fn oauth_state_is_validated() {
        let s = MemoryStore::default();
        let with = |token_url: &str, client_id: &str, refresh: Option<&str>| {
            let mut c = cred("t");
            c.oauth = Some(OAuthState {
                token_url: token_url.into(),
                client_id: client_id.into(),
                refresh_token: refresh.map(str::to_string),
                expires_at: Some(1),
            });
            c
        };
        let url = "https://gitlab.com/oauth/token";
        assert!(s.set(P, "gitlab.com", &with(url, "cid", Some("r"))).is_ok());
        assert_eq!(
            s.set(
                P,
                "gitlab.com",
                &with("http://evil.example/token", "cid", None)
            ),
            Err(StoreError::Invalid("token endpoint"))
        );
        assert_eq!(
            s.set(P, "gitlab.com", &with(url, "c\nid", None)),
            Err(StoreError::Invalid("client id"))
        );
        assert_eq!(
            s.set(P, "gitlab.com", &with(url, "cid", Some("r\nx"))),
            Err(StoreError::Invalid("refresh token"))
        );
    }

    #[test]
    fn old_stored_json_without_oauth_fields_still_loads() {
        let c: Credential = serde_json::from_str(r#"{"username":"ada","token":"t"}"#).unwrap();
        assert_eq!(c, cred("t"));
        // And plain tokens serialise without any oauth key.
        assert!(!serde_json::to_string(&c).unwrap().contains("oauth"));
    }

    #[test]
    fn debug_output_hides_every_secret() {
        let mut c = cred("super-secret-token");
        c.oauth = Some(OAuthState {
            token_url: "https://gitlab.com/oauth/token".into(),
            client_id: "cid".into(),
            refresh_token: Some("super-secret-refresh".into()),
            expires_at: None,
        });
        let shown = format!("{c:?}");
        assert!(!shown.contains("super-secret"));
        assert!(shown.contains("redacted"));
    }

    /// Talks to the real OS keychain. Run manually: `cargo test -p perseus-credentials -- --ignored`.
    #[test]
    #[ignore]
    fn keyring_store_roundtrip() {
        let profile = format!("{:032x}", std::process::id() as u128 * 7919);
        let s = KeyringStore;
        s.delete(&profile, "test.invalid").unwrap();
        assert_eq!(s.get(&profile, "test.invalid").unwrap(), None);

        let mut c = cred("kr-token");
        c.oauth = Some(OAuthState {
            token_url: "https://test.invalid/oauth/token".into(),
            client_id: "cid".into(),
            refresh_token: Some("kr-refresh".into()),
            expires_at: Some(42),
        });
        s.set(&profile, "test.invalid", &c).unwrap();
        assert_eq!(s.get(&profile, "test.invalid").unwrap(), Some(c));

        s.delete(&profile, "test.invalid").unwrap();
        assert_eq!(s.get(&profile, "test.invalid").unwrap(), None);
    }

    /// A token saved by an older version moves to where `security` keeps them. Real keychain, as above.
    #[cfg(target_os = "macos")]
    #[test]
    #[ignore]
    fn a_token_from_an_older_version_moves_over() {
        let profile = format!("{:032x}", std::process::id() as u128 * 104_729);
        let user = format!("{profile}@test.invalid");
        let long = cred(&"x".repeat(4000));
        native_set(&user, &serde_json::to_string(&cred("old")).unwrap()).unwrap();

        assert_eq!(
            KeyringStore.get(&profile, "test.invalid").unwrap(),
            Some(cred("old"))
        );
        assert_eq!(native_get(&user).unwrap(), None);
        assert!(crate::macos::get("perseus-git", &user).unwrap().is_some());

        // One too long for the tool falls back, and leaves nothing stale behind.
        KeyringStore.set(&profile, "test.invalid", &long).unwrap();
        assert_eq!(
            KeyringStore.get(&profile, "test.invalid").unwrap(),
            Some(long)
        );
        assert_eq!(crate::macos::get("perseus-git", &user).unwrap(), None);

        KeyringStore.delete(&profile, "test.invalid").unwrap();
        assert_eq!(KeyringStore.get(&profile, "test.invalid").unwrap(), None);
    }
}
