import { describe, expect, it } from "vitest";
import { findCommits } from "./findCommits";

const rows = [
  { oid: "abcd1234", summary: "Fix the parser", author: "Ada" },
  { oid: "beef0000", summary: "Add abcd support", author: "Grace" },
  { oid: "00112233", summary: "Parser tests", author: "Ada" },
];

describe("finding commits", () => {
  it("matches message and author, every word, in any order", () => {
    expect(findCommits(rows, "parser")).toEqual([0, 2]);
    expect(findCommits(rows, "ada tests")).toEqual([2]);
    expect(findCommits(rows, "grace parser")).toEqual([]);
  });
  it("matches the start of an id as well as text that looks like one", () => {
    expect(findCommits(rows, "ABCD")).toEqual([0, 1]);
    expect(findCommits(rows, "1234")).toEqual([]);
  });
  it("finds nothing for nothing", () => expect(findCommits(rows, "  ")).toEqual([]));
});
