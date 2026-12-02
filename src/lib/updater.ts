import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";

/**
 * Updates from GitHub Releases. The backend checks the release endpoint and installs a signed
 * bundle (`check_update` / `install_update`); this keeps what the banner, Settings and the command
 * palette show in one place.
 */

export interface UpdateInfo {
  version: string;
  current_version: string;
  notes: string | null;
}

export type UpdatePhase = "idle" | "checking" | "available" | "installing" | "current" | "error";

export interface UpdateState {
  phase: UpdatePhase;
  /** The version on offer (phases "available", "installing", and "error" after a failed install). */
  version?: string;
  error?: string;
  /** The user closed the banner for this version. */
  dismissed: boolean;
}

export interface UpdateApi {
  check: () => Promise<UpdateInfo | null>;
  install: () => Promise<void>;
}

/** Preference: look for updates by itself (on by default). */
export const AUTO_CHECK_KEY = "updates.autoCheck";
/** How often a running Perseus looks again, after the check shortly after start-up. */
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** The first automatic check waits this long, so start-up is not slowed by the network. */
export const FIRST_CHECK_DELAY_MS = 10_000;

export function createUpdater(api: UpdateApi) {
  let state: UpdateState = { phase: "idle", dismissed: false };
  const listeners = new Set<() => void>();
  const set = (next: UpdateState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  /**
   * Looks for a newer release. An automatic check that fails stays quiet (the user did not ask);
   * a manual one reports the error. Returns what was found, or throws for a manual check.
   */
  async function check(manual = false): Promise<UpdateInfo | null> {
    if (state.phase === "checking" || state.phase === "installing") return null;
    const before = state;
    set({ ...state, phase: "checking", error: undefined });
    try {
      const info = await api.check();
      if (info) {
        // A banner closed for one version comes back for a newer one, or when asked by hand.
        const dismissed = !manual && before.dismissed && before.version === info.version;
        set({ phase: "available", version: info.version, dismissed });
      } else {
        set({ phase: "current", dismissed: false });
      }
      return info;
    } catch (e) {
      if (!manual) {
        set(before.phase === "available" ? before : { phase: "idle", dismissed: false });
        return null;
      }
      set({ phase: "error", error: String(e), dismissed: false });
      throw e;
    }
  }

  /** Downloads and installs the version on offer; on success the app restarts and never returns. */
  async function install(): Promise<void> {
    if (state.phase !== "available" && !(state.phase === "error" && state.version)) return;
    const version = state.version;
    set({ phase: "installing", version, dismissed: false });
    try {
      await api.install();
    } catch (e) {
      set({ phase: "error", version, error: String(e), dismissed: false });
    }
  }

  const dismiss = () => set({ ...state, dismissed: true });

  return {
    check,
    install,
    dismiss,
    get: () => state,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

export type Updater = ReturnType<typeof createUpdater>;

export const updater = createUpdater({
  check: () => invoke<UpdateInfo | null>("check_update"),
  install: () => invoke<void>("install_update"),
});

export function useUpdateState(u: Updater = updater): UpdateState {
  return useSyncExternalStore(u.subscribe, u.get, u.get);
}

/** The running version, from the backend (the app plugin's own command is not on the allowlist). */
export const appVersion = () => invoke<{ name: string; version: string }>("app_info").then((i) => i.version);
