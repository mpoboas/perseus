mod askpass;
mod crashlog;
mod error;
pub mod git;
mod hosting;
mod ipc;
mod links;
mod profiles;
mod recents;
mod watcher;
mod window_state;

use std::sync::Arc;

use perseus_credentials::{CachedStore, KeyringStore};
use serde::Serialize;
use tauri::Manager;
use tauri_plugin_deep_link::DeepLinkExt;

use ipc::account_commands::{self, Folders};
use ipc::askpass_commands;
use ipc::channels::{self, AppState};
use ipc::extras_commands;
mod avatars;
use ipc::hosting_commands::{self, HostingState};
use ipc::link_commands;
use ipc::oauth_commands::{self, OAuthFlows};
use ipc::signing_commands::{self, DataDir};
use ipc::update_commands::{self, UpdateState};
use ipc::{
    commands, patch_commands, profile_commands, protocol, recent_commands, repo_commands,
    rewrite_commands, watch_commands,
};
use profiles::ProfileStore;
use recents::RecentStore;

#[derive(Serialize)]
struct AppInfo {
    name: &'static str,
    version: &'static str,
}

/// Page zoom, like a browser's: the web view lays the page out again at this scale, so the canvas
/// graph stays sharp. The webview sends what the user chose (`UiZoom` in Settings); the range is
/// checked here too, so a compromised page cannot ask for an unusable window.
#[tauri::command]
fn set_zoom(window: tauri::WebviewWindow, factor: f64) -> error::Result<()> {
    if !(0.5..=2.0).contains(&factor) {
        return Err(error::AppError::Internal(format!(
            "zoom {factor} is outside 50% to 200%"
        )));
    }
    window
        .set_zoom(factor)
        .map_err(|e| error::AppError::Internal(e.to_string()))
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        name: env!("CARGO_PKG_NAME"),
        version: env!("CARGO_PKG_VERSION"),
    }
}

/// Windows takes the taskbar button's icon from a slot of its own (the "big" icon) that
/// `set_icon`, which fills the title bar's small one, leaves empty: it would then fall back to the
/// executable's icon. This fills it with the same image.
#[cfg(windows)]
fn set_taskbar_icon(window: &tauri::WebviewWindow, icon: &tauri::image::Image<'_>) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateIcon, ICON_BIG, SendMessageW, WM_SETICON,
    };

    let (w, h) = (icon.width() as i32, icon.height() as i32);
    // Windows wants blue, green, red, alpha.
    let mut bgra = icon.rgba().to_vec();
    for px in bgra.as_chunks_mut::<4>().0 {
        px.swap(0, 2);
    }
    // The 1-bit "and" mask: rows are padded to whole 16-bit words; all zero, as the alpha channel does the cutting.
    let mask = vec![0u8; (w as usize).div_ceil(16) * 2 * h as usize];
    let Ok(hwnd) = window.hwnd() else {
        return;
    };
    // SAFETY: both buffers outlive the call and `CreateIcon` copies them. The icon handle is kept for
    // the life of the window on purpose (it is not destroyed), and `hwnd` is this window's own handle.
    unsafe {
        let hicon = CreateIcon(
            std::ptr::null_mut(),
            w,
            h,
            1,
            32,
            mask.as_ptr(),
            bgra.as_ptr(),
        );
        if !hicon.is_null() {
            SendMessageW(hwnd.0 as _, WM_SETICON, ICON_BIG as usize, hicon as isize);
        }
    }
}

/// WebView2's own `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`, added to wry's defaults. wry always
/// passes its defaults explicitly, and recent WebView2 runtimes then ignore the variable, so the
/// end-to-end tests' `--remote-debugging-port` never reached the browser. Honouring it here only
/// restores what WebView2 itself documents; without the variable the window is unchanged.
fn webview2_browser_args() -> Option<String> {
    let extra = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").ok()?;
    let extra = extra.trim();
    if extra.is_empty() {
        return None;
    }
    // wry's defaults (see `WebViewBuilderExtWindows::with_additional_browser_args`); autoplay is
    // on in Tauri's window defaults.
    Some(format!(
        "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
         --autoplay-policy=no-user-gesture-required {extra}"
    ))
}

