import type { GraphAction } from "./actions";
import type { MenuItem } from "./ui";

/**
 * Right-click menus are built from a flat list of actions. This puts them in the order people
 * expect, draws a divider between kinds of entries, and folds the three resets into a flyout.
 *
 * Groups, top to bottom: sync, bring into HEAD, switch, worktree, start from this commit, rename and
 * delete, copy and export, graph view, tags.
 */
const GROUPS: string[][] = [
  ["pull-head", "push-head", "set-upstream"],
  ["merge", "rebase", "interactive-rebase"],
  ["checkout"],
  ["new-worktree"],
  ["new-branch", "cherry-pick", "reset", "revert"],
  ["create-pr", "rename-branch", "delete-branch", "force-delete-branch", "delete-remote-branch", "push-tag", "delete-tag", "delete-remote-tag"],
  ["copy-branch", "copy", "copy-link-branch", "copy-link", "copy-perseus-link", "patch"],
  ["hide-ref", "solo-ref", "clear-filter"],
  ["new-tag", "new-annotated-tag"],
];

/** Where an action goes; the order inside a group is the one above, and anything not listed comes after it. */
const placeOf = (id: string): [group: number, rank: number] => {
  const group = GROUPS.findIndex((g) => g.includes(id));
  return group < 0 ? [5, GROUPS[5].length] : [group, GROUPS[group].indexOf(id)];
};

const RESET_LABEL: Record<string, string> = {
  "reset-soft": "Soft – keep all changes",
  "reset-mixed": "Mixed – keep working copy but reset index",
  "reset-hard": "Hard – discard all changes",
};

export function layoutMenu(actions: GraphAction[], headLabel: string | null): MenuItem[] {
  const resets = actions.filter((a) => a.id in RESET_LABEL);
  const rest = actions.filter((a) => !(a.id in RESET_LABEL));

  type Entry = { group: number; rank: number; seq: number; item: MenuItem };
  // Red is for what throws something away; a rebase only asks to be confirmed.
  const entries: Entry[] = rest.map((a, seq) => {
    const [group, rank] = placeOf(a.id);
    return { group, rank, seq, item: { id: a.id, label: a.title, danger: a.danger && a.id !== "rebase" } };
  });

  if (resets.length) {
    const [group, rank] = placeOf("reset");
    entries.push({
      group,
      rank,
      seq: rest.length,
      item: {
        id: "reset",
        label: `Reset ${headLabel ?? "HEAD"} to this commit`,
        submenu: resets.map((a) => ({ id: a.id, label: RESET_LABEL[a.id], danger: a.id === "reset-hard" })),
      },
    });
  }

  entries.sort((a, b) => a.group - b.group || a.rank - b.rank || a.seq - b.seq);

  const out: MenuItem[] = [];
  let last = -1;
  for (const e of entries) {
    if (last !== -1 && e.group !== last) out.push({ id: `sep-${e.group}`, separator: true });
    out.push(e.item);
    last = e.group;
  }
  return out;
}
