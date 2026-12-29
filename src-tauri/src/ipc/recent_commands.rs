use std::path::Path;

use tauri::State;

use crate::error::{AppError, Result};
use crate::git::cli::Git;
use crate::git::repo::RepoInfo;
use crate::git::status::{self, Overview};
use crate::ipc::channels::AppState;
use crate::ipc::commands::blocking;
use crate::recents::{RecentStore, RecentView};

#[tauri::command]
pub fn list_recent_repos(recents: State<'_, RecentStore>) -> Result<Vec<RecentView>> {
    recents.list()
}

/// Opens a repository from the recents list. Only paths already in the list are accepted:
/// the webview cannot use this command to open anything else.
#[tauri::command]
pub fn open_recent_repo(
    state: State<'_, AppState>,
    recents: State<'_, RecentStore>,
    path: String,
) -> Result<RepoInfo> {
    if !recents.contains(&path) {
        return Err(AppError::Git(
            "that repository is not in your recent list".into(),
        ));
    }
    if !Path::new(&path).is_dir() {
        return Err(AppError::Git("that folder no longer exists".into()));
    }
    let info = state.repos.open(Path::new(&path))?;
    recents.touch(&info.path.to_string_lossy(), &info.name)?;
    Ok(info)
}

/// Branch and number of changes of a repository from the list, without opening it.
#[tauri::command]
pub async fn repo_overview(recents: State<'_, RecentStore>, path: String) -> Result<Overview> {
    if !recents.contains(&path) {
        return Err(AppError::Git(
            "that repository is not in your recent list".into(),
        ));
    }
    blocking(move || status::overview(&Git::new(path))).await
}

/// Marks a repository from the list as a favorite (or not). Paths outside the list are refused.
#[tauri::command]
pub fn set_repo_favorite(
    recents: State<'_, RecentStore>,
    path: String,
    favorite: bool,
) -> Result<()> {
    recents.set_favorite(&path, favorite)
}

/// Names a repository from the list for display; blank clears the name.
#[tauri::command]
pub fn set_repo_alias(
    recents: State<'_, RecentStore>,
    path: String,
    alias: Option<String>,
) -> Result<()> {
    recents.set_alias(&path, alias.as_deref())
}

#[tauri::command]
pub fn remove_recent_repo(recents: State<'_, RecentStore>, path: String) -> Result<()> {
    recents.remove(&path)
}