/// The standard menu bar without *Close Window*: its ⌘W would close the whole app where the user
/// means the repository tab, which the web view handles.
#[cfg(target_os = "macos")]
fn mac_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{AboutMetadata, MenuBuilder, SubmenuBuilder};
    let info = app.package_info();
    let about = AboutMetadata {
        name: Some(info.name.clone()),
        version: Some(info.version.to_string()),
        ..Default::default()
    };
    MenuBuilder::new(app)
        .items(&[
            &SubmenuBuilder::new(app, &info.name)
                .about(Some(about))
                .separator()
                .services()
                .separator()
                .hide()
                .hide_others()
                .show_all()
                .separator()
                .quit()
                .build()?,
            &SubmenuBuilder::new(app, "Edit")
                .undo()
                .redo()
                .separator()
                .cut()
                .copy()
                .paste()
                .select_all()
                .build()?,
            &SubmenuBuilder::new(app, "View").fullscreen().build()?,
            &SubmenuBuilder::new(app, "Window")
                .minimize()
                .maximize()
                .build()?,
        ])
        .build()
}

pub fn run() {
    let mut builder = tauri::Builder::default();
    // A second launch (a `perseus-app://` link, or the shortcut again) hands over to the running
    // window instead of opening another. It must be registered first, and is skipped when
    // `PERSEUS_DATA_DIR` redirects the data (end-to-end tests run several copies side by side).
    if std::env::var_os("PERSEUS_DATA_DIR").is_none() {
        // With its `deep-link` feature the plugin passes the second launch's link on to
        // `on_open_url` below, so this only has to bring the window forward.
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            links::show_window(app);
        }));
    }
    #[cfg(target_os = "macos")]
    {
        builder = builder.menu(mac_menu);
    }
    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState::default())
        .manage(OAuthFlows::default())
        .manage(HostingState::default())
        .manage(links::LinkState::default())
        .manage(UpdateState::default())
        .setup(|app| {
            // Git and ssh ask their questions through this window.
            let broker = Arc::new(askpass::Broker::default());
            let mut env = Vec::new();
            // Git's credential helper asks this process for tokens, so that only one program ever
            // opens the keychain. The profiles are loaded a little further down.
            let known: Arc<std::sync::OnceLock<ProfileStore>> = Arc::default();
            let profiles = Arc::clone(&known);
            match perseus_askpass::Server::start(Arc::new(move |question, _| {
                profiles.get()?.answer_helper(question)
            })) {
                Ok(server) => env.extend(server.credentials_env()),
                Err(e) => eprintln!("perseus: git will read the keychain itself: {e}"),
            }
            if let Some(program) = askpass::program_path() {
                let handler_broker = Arc::clone(&broker);
                match perseus_askpass::Server::start(Arc::new(move |prompt, kind| {
                    handler_broker.ask(prompt, kind)
                })) {
                    Ok(server) => {
                        env.extend(server.env(&program.to_string_lossy()));
                        // Git Credential Manager would open its own window; questions should
                        // come through Perseus. It still supplies credentials it has stored.
                        env.push(("GCM_INTERACTIVE".into(), "never".into()));
                    }
                    Err(e) => eprintln!("perseus: prompts from git will not work: {e}"),
                }
            }
            git::cli::set_global_env(env);
            app.manage(broker);
            // Profile metadata lives in the app data dir; tokens stay in the OS keychain.
            // `PERSEUS_DATA_DIR` redirects it (end-to-end tests use a throwaway directory).
            let data_dir = match std::env::var_os("PERSEUS_DATA_DIR") {
                Some(dir) => std::path::PathBuf::from(dir),
                None => app.path().app_data_dir()?,
            };
            crashlog::install(&data_dir);
            app.manage(DataDir(data_dir.clone()));
            let profiles = ProfileStore::load(
                data_dir.join("profiles.json"),
                Arc::new(CachedStore::new(KeyringStore)),
            );
            let _ = known.set(profiles.clone());
            app.manage(profiles);
            app.manage(RecentStore::load(data_dir.join("recents.json")));
            app.manage(Folders::new(data_dir.join("last-folder.txt")));

            // The main window is built here rather than by Tauri from the configuration
            // (`"create": false`), so that WebView2 can be given extra arguments.
            let config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .ok_or("tauri.conf.json has no main window")?;
            let mut window = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?;
            if let Some(args) = webview2_browser_args() {
                window = window.additional_browser_args(&args);
            }
            // The repository tabs are the title bar. macOS keeps its traffic lights, drawn over the
            // web content; elsewhere the window has no frame and the tab row draws its own buttons.
            #[cfg(target_os = "macos")]
            {
                window = window
                    .title_bar_style(tauri::TitleBarStyle::Overlay)
                    .hidden_title(true)
                    // Centred on the names in the 43 px tab row.
                    .traffic_light_position(tauri::LogicalPosition::new(9.0, 21.0));
            }
            #[cfg(not(target_os = "macos"))]
            {
                window = window.decorations(false);
            }
            // Shown only once it is where it was left, so that it does not jump there.
            let state_file = data_dir.join("window.json");
            let state = window_state::load(&state_file);
            let window = window.visible(false).build()?;
            let placed =
                window_state::restore(&window, &state, &window_state::screens(app.handle()));
            if let Err(e) = placed {
                eprintln!("perseus: could not restore the window's size: {e}");
                window.show()?;
            }
            window_state::remember(&window, state_file, state);

            // The window (its title bar and its taskbar button) carries the white mark, which reads
            // on the dark chrome; the executable's own icon (`icons/icon.ico`) is the colour logo.
            if let Some(window) = app.get_webview_window("main")
                && let Ok(icon) =
                    tauri::image::Image::from_bytes(include_bytes!("../icons/window.png"))
            {
                let _ = window.set_icon(icon.clone());
                #[cfg(windows)]
                set_taskbar_icon(&window, &icon);
            }

            // Links that open a repository: the ones that started this launch, and later ones.
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                links::handle(
                    &handle,
                    event.urls().iter().map(ToString::to_string).collect(),
                );
            });
            let launched_with: Vec<String> = std::env::args().skip(1).collect();
            links::handle(app.handle(), launched_with);
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol(protocol::SCHEME, |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            // Patches come from a git subprocess: keep that off the protocol thread.
            tauri::async_runtime::spawn_blocking(move || {
                let state = app.state::<AppState>();
                responder.respond(protocol::handle(&state.repos, &request));
            });
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            set_zoom,
            channels::pick_and_open_repo,
            channels::close_repo,
            channels::stream_commits,
            channels::cancel_stream,
            commands::list_refs,
            commands::commit_detail,
            commands::commit_files,
            commands::repo_status,
            commands::stage_paths,
            commands::unstage_paths,
            commands::create_commit,
            commands::switch_ref,
            commands::new_branch,
            commands::run_git_op,
            commands::cancel_git_op,
            commands::git_action,
            commands::list_stashes,
            commands::list_remotes,
            commands::file_history,
            commands::file_blame,
            commands::commit_template,
            commands::search_commits,
            repo_commands::init_repo,
            repo_commands::clone_repo,
            repo_commands::open_in,
            rewrite_commands::list_conflicts,
            rewrite_commands::conflict_detail,
            rewrite_commands::resolve_conflict,
            rewrite_commands::rebase_plan,
            rewrite_commands::interactive_rebase,
            rewrite_commands::predict_merge,
            rewrite_commands::predict_pick,
            hosting_commands::hosting_info,
            hosting_commands::list_pull_requests,
            hosting_commands::create_pull_request,
            hosting_commands::merge_pull_request,
            hosting_commands::list_issues,
            hosting_commands::ci_state,
            hosting_commands::checkout_pull_request,
            hosting_commands::open_in_browser,
            askpass_commands::watch_askpass,
            askpass_commands::answer_askpass,
            extras_commands::list_submodules,
            extras_commands::update_submodules,
            extras_commands::add_submodule,
            extras_commands::flow_status,
            extras_commands::flow_init,
            extras_commands::flow_start,
            extras_commands::flow_finish,
            extras_commands::open_nested_repo,
            extras_commands::list_worktrees,
            extras_commands::add_worktree,
            extras_commands::remove_worktree,
            extras_commands::lfs_status,
            extras_commands::lfs_track,
            extras_commands::large_staged_files,
            extras_commands::activity_log,
            extras_commands::undo_snapshot,
            avatars::author_avatar,
            avatars::remote_avatar,
            extras_commands::undo_restore,
            commands::commit_signature,
            signing_commands::generate_ssh_key,
            patch_commands::export_patch,
            patch_commands::apply_patch_file,
            profile_commands::list_profiles,
            profile_commands::save_profile,
            profile_commands::set_gitconfig_sync,
            profile_commands::delete_profile,
            profile_commands::set_active_profile,
            profile_commands::set_credential,
            profile_commands::remove_credential,
            profile_commands::pick_ssh_key,
            oauth_commands::oauth_presets,
            oauth_commands::oauth_sign_in,
            oauth_commands::oauth_cancel,
            recent_commands::list_recent_repos,
            recent_commands::open_recent_repo,
            recent_commands::repo_overview,
            recent_commands::remove_recent_repo,
            recent_commands::set_repo_favorite,
            recent_commands::set_repo_alias,
            extras_commands::repo_stats,
            hosting_commands::fork_repository,
            account_commands::choose_folder,
            account_commands::host_accounts,
            account_commands::list_remote_repositories,
            account_commands::list_namespaces,
            account_commands::clone_from_host,
            account_commands::create_repository,
            link_commands::watch_links,
            link_commands::register_links,
            link_commands::links_registered,
            watch_commands::watch_repo,
            watch_commands::unwatch_repo,
            update_commands::check_update,
            update_commands::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
