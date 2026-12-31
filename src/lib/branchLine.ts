import type { CommitStore } from "../commitStore";

/**
 * The commits drawn on a branch's own line, from the labelled commit at `row` down: its first parents for
 * as long as they keep its colour. Where the branch left another one, the line, and this set, ends.
 */
export function ownLine(store: Pick<CommitStore, "rows" | "index">, row: number): Set<number> {
  const own = new Set<number>();
  const color = store.rows[row]?.graph.color;
  for (let r: number | undefined = row; r !== undefined && !own.has(r); ) {
    const commit: CommitStore["rows"][number] | undefined = store.rows[r];
    if (!commit || commit.graph.color !== color) break;
    own.add(r);
    r = commit.parents.length > 0 ? store.index.get(commit.parents[0]) : undefined;
  }
  return own;
}
