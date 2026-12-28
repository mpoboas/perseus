import { describe, expect, it } from "vitest";
import { buildManifest } from "./updater-manifest.mjs";

const files = [
  { name: "Perseus_0.2.0_universal.app.tar.gz", signature: "mac-sig\n" },
  { name: "Perseus_0.2.0_x64-setup.exe", signature: "win-sig" },
  { name: "Perseus_0.2.0_amd64.AppImage", signature: "linux-sig" },
  { name: "Perseus_0.2.0_universal.dmg", signature: "ignored" },
];
const input = { version: "0.2.0", notes: "\nNotes.\n", pubDate: "2026-12-02T10:00:00Z", repo: "o/r", files };

describe("buildManifest", () => {
  it("lists every platform with the release URL and its signature", () => {
    const m = buildManifest(input);
    expect(m.version).toBe("0.2.0");
    expect(m.notes).toBe("Notes.");
    expect(m.pub_date).toBe("2026-12-02T10:00:00Z");
    expect(m.platforms["darwin-aarch64"]).toEqual({
      signature: "mac-sig",
      url: "https://github.com/o/r/releases/download/v0.2.0/Perseus_0.2.0_universal.app.tar.gz",
    });
    expect(m.platforms["darwin-x86_64"]).toEqual(m.platforms["darwin-aarch64"]);
    expect(m.platforms["windows-x86_64"].url).toMatch(/x64-setup\.exe$/);
    expect(m.platforms["windows-x86_64-nsis"]).toEqual(m.platforms["windows-x86_64"]);
    expect(m.platforms["linux-x86_64"].signature).toBe("linux-sig");
    expect(m.platforms["linux-x86_64-deb"]).toBeUndefined();
  });

  it("gives a signed .deb its own entry", () => {
    const m = buildManifest({ ...input, files: [...files, { name: "Perseus_0.2.0_amd64.deb", signature: "deb" }] });
    expect(m.platforms["linux-x86_64-deb"].signature).toBe("deb");
    expect(m.platforms["linux-x86_64"].signature).toBe("linux-sig");
  });

  it("fails when a platform has no signed bundle", () => {
    expect(() => buildManifest({ ...input, files: files.slice(1) })).toThrow(/darwin-aarch64, darwin-x86_64/);
  });

  it("fails when two bundles claim one platform", () => {
    const extra = { name: "Other_x64-setup.exe", signature: "x" };
    expect(() => buildManifest({ ...input, files: [...files, extra] })).toThrow(/windows-x86_64/);
  });
});
