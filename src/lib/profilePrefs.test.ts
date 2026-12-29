import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
vi.mock("./theme", () => ({ reloadTheme: vi.fn() }));

const { TABSETS_KEY, adoptProfilePrefs, forgetProfile, seedProfile } = await import("./profilePrefs");
const { readPref, writePref } = await import("./prefs");

describe("preferences by profile", () => {
  beforeEach(() => store.clear());

  it("leaves what is there alone the first time, whoever is active", () => {
    store.set("perseus.theme", "light");
    adoptProfilePrefs("work");
    expect(store.get("perseus.theme")).toBe("light");
  });

  it("copies the current ones to a profile never used, then keeps both apart", () => {
    adoptProfilePrefs("work");
    store.set("perseus.theme", "light");
    writePref("diff.mode", "split");
    adoptProfilePrefs("home");
    expect(store.get("perseus.theme")).toBe("light");
    expect(readPref("diff.mode", "unified")).toBe("split");

    store.set("perseus.theme", "dark");
    writePref("diff.mode", "unified");
    adoptProfilePrefs("work");
    expect(store.get("perseus.theme")).toBe("light");
    expect(readPref("diff.mode", "unified")).toBe("split");
    adoptProfilePrefs("home");
    expect(store.get("perseus.theme")).toBe("dark");
  });

  it("puts back a default the other profile had changed", () => {
    adoptProfilePrefs(null);
    adoptProfilePrefs("work");
    writePref("git.autoPrune", true);
    adoptProfilePrefs(null);
    expect(readPref("git.autoPrune", false)).toBe(false);
  });

  it("does not touch what belongs to the computer or to a repository", () => {
    adoptProfilePrefs("work");
    adoptProfilePrefs("home");
    writePref("language", "pt-PT");
    writePref("repo./a.skipHooks", true);
    adoptProfilePrefs("work");
    expect(readPref("language", "system")).toBe("pt-PT");
    expect(readPref("repo./a.skipHooks", false)).toBe(true);
  });

  it("starts a new profile from the tabs and preferences in use, and forgets a deleted one", () => {
    adoptProfilePrefs("work");
    writePref("diff.mode", "split");
    const open = { tabs: [{ path: "/a", name: "a" }], last: "/a" };
    seedProfile("new", open);
    expect(readPref<Record<string, unknown>>(TABSETS_KEY, {}).new).toEqual(open);
    writePref("diff.mode", "unified");
    adoptProfilePrefs("new");
    expect(readPref("diff.mode", "")).toBe("split");
    adoptProfilePrefs("work");
    forgetProfile("new");
    expect(readPref(TABSETS_KEY, {})).toEqual({});
  });
});
