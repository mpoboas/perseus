//! Updates from GitHub Releases (`plugins.updater` in tauri.conf.json). The check and the install
//! run here rather than through the updater plugin's own webview API, so the isolation hook keeps
//! allowing app commands only. A release's files are verified against the public key in the
//! config before anything is installed.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::error::{AppError, Result};

/// The update found by the last check, kept so the install fetches exactly what the user saw.
#[derive(Default)]
pub struct UpdateState(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct UpdateInfo {
    version: String,
    current_version: String,
    notes: Option<String>,
}

fn internal(e: impl std::fmt::Display) -> AppError {
    AppError::Internal(e.to_string())
}

/// Asks the release endpoint whether a newer version exists. `None` when Perseus is up to date.
#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    state: State<'_, UpdateState>,
) -> Result<Option<UpdateInfo>> {
    let update = app
        .updater()
        .map_err(internal)?
        .check()
        .await
        .map_err(internal)?;
    let info = update.as_ref().map(|u| UpdateInfo {
        version: u.version.clone(),
        current_version: u.current_version.clone(),
        notes: u.body.clone(),
    });
    *state.0.lock().map_err(internal)? = update;
    Ok(info)
}

/// Downloads and installs the update found by `check_update`, then starts the new version. On
/// Windows the installer closes Perseus itself and reopens it when it finishes.
#[tauri::command]
pub async fn install_update(app: AppHandle, state: State<'_, UpdateState>) -> Result<()> {
    let update = state
        .0
        .lock()
        .map_err(internal)?
        .take()
        .ok_or_else(|| AppError::Internal("no update to install; check again".into()))?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(internal)?;
    app.restart()
}
