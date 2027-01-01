import { describe, expect, it } from "vitest";
import { cloneOptions, EMPTY_CLONE_FORM as empty, folderNameOf, validDay, validDepth, validFolderName } from "./cloneOptions";

describe("cloneOptions", () => {
  it("is a complete clone unless something is ticked", () => {
    expect(cloneOptions(empty)).toEqual({});
    expect(cloneOptions({ ...empty, branch: "dev", depth: "x", paths: "src" })).toEqual({});
  });

  it("limits by depth or by date, never both", () => {
    expect(cloneOptions({ ...empty, shallow: true, branch: " dev " })).toEqual({ depth: 50, branch: "dev" });
    expect(cloneOptions({ ...empty, shallow: true, limit: "since", since: "2026-01-31" })).toEqual({ since: "2026-01-31" });
  });

  it("waits while what is shown is not valid", () => {
    expect(cloneOptions({ ...empty, shallow: true, depth: "" })).toBeNull();
    expect(cloneOptions({ ...empty, shallow: true, limit: "since" })).toBeNull();
    // The hidden depth does not matter once the date is chosen.
    expect(cloneOptions({ ...empty, shallow: true, limit: "since", since: "2026-01-31", depth: "" })).not.toBeNull();
  });

  it("splits the paths by line and drops the empty ones", () => {
    expect(cloneOptions({ ...empty, sparse: true, paths: "src/\n\n docs/a b.md \n" })).toEqual({ paths: ["src/", "docs/a b.md"] });
    expect(cloneOptions({ ...empty, sparse: true })).toEqual({ paths: [] });
  });
});

it("knows which days and depths exist", () => {
  for (const ok of ["2024-02-29", "1970-01-01"]) expect(validDay(ok)).toBe(true);
  for (const bad of ["", "2026-02-30", "2026-13-01", "01-02-2026", "1969-12-31"]) expect(validDay(bad)).toBe(false);
  for (const bad of ["", "0", "-1", "1.5", "1e3"]) expect(validDepth(bad)).toBe(false);
});

it("names the folder after the address, as the backend does", () => {
  const cases: [string, string][] = [
    ["https://github.com/me/app.git", "app"],
    ["git@github.com:me/app.git", "app"],
    [" https://host/x/my-repo/ ", "my-repo"],
    ["https://host/..", "repository"],
  ];
  for (const [url, name] of cases) expect(folderNameOf(url), url).toBe(name);
  for (const ok of ["app", "My copy", ".config"]) expect(validFolderName(ok), ok).toBe(true);
  for (const bad of ["", " ", "a/b", "..", "-x", "a:b", "end."]) expect(validFolderName(bad), bad).toBe(false);
});
