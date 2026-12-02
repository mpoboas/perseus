import { describe, expect, it } from "vitest";
import { sortFiles, statusSummary } from "./FileList";

describe("statusSummary", () => {
  it("counts by kind", () => {
    expect(statusSummary(["M"])).toBe("1 modified");
    expect(statusSummary(["A", "A", "?", "M", "M"])).toBe("3 added, 2 modified");
    expect(statusSummary([])).toBe("");
  });
});

describe("sortFiles", () => {
  const files = [
    { path: "b.txt", s: "M" },
    { path: "a.txt", s: "D" },
    { path: "c.txt", s: "A" },
  ];
  it("sorts by path or by status", () => {
    expect(sortFiles(files, "path", (x) => x.s).map((x) => x.path)).toEqual(["a.txt", "b.txt", "c.txt"]);
    expect(sortFiles(files, "status", (x) => x.s).map((x) => x.path)).toEqual(["c.txt", "b.txt", "a.txt"]);
  });
});
