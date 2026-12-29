//! OAuth sign-in (device flow) for GitHub and GitLab. The webview only ever sees the
//! short user code and the provider's page address; the tokens go straight from
//! the provider to the OS keychain without passing through the UI.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use perseus_credentials::http::UreqHttp;
use perseus_credentials::oauth::{Kind, OAuthError, Provider, now_unix, run_device_flow};
use serde::{Deserialize, Serialize};
use tauri::State;
use tauri::ipc::Channel;

use crate::error::{AppError, Result};
use crate::hosting::{Api, UreqApi};
use crate::ipc::commands::blocking;
use crate::ipc::profile_commands::{global_git, global_identity};
use crate::profiles::{ProfileInput, ProfileStore};

#[derive(Default)]
pub struct OAuthFlows {
    flows: Mutex<HashMap<u32, Arc<AtomicBool>>>,
}

/// Removes the flow from the registry however the sign-in ends.
struct FlowGuard<'a> {
    flows: &'a OAuthFlows,
    id: u32,
}

impl Drop for FlowGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut m) = self.flows.flows.lock() {
            m.remove(&self.id);
        }
    }
}

/// Client IDs are public identifiers (not secrets), so they may be compiled in. A
/// runtime environment variable overrides the compiled value for development.
fn configured_client_id(kind: Kind, host: &str) -> Option<String> {
    let (var, built_in, default_host) = match kind {
        Kind::GitHub => (
            "PERSEUS_GITHUB_CLIENT_ID",
            option_env!("PERSEUS_GITHUB_CLIENT_ID"),
            "github.com",
        ),
        Kind::GitLab => (
            "PERSEUS_GITLAB_CLIENT_ID",
            option_env!("PERSEUS_GITLAB_CLIENT_ID"),
            "gitlab.com",
        ),
    };
    // A built-in app is registered on the default host only; other hosts bring their own.
    if !host.eq_ignore_ascii_case(default_host) {
        return None;
    }
    std::env::var(var)
        .ok()
        .or_else(|| built_in.map(str::to_string))
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

/// An explicitly entered client ID wins over the configured one.
fn resolve_client_id(
    requested: Option<&str>,
    configured: Option<String>,
    host: &str,
) -> Result<String> {
    requested
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or(configured)
        .ok_or_else(|| {
            AppError::profile(format!(
                "No OAuth client ID is configured for {host}. Register an OAuth app there and paste its client ID."
            ))
        })
}

#[derive(Serialize)]
pub struct Preset {
    kind: Kind,
    label: &'static str,
    host: &'static str,
    /// Whether this build ships a client ID for the host (the ID itself stays in Rust).
    configured: bool,
}

#[tauri::command]
pub fn oauth_presets() -> Vec<Preset> {
    [
        (Kind::GitHub, "GitHub", "github.com"),
        (Kind::GitLab, "GitLab", "gitlab.com"),
    ]
    .into_iter()
    .map(|(kind, label, host)| Preset {
        kind,
        label,
        host,
        configured: configured_client_id(kind, host).is_some(),
    })
    .collect()
}

#[derive(Deserialize)]
pub struct SignInRequest {
    /// The profile that gets the token; without one, a profile is made from the account.
    profile_id: Option<String>,
    kind: Kind,
    host: String,
    client_id: Option<String>,
}

#[derive(Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum SignInEvent {
    /// The user must enter `user_code` on `verification_uri`. `opened` says whether
    /// we managed to open that page in their browser.
    Code {
        user_code: String,
        verification_uri: String,
        expires_in: u64,
        opened: bool,
        /// Whether the code is on the clipboard already.
        copied: bool,
    },
}

