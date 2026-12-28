# What GitKraken Desktop added from 8.0 to 12.8, and what it means for Perseus

Read on 2026-12-28 from the public release notes (94 versions). This lists what is relevant to a local Git
client, in our own words. Left out on purpose, as in the [roadmap](roadmap.md): AI and agents, cloud patches,
Insights, the cloud Launchpad, teams, and custom themes.

## Already in Perseus

Ghost branch label on hover, repository and branch search in the pickers, favourites and names of your own,
cherry-picking several commits with reorder and squash, conflict detection against the main branch, force push with
lease, undo and redo, commit and push, skipping hooks, one path or tree view of files, worktrees, maintenance,
auto-fetch, deep links, reading diffs regardless of the user's own diff settings.

## Worth building, in order

"Size" follows the roadmap: S is 1-2 days, M 3-5 days.

**First: small, used every day**

| Item | Size |
|---|---|
| Restore a file as it was in any commit | S |
| Revert one hunk of an old commit | S |
| Hovering a branch label highlights its commits | S |
| Word wrap and "ignore whitespace" in the diff | S |
| Take all of one side ("current" or "incoming") for a conflicted file from the list | S |
| Remove a worktree and delete its branch in one step; show which worktrees have changes | S |
| Fast-forward the local branch when checking out its remote one | S |
| A visible warning when auto-fetch keeps failing | S |

**Next: larger, still local**

| Item | Size |
|---|---|
| Compare any two commits or branches, or the working tree with either | M |
| Combined diff of several selected commits | M |
| Stash only some files or hunks | M |
| One working-tree row per worktree in the graph | M |
| Pin a branch to the left of the graph, and a filter for "current branch and its target" | M |
| Conflict detection that uses the pull request's target branch | M |
| Pull request form with the repository's template and reviewers | M |
| Reorder graph columns, and a compact graph column | M |
| Shallow clone and sparse checkout | M |
| Offer to trust a folder git refuses because of its owner (`safe.directory`) | S |
| Choice of external editor and merge tool | M |

**Later, or needs a decision**

Local workspaces with fetch for all, stacked branches, Markdown preview, file encodings other than UTF-8, an
integrated terminal (owner decision, see the roadmap).
