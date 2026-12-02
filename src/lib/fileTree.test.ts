import { describe, expect, it } from "vitest";
import { buildFileTree, dirPaths } from "./fileTree";

const f = (path: string) => ({ path });

describe("fileTree", () => {
  it("lists every folder, merged chains once", () => {
    const tree = buildFileTree([f("a/b/c.txt"), f("a/b/d.txt"), f("src/x/y.ts"), f("src/z.ts")]);
    expect(dirPaths(tree)).toEqual(["a/b", "src", "src/x"]);
  });

  it("orders files with the comparator, folders still first", () => {
    const tree = buildFileTree([f("b.txt"), f("a.txt"), f("d/z.txt")], (x, y) => y.path.localeCompare(x.path));
    expect(tree.map((n) => n.name)).toEqual(["d", "b.txt", "a.txt"]);
  });
});
