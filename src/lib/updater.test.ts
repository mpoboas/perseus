import { describe, expect, it, vi } from "vitest";
import { createUpdater, type UpdateInfo } from "./updater";

const info = (version: string): UpdateInfo => ({ version, current_version: "0.1.0", notes: null });

describe("updater", () => {
  it("offers a newer version", async () => {
    const u = createUpdater({ check: async () => info("0.2.0"), install: async () => {} });
    await u.check();
    expect(u.get()).toEqual({ phase: "available", version: "0.2.0", dismissed: false });
  });

  it("says when Perseus is up to date", async () => {
    const u = createUpdater({ check: async () => null, install: async () => {} });
    expect(await u.check(true)).toBeNull();
    expect(u.get().phase).toBe("current");
  });

  it("keeps a failed automatic check quiet, but reports a manual one", async () => {
    const u = createUpdater({ check: () => Promise.reject("offline"), install: async () => {} });
    expect(await u.check()).toBeNull();
    expect(u.get().phase).toBe("idle");
    await expect(u.check(true)).rejects.toBe("offline");
    expect(u.get()).toMatchObject({ phase: "error", error: "offline" });
  });

  it("keeps an offer when a later automatic check fails", async () => {
    const check = vi.fn<() => Promise<UpdateInfo | null>>().mockResolvedValueOnce(info("0.2.0")).mockRejectedValueOnce("offline");
    const u = createUpdater({ check, install: async () => {} });
    await u.check();
    await u.check();
    expect(u.get()).toMatchObject({ phase: "available", version: "0.2.0" });
  });

  it("remembers a dismissed banner for that version only, unless asked by hand", async () => {
    let next = "0.2.0";
    const u = createUpdater({ check: async () => info(next), install: async () => {} });
    await u.check();
    u.dismiss();
    await u.check();
    expect(u.get().dismissed).toBe(true);
    next = "0.3.0";
    await u.check();
    expect(u.get()).toMatchObject({ version: "0.3.0", dismissed: false });
    u.dismiss();
    await u.check(true);
    expect(u.get().dismissed).toBe(false);
  });

  it("installs the version on offer and reports a failed install", async () => {
    const install = vi.fn().mockRejectedValueOnce("bad signature").mockResolvedValueOnce(undefined);
    const u = createUpdater({ check: async () => info("0.2.0"), install });
    await u.install();
    expect(install).not.toHaveBeenCalled(); // nothing on offer yet
    await u.check();
    await u.install();
    expect(u.get()).toMatchObject({ phase: "error", version: "0.2.0", error: "bad signature" });
    await u.install(); // retry from the error
    expect(install).toHaveBeenCalledTimes(2);
    expect(u.get()).toMatchObject({ phase: "installing", version: "0.2.0" });
  });

  it("does not start a second check while one runs", async () => {
    let resolve!: (v: UpdateInfo | null) => void;
    const check = vi.fn(() => new Promise<UpdateInfo | null>((r) => (resolve = r)));
    const u = createUpdater({ check, install: async () => {} });
    const first = u.check();
    await u.check();
    expect(check).toHaveBeenCalledTimes(1);
    resolve(null);
    await first;
  });
});
