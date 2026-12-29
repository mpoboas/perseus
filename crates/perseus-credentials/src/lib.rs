//! Credential storage, OAuth, and the git credential-helper protocol for Perseus.
//!
//! Secrets live only in the operating system's keychain (Windows Credential
//! Manager, macOS Keychain, Secret Service on Linux), keyed by profile id and host.
//! The helper binary and the app share this crate so both agree on validation.

pub mod http;
#[cfg(target_os = "macos")]
mod macos;
pub mod oauth;
pub mod protocol;
pub mod refresh;
mod store;
pub mod validate;

pub use store::{
    CachedStore, Credential, KeyringStore, MemoryStore, OAuthState, SecretStore, StoreError,
};
