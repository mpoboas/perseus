use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::error::{AppError, Result};
use crate::git::cli::Git;
use crate::ipc::commands::blocking;
use crate::profiles::{GitIdentity, Profile, ProfileInput, ProfileStore, ProfilesSnapshot};

// The webview never receives a token: it sends one when the user adds it, and only
// non-secret metadata (host, username) comes back. Commands that touch the keychain
// run on a blocking thread because the OS may stop to ask the user to unlock it.

/// The identity git already uses on this computer. A profile made by signing in keeps it, so that
/// signing in never changes who the user's commits are from.
pub fn global_identity() -> (Option<String>, Option<String>) {
    let own = GitIdentity::read(&global_git());
    (own.name, own.email)
}

/// Git outside any repository, for the user's own configuration.
pub fn global_git() -> Git {
    Git::new(std::env::home_dir().unwrap_or_default())
}

#[tauri::command]
pub async fn list_profiles(profiles: State<'_, ProfileStore>) -> Result<ProfilesSnapshot> {
    let store = profiles.inner().clone();
    blocking(move || {
        let mut snapshot = store.snapshot()?;
        (snapshot.git_name, snapshot.git_email) = match store.git_original() {
            Some(own) => (own.name, own.email),
            None => global_identity(),
        };
        Ok(snapshot)
    })
    .await
}

#[tauri::command]
pub async fn save_profile(
    profiles: State<'_, ProfileStore>,
    input: ProfileInput,
) -> Result<Profile> {
    let store = profiles.inner().clone();
    blocking(move || {
        let saved = store.save(input)?;
        store.sync_gitconfig(&global_git())?;
        Ok(saved)
    })
    .await
}

/// Whether the global Git configuration follows the active profile.
#[tauri::command]
pub async fn set_gitconfig_sync(profiles: State<'_, ProfileStore>, on: bool) -> Result<()> {
    let store = profiles.inner().clone();
    blocking(move || store.set_gitconfig_sync(on, &global_git())).await
}

#[tauri::command]
pub async fn delete_profile(profiles: State<'_, ProfileStore>, id: String) -> Result<()> {
    let store = profiles.inner().clone();
    blocking(move || {
        store.delete(&id)?;
        store.sync_gitconfig(&global_git())
    })
    .await
}

#[tauri::command]
pub async fn set_active_profile(
    profiles: State<'_, ProfileStore>,
    id: Option<String>,
) -> Result<()> {
    let store = profiles.inner().clone();
    blocking(move || {
        store.set_active(id.as_deref())?;
        store.sync_gitconfig(&global_git())
    })
    .await
}

#[tauri::command]
pub async fn set_credential(
    profiles: State<'_, ProfileStore>,
    id: String,
    host: String,
    username: String,
    token: String,
) -> Result<()> {
    let store = profiles.inner().clone();
    blocking(move || store.set_credential(&id, &host, &username, &token)).await
}

#[tauri::command]
pub async fn remove_credential(
    profiles: State<'_, ProfileStore>,
    id: String,
    host: String,
) -> Result<()> {
    let store = profiles.inner().clone();
    blocking(move || store.remove_credential(&id, &host)).await
}

/// Native file picker for an SSH private key, opened in `~/.ssh` when it exists.
#[tauri::command]
pub async fn pick_ssh_key(app: AppHandle) -> Result<Option<String>> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = app.dialog().file();
        if let Some(ssh) = std::env::home_dir().map(|h| h.join(".ssh"))
            && ssh.is_dir()
        {
            dialog = dialog.set_directory(ssh);
        }
        dialog.blocking_pick_file()
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    picked
        .map(|p| {
            p.into_path()
                .map(|p| p.to_string_lossy().into_owned())
                .map_err(|e| AppError::Internal(e.to_string()))
        })
        .transpose()
}
