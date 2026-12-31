//! The window opens where it was, and as big as it was, the last time. The first time it fills the screen.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{WebviewWindow, WindowEvent};

/// How long the window has to be left alone before its place is written down.
const SETTLE: Duration = Duration::from_millis(400);
/// How much of the title bar must be on a screen for the window to be reachable.
const REACHABLE: f64 = 100.0;

/// A rectangle on the desktop. The size is in logical pixels. So is the position on macOS, where the
/// desktop is measured in points; elsewhere it is in the physical pixels the desktop is measured in.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct WindowState {
    /// Where the window is when it is neither maximized nor full screen.
    pub normal: Option<Rect>,
    pub maximized: bool,
    pub fullscreen: bool,
}

impl Default for WindowState {
    fn default() -> Self {
        Self {
            normal: None,
            maximized: true,
            fullscreen: false,
        }
    }
}

/// Reads the saved state. A missing or damaged file counts as a first launch.
pub fn load(path: &std::path::Path) -> WindowState {
    let mut state: WindowState = std::fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    state.normal = state.normal.filter(|r| {
        [r.x, r.y, r.width, r.height].iter().all(|v| v.is_finite())
            && r.width >= 200.0
            && r.height >= 200.0
    });
    state
}

/// Whether the top of the window can be reached on one of the screens (one may be unplugged by now).
pub fn reachable(window: &Rect, screens: &[Rect]) -> bool {
    screens.iter().any(|s| {
        let across = (window.x + window.width).min(s.x + s.width) - window.x.max(s.x);
        across >= REACHABLE && window.y >= s.y - 1.0 && window.y <= s.y + s.height - REACHABLE
    })
}

/// The scale between the pixels Tauri reports positions in and the ones a [`Rect`] keeps.
fn position_scale(scale: f64) -> f64 {
    if cfg!(target_os = "macos") {
        scale
    } else {
        1.0
    }
}

pub fn screens(app: &tauri::AppHandle) -> Vec<Rect> {
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            let k = position_scale(m.scale_factor());
            Rect {
                x: f64::from(m.position().x) / k,
                y: f64::from(m.position().y) / k,
                width: f64::from(m.size().width) / k,
                height: f64::from(m.size().height) / k,
            }
        })
        .collect()
}

/// Puts a window that has not been shown yet where `state` says, and shows it.
pub fn restore(window: &WebviewWindow, state: &WindowState, screens: &[Rect]) -> tauri::Result<()> {
    if let Some(r) = state.normal {
        if reachable(&r, screens) {
            if cfg!(target_os = "macos") {
                window.set_position(tauri::LogicalPosition::new(r.x, r.y))?;
            } else {
                window.set_position(tauri::PhysicalPosition::new(r.x, r.y))?;
            }
        }
        window.set_size(tauri::LogicalSize::new(r.width, r.height))?;
    }
    if state.maximized {
        window.maximize()?;
    }
    window.show()?;
    if state.fullscreen {
        window.set_fullscreen(true)?;
    }
    Ok(())
}

/// What the window looks like now; `None` while it is minimized. The normal place is kept from `before`
/// for as long as the window is maximized or full screen.
fn read(window: &WebviewWindow, before: &WindowState) -> Option<WindowState> {
    if window.is_minimized().ok()? {
        return None;
    }
    let fullscreen = window.is_fullscreen().ok()?;
    // A full screen window says it is maximized too, whatever it was before.
    let maximized = if fullscreen {
        before.maximized
    } else {
        window.is_maximized().ok()?
    };
    let normal = if fullscreen || maximized {
        before.normal
    } else {
        let scale = window.scale_factor().ok()?;
        let position = window.outer_position().ok()?;
        let size = window.inner_size().ok()?.to_logical::<f64>(scale);
        let k = position_scale(scale);
        Some(Rect {
            x: f64::from(position.x) / k,
            y: f64::from(position.y) / k,
            width: size.width,
            height: size.height,
        })
    };
    Some(WindowState {
        normal,
        maximized,
        fullscreen,
    })
}

/// Writes the window's place to `path` whenever it has settled somewhere new, and when it closes.
pub fn remember(window: &WebviewWindow, path: PathBuf, state: WindowState) {
    let last = Arc::new(Mutex::new(state));
    let save = {
        let window = window.clone();
        move || {
            // Asked before the lock is taken: from another thread the answer comes from the main one.
            let before = *last
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            let Some(now) = read(&window, &before).filter(|now| *now != before) else {
                return;
            };
            *last
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner) = now;
            if let Ok(json) = serde_json::to_vec(&now)
                && let Err(e) = std::fs::write(&path, json)
            {
                eprintln!("perseus: could not remember the window's size: {e}");
            }
        }
    };
    let moves = Arc::new(AtomicU64::new(0));
    let waiting = Arc::new(AtomicBool::new(false));
    window.on_window_event(move |event| match event {
        WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
            moves.fetch_add(1, Ordering::SeqCst);
            // One thread waits for the window to stop, however many events a drag sends.
            if waiting.swap(true, Ordering::SeqCst) {
                return;
            }
            let (moves, waiting, save) = (moves.clone(), waiting.clone(), save.clone());
            std::thread::spawn(move || {
                loop {
                    let seen = moves.load(Ordering::SeqCst);
                    std::thread::sleep(SETTLE);
                    if moves.load(Ordering::SeqCst) == seen {
                        break;
                    }
                }
                waiting.store(false, Ordering::SeqCst);
                save();
            });
        }
        WindowEvent::CloseRequested { .. } => save(),
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect {
        x: 0.0,
        y: 0.0,
        width: 1512.0,
        height: 982.0,
    };

    fn at(x: f64, y: f64) -> Rect {
        Rect {
            x,
            y,
            width: 1280.0,
            height: 800.0,
        }
    }

    #[test]
    fn a_window_on_an_unplugged_screen_is_not_reachable() {
        let second = Rect {
            x: 1512.0,
            ..SCREEN
        };
        assert!(reachable(&at(1700.0, 50.0), &[SCREEN, second]));
        assert!(!reachable(&at(1700.0, 50.0), &[SCREEN]));
        assert!(reachable(&at(-900.0, 50.0), &[SCREEN]));
        assert!(!reachable(&at(100.0, -400.0), &[SCREEN]));
        assert!(!reachable(&at(100.0, 950.0), &[SCREEN]));
    }

    #[test]
    fn the_first_launch_and_a_damaged_file_fill_the_screen() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("window.json");
        assert_eq!(load(&path), WindowState::default());
        assert!(load(&path).maximized);
        std::fs::write(&path, "{ not json").unwrap();
        assert_eq!(load(&path), WindowState::default());
    }

    #[test]
    fn what_was_saved_comes_back_and_a_useless_size_does_not() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("window.json");
        let mut state = WindowState {
            normal: Some(at(40.0, 60.0)),
            maximized: false,
            fullscreen: false,
        };
        std::fs::write(&path, serde_json::to_vec(&state).unwrap()).unwrap();
        assert_eq!(load(&path), state);
        state.normal = Some(Rect {
            width: 3.0,
            ..at(0.0, 0.0)
        });
        std::fs::write(&path, serde_json::to_vec(&state).unwrap()).unwrap();
        assert_eq!(load(&path).normal, None);
    }
}