/// Sleeps for `d`, waking early when the flow is cancelled.
fn interruptible_sleep(d: Duration, cancel: &AtomicBool) {
    let end = Instant::now() + d;
    while Instant::now() < end && !cancel.load(Ordering::Relaxed) {
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// Puts the code on the clipboard with the system's own tool. The page cannot do it: it may only
/// write to the clipboard right after a click, and the code arrives a moment later. The code is not
/// a secret (it is on screen, and useless without the user's approval on the provider's page).
fn copy_code(code: &str) -> bool {
    use std::io::Write;
    use std::process::{Command, Stdio};
    let mut tool = if cfg!(target_os = "macos") {
        Command::new("/usr/bin/pbcopy")
    } else if cfg!(windows) {
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        Command::new(
            std::path::Path::new(&root)
                .join("System32")
                .join("clip.exe"),
        )
    } else if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        Command::new("wl-copy")
    } else {
        let mut c = Command::new("xclip");
        c.args(["-selection", "clipboard"]);
        c
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        tool.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let Ok(mut child) = tool
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    else {
        return false;
    };
    let written = child
        .stdin
        .take()
        .is_some_and(|mut i| i.write_all(code.as_bytes()).is_ok());
    child.wait().is_ok_and(|s| s.success()) && written
}

/// The signed-in account, as far as a new profile needs it.
#[derive(Debug, PartialEq, Eq)]
struct Account {
    login: String,
    name: String,
    email: String,
}

fn parse_account(kind: Kind, host: &str, v: &serde_json::Value) -> Option<Account> {
    let text = |k: &str| v[k].as_str().map(str::trim).filter(|s| !s.is_empty());
    let id = v["id"].as_u64()?;
    let login = text(match kind {
        Kind::GitHub => "login",
        Kind::GitLab => "username",
    })?;
    let email = match kind {
        Kind::GitHub => text("email"),
        Kind::GitLab => text("commit_email").or_else(|| text("email")),
    };
    Some(Account {
        login: login.to_string(),
        name: text("name").unwrap_or(login).to_string(),
        // The account's private address, which the host links to the account.
        email: email.map_or_else(
            || match kind {
                Kind::GitHub => format!("{id}+{login}@users.noreply.{host}"),
                Kind::GitLab => format!("{id}-{login}@users.noreply.{host}"),
            },
            str::to_string,
        ),
    })
}

fn account(provider: &Provider, token: &str) -> Option<Account> {
    let host = &provider.host;
    let url = match provider.kind {
        Kind::GitHub if host == "github.com" => "https://api.github.com/user".into(),
        Kind::GitHub => format!("https://{host}/api/v3/user"),
        Kind::GitLab => format!("https://{host}/api/v4/user"),
    };
    let resp = UreqApi::default()
        .request("GET", &url, Some(token), None, None)
        .ok()
        .filter(|r| r.status == 200)?;
    parse_account(provider.kind, host, &serde_json::from_str(&resp.body).ok()?)
}

/// Finds the profile that already commits with this identity, or makes one named after the account.
fn profile_for(store: &ProfileStore, name: String, email: String, login: &str) -> Result<String> {
    let known = store.snapshot()?.profiles;
    if let Some(p) = known
        .iter()
        .find(|p| p.user_email.eq_ignore_ascii_case(&email))
    {
        return Ok(p.id.clone());
    }
    let made = store.save(ProfileInput {
        id: None,
        name: login.to_string(),
        user_name: name,
        user_email: email,
        ssh_key: None,
        signing_format: None,
        signing_key: None,
        icon: None,
    })?;
    Ok(made.id)
}

/// Runs the whole sign-in and answers with the profile that now has the token. Resolves when the user approved (credential stored),
/// declined, cancelled, or the code expired.
#[tauri::command]
pub async fn oauth_sign_in(
    profiles: State<'_, ProfileStore>,
    flows: State<'_, OAuthFlows>,
    request: SignInRequest,
    flow_id: u32,
    on_event: Channel<SignInEvent>,
) -> Result<String> {
    let store = profiles.inner().clone();
    let cancel = Arc::new(AtomicBool::new(false));
    flows
        .flows
        .lock()
        .map_err(|_| AppError::Internal("oauth registry poisoned".into()))?
        .insert(flow_id, cancel.clone());
    // Held until the command returns, however the sign-in ends.
    let _guard = FlowGuard {
        flows: flows.inner(),
        id: flow_id,
    };

    blocking(move || {
        if let Some(id) = &request.profile_id
            && !store.snapshot()?.profiles.iter().any(|p| &p.id == id)
        {
            return Err(AppError::profile("profile no longer exists"));
        }
        let host = request.host.trim();
        let client_id = resolve_client_id(
            request.client_id.as_deref(),
            configured_client_id(request.kind, host),
            host,
        )?;
        let provider = Provider::new(request.kind, host, &client_id).map_err(AppError::profile)?;

        let sign_in = |provider: &Provider| {
            run_device_flow(
                &UreqHttp::new(),
                provider,
                &mut |c| {
                    let copied = copy_code(&c.user_code);
                    // The page address was validated to be on the provider's own host.
                    let opened = open::that_detached(&c.verification_uri).is_ok();
                    let _ = on_event.send(SignInEvent::Code {
                        user_code: c.user_code.clone(),
                        verification_uri: c.verification_uri.clone(),
                        expires_in: c.expires_in,
                        opened,
                        copied,
                    });
                    Ok(())
                },
                &cancel,
                &|d| interruptible_sleep(d, &cancel),
            )
        };
        let tokens = match sign_in(&provider) {
            // The GitLab application was registered without `api`: sign in for git access only
            // (no code was shown yet, because the refusal comes with the code request).
            Err(OAuthError::Provider(m))
                if provider.kind == Kind::GitLab && m == "invalid_scope" =>
            {
                sign_in(&provider.narrowed())
            }
            other => other,
        }
        .map_err(AppError::profile)?;

        let credential = provider.credential(&tokens, now_unix());
        let id = match request.profile_id {
            Some(id) => id,
            None => {
                let who = account(&provider, &credential.token).ok_or_else(|| {
                    AppError::profile(format!(
                        "Signed in, but {host} did not say which account it is. Try again."
                    ))
                })?;
                let (name, email) = global_identity();
                profile_for(
                    &store,
                    name.unwrap_or(who.name),
                    email.unwrap_or(who.email),
                    &who.login,
                )?
            }
        };
        store.set_oauth_credential(&id, &provider.host, credential)?;
        if store.active().is_none() {
            store.set_active(Some(&id))?;
            store.sync_gitconfig(&global_git())?;
        }
        Ok(id)
    })
    .await
}

#[tauri::command]
pub fn oauth_cancel(flows: State<'_, OAuthFlows>, flow_id: u32) {
    if let Ok(m) = flows.flows.lock()
        && let Some(flag) = m.get(&flow_id)
    {
        flag.store(true, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explicit_client_id_beats_the_configured_one() {
        let got =
            resolve_client_id(Some("  mine "), Some("built-in".into()), "github.com").unwrap();
        assert_eq!(got, "mine");
        let got = resolve_client_id(None, Some("built-in".into()), "github.com").unwrap();
        assert_eq!(got, "built-in");
        let got = resolve_client_id(Some("   "), Some("built-in".into()), "github.com").unwrap();
        assert_eq!(got, "built-in");
    }

    #[test]
    fn an_account_without_a_public_address_gets_its_private_one() {
        let gh = serde_json::json!({"id": 7, "login": "ada", "name": null, "email": null});
        assert_eq!(
            parse_account(Kind::GitHub, "github.com", &gh).unwrap(),
            Account {
                login: "ada".into(),
                name: "ada".into(),
                email: "7+ada@users.noreply.github.com".into(),
            }
        );
        let gl = serde_json::json!({"id": 7, "username": "ada", "name": "Ada L",
            "email": "a@x.com", "commit_email": "c@x.com"});
        let a = parse_account(Kind::GitLab, "gitlab.com", &gl).unwrap();
        assert_eq!((a.name.as_str(), a.email.as_str()), ("Ada L", "c@x.com"));
        assert!(parse_account(Kind::GitHub, "github.com", &serde_json::json!({})).is_none());
    }

    #[test]
    fn signing_in_reuses_the_profile_with_the_same_address() {
        let dir = tempfile::tempdir().unwrap();
        let store = ProfileStore::load(
            dir.path().join("profiles.json"),
            Arc::new(perseus_credentials::MemoryStore::default()),
        );
        let a = profile_for(&store, "Ada".into(), "ada@x.com".into(), "ada").unwrap();
        let b = profile_for(&store, "Ada".into(), "ADA@x.com".into(), "ada-work").unwrap();
        assert_eq!(a, b);
        assert_ne!(
            a,
            profile_for(&store, "Bob".into(), "bob@x.com".into(), "bob").unwrap()
        );
    }

    #[test]
    fn missing_client_id_explains_what_to_do() {
        let err = resolve_client_id(None, None, "git.corp.example")
            .unwrap_err()
            .to_string();
        assert!(err.contains("git.corp.example") && err.contains("client ID"));
    }

    #[test]
    fn built_in_ids_only_apply_to_the_default_host() {
        // SAFETY: only this test touches this variable.
        unsafe { std::env::set_var("PERSEUS_GITLAB_CLIENT_ID", "gl-built-in") };
        assert_eq!(
            configured_client_id(Kind::GitLab, "GitLab.com").as_deref(),
            Some("gl-built-in")
        );
        assert_eq!(
            configured_client_id(Kind::GitLab, "gitlab.corp.example"),
            None
        );
        unsafe { std::env::remove_var("PERSEUS_GITLAB_CLIENT_ID") };
    }
}
