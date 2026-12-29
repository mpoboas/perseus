import type { CommitRow } from "../ipc";

type Row = Pick<CommitRow, "oid" | "summary" | "author">;

/** Rows whose message or author contains the text, or whose id starts with it. Every word has to be found. */
export function findCommits(rows: readonly Row[], query: string): number[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const id = /^[0-9a-f]{4,40}$/.test(q) ? q : null;
  const out: number[] = [];
  rows.forEach((r, i) => {
    if (id && r.oid.startsWith(id)) return void out.push(i);
    const text = `${r.summary}\n${r.author}`.toLowerCase();
    if (words.every((w) => text.includes(w))) out.push(i);
  });
  return out;
}
