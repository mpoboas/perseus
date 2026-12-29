import { KEYS } from "../settings/keys";
import { AVATAR_PREF, GRAVATAR_PREF } from "./avatars";
import { exportPrefs, importPrefs, readPref, writePref } from "./prefs";
import { type TabSet, type TabSets, tabSetKey } from "./repos";
import { reloadTheme } from "./theme";
import { ZOOM_PREF } from "./zoom";

/**
 * What belongs to a profile besides the identity: how Perseus looks and behaves. The live preferences are
 * always those of the active profile; the others' are kept aside until they are switched to. Things about
 * this computer (language, updates, panel sizes) or about one repository stay the same for everyone.
 */
export const PROFILE_PREFS: readonly string[] = [
  "theme",
  "palette",
  "shortcuts",
  "git.pullMode",
  ZOOM_PREF,
  AVATAR_PREF,
  GRAVATAR_PREF,
  ...Object.values(KEYS),
];

/** Open tabs by profile (see `swapTabSets`). */
export const TABSETS_KEY = "session.tabsets";
const SAVED = "session.profilePrefs";
const OWNER = "session.prefsOwner";

type Saved = Record<string, Record<string, string>>;

/**
 * Makes the live preferences those of `id` (null: no profile). A profile used for the first time starts
 * with the ones in force. Safe to call at any time, and does nothing when they already are.
 */
export function adoptProfilePrefs(id: string | null) {
  const to = tabSetKey(id);
  const from = readPref<string | null>(OWNER, null);
  if (from === to) return;
  writePref(OWNER, to);
  // The first run with this version: what is there now belongs to whoever is active.
  if (from === null) return;
  const saved = { ...readPref<Saved>(SAVED, {}), [from]: exportPrefs(PROFILE_PREFS) };
  writePref(SAVED, saved);
  if (saved[to]) {
    importPrefs(PROFILE_PREFS, saved[to]);
    reloadTheme();
  }
}

/** A new profile starts as a copy of the one in use: its preferences and its open tabs. */
export function seedProfile(id: string, open: TabSet) {
  writePref(SAVED, { ...readPref<Saved>(SAVED, {}), [id]: exportPrefs(PROFILE_PREFS) });
  writePref(TABSETS_KEY, { ...readPref<TabSets>(TABSETS_KEY, {}), [id]: open });
}

export function forgetProfile(id: string) {
  const { [id]: _prefs, ...prefs } = readPref<Saved>(SAVED, {});
  writePref(SAVED, prefs);
  const { [id]: _tabs, ...tabs } = readPref<TabSets>(TABSETS_KEY, {});
  writePref(TABSETS_KEY, tabs);
}
