import { describe, expect, it } from "vitest";
import type { CommitStore } from "../commitStore";
import { ownLine } from "./branchLine";

/** Rows as [oid, colour, parents], newest first. */
function store(rows: [string, number, string[]][]) {
  return {
    rows: rows.map(([oid, color, parents]) => ({ oid, parents, graph: { color } })),
    index: new Map(rows.map(([oid], i) => [oid, i])),
  } as unknown as CommitStore;
}

describe("ownLine", () => {
  const s = store([
    ["m2", 0, ["m1", "f2"]],
    ["f2", 1, ["f1"]],
    ["f1", 1, ["base"]],
    ["m1", 0, ["base"]],
    ["base", 0, ["older"]],
  ]);

  it("stops where the branch left the other one", () => {
    expect([...ownLine(s, 1)]).toEqual([1, 2]);
  });

  it("leaves out what was merged in, and ends where the loaded history does", () => {
    expect([...ownLine(s, 0)]).toEqual([0, 3, 4]);
  });
});
