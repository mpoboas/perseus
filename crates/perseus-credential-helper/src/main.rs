//! `perseus-credential-helper get|store|erase`
//!
//! Invoked by git (never by hand). The active Perseus profile arrives in the
//! `PERSEUS_PROFILE` environment variable, set by the app for the git commands it runs.
//! OAuth tokens that are about to expire are renewed here, so a long-lived session
//! keeps working without the user signing in again.
//!
//! When the app started git, the helper asks the app for the token instead of opening the
//! keychain itself. macOS authorises each program separately, and an app without a Developer ID
//! once per version, so a second reader would mean a second password prompt every time.

use std::io::{self, BufReader};
use std::process::ExitCode;

use perseus_askpass::{ENV_CREDENTIALS_PORT, ENV_CREDENTIALS_TOKEN, Kind, ask};
use perseus_credentials::http::UreqHttp;
use perseus_credentials::oauth::now_unix;
use perseus_credentials::protocol::{Op, run};
use perseus_credentials::refresh::{Refresher, default_lock_dir};
use perseus_credentials::{Credential, KeyringStore, SecretStore, StoreError};

/// The running app, which holds the token already (and renews it when it is due).
struct AppStore {
    port: u16,
    token: String,
}

impl AppStore {
    fn from_env() -> Option<Self> {
        Some(Self {
            port: std::env::var(ENV_CREDENTIALS_PORT).ok()?.parse().ok()?,
            token: std::env::var(ENV_CREDENTIALS_TOKEN).ok()?,
        })
    }
}

impl SecretStore for AppStore {
    fn get(&self, profile: &str, host: &str) -> Result<Option<Credential>, StoreError> {
        let question = format!("{profile}\n{host}");
        let Ok(answer) = ask(self.port, &self.token, &question, Kind::Secret) else {
            // The app is gone (it quit while git was running): read the keychain after all.
            return KeyringStore.get(profile, host);
        };
        let Some(answer) = answer else {
            return Ok(None);
        };
        let v: serde_json::Value = serde_json::from_str(&answer)
            .map_err(|_| StoreError::Backend("the app's answer was not understood".into()))?;
        if let Some(w) = v["warning"].as_str() {
            eprintln!("perseus-credential-helper: {w}");
        }
        Ok(match (v["username"].as_str(), v["token"].as_str()) {
            (Some(u), Some(t)) => Some(Credential::new(u, t)),
            _ => None,
        })
    }

    // Git's `store` and `erase` are ignored (see `protocol::run`), so nothing is ever written here.
    fn set(&self, _: &str, _: &str, _: &Credential) -> Result<(), StoreError> {
        Err(StoreError::Backend("read only".into()))
    }

    fn delete(&self, _: &str, _: &str) -> Result<(), StoreError> {
        Err(StoreError::Backend("read only".into()))
    }
}

fn main() -> ExitCode {
    let Some(op) = std::env::args().nth(1).as_deref().and_then(Op::parse) else {
        eprintln!("usage: perseus-credential-helper get|store|erase");
        return ExitCode::from(2);
    };
    let profile = std::env::var("PERSEUS_PROFILE").ok();

    let http = UreqHttp::new();
    let refresher = Refresher {
        http: &http,
        lock_dir: default_lock_dir(),
        now: now_unix(),
    };

    let app = AppStore::from_env();
    let store: &dyn SecretStore = match &app {
        Some(app) => app,
        None => &KeyringStore,
    };

    let stdin = io::stdin();
    let stdout = io::stdout();
    match run(
        op,
        BufReader::new(stdin.lock()),
        stdout.lock(),
        profile.as_deref(),
        store,
        Some(&refresher),
    ) {
        Ok(warning) => {
            if let Some(w) = warning {
                // Shown in git's output; never contains a token.
                eprintln!("perseus-credential-helper: {w}");
            }
            ExitCode::SUCCESS
        }
        Err(e) => {
            // The message never contains request values or secrets.
            eprintln!("perseus-credential-helper: {e}");
            ExitCode::FAILURE
        }
    }
}
