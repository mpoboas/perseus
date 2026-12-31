# Perseus vs GitKraken Desktop

Researched on 2026-11-01 from GitKraken Desktop's documentation, pricing page and release notes. In December 2026 the
installed app (12.8) was used side by side with Perseus for the window, toolbar, tabs, graph, panels and hovering, and
its [release notes from 8.0 to 12.8](gitkraken-release-notes.md) were read. **Perseus's side was checked against the code
on 2026-12-31**, at version 0.4.0. Prices and plan limits were not checked again.

**Legend.** Perseus: ✅ have · 🟡 partial · ❌ missing · ➕ Perseus-only advantage.
GitKraken tier: **Free** = Community plan, **Pro+** = paid. GitKraken's free plan only covers
*local repos and public remotes*; several headline features are tagged "Public Repos Only" on
free, which is the paywall Perseus was built to avoid.

## Where Perseus stands

Perseus covers what a Git client needs every day, with GitKraken's layout, and is ahead on cost, privacy and weight:
profiles, private repositories, interactive rebase, worktrees and Gitflow are free, and no account is needed.

It is **not at parity**. The whole areas that are missing are **workspaces**, **Bitbucket and Azure DevOps**, in-app
**pull request review**, **comparing two commits**, a **terminal** and AI helpers. The conflict resolver has less depth
(no per-line picks), and the installers are not code-signed. The [roadmap](roadmap.md) says what comes next.

✅ means the capability exists and was tested, not that it has GitKraken's polish.

---

## 1. Feature matrix

### Repository management
| Feature | GitKraken | Perseus |
|---|---|---|
| Open a local repository | Free | ✅ native folder picker |
| Clone / init | Free | ✅ clone by address or from the repositories of your signed-in GitHub or GitLab account (grouped by owner, searchable); create locally, or create on the host and publish the first commit in one step. Not offered: shallow and sparse clone, `.gitignore` and license templates, Bitbucket and Azure DevOps |
| Multiple repos as tabs, per-profile tab sets, tab aliases | Free | ✅ tabs restored on start; each profile keeps its own set, swapped when you switch profile; names of your own for tabs and lists |
| Favorites / recent repos | Free | ✅ recents and starred favorites (listed first, never dropped) on the welcome screen and in the toolbar picker |
| Fork a GitHub repo from the app | Free | ✅ GitHub and GitLab: from the clone dialog ("Fork and clone": fork, clone your copy as `origin`, keep the original as `upstream`) or for the open repository (to your account, an organization or a group); tested end to end against a fake host on this machine and with a mock host and real git, not yet against the real services |
| Repo maintenance (gc etc.) | Free | ✅ size and advice, optimize (`gc`), deep optimize, commit-graph, integrity check, forget stale remote branches; cancellable, never prunes inside git's grace period |
| Activity log (every git command, timing, errors) | Free | ✅ in memory, URL passwords redacted |
| Deep links (open a repo/commit from a URL) | Free | ✅ `perseus-app://open?path=…&commit=…`; unknown folders need a native confirmation; a second launch hands over to the running window |
| Open in terminal / file manager / IDE | Free | ✅ command palette: file manager, terminal, editor (VS Code) |

### Commit graph and history
| Feature | GitKraken | Perseus |
|---|---|---|
| Visual commit graph with lanes, merge nodes, ref badges | Free | ✅ canvas, virtualized, streamed |
| Handles very large histories | Slow reports on huge repos (Electron) | ✅ ➕ measured: 500,000 commits ready in 5.5 s, 131 fps scroll (`docs/performance.md`); past about 285,000 rows the scroll bar is stretched so the oldest commit stays reachable (tested with 320,000) |
| Ghost branches (show a commit's containing branch) | Free | 🟡 hovering an unlabelled commit shows a faded label of the branch above it in the same colour (a guess for display) |
| Hover highlight of a branch's commits | Free | ✅ hovering a label fades, after a moment, everything outside that branch's own line |
| Hover tooltip with commit details | Free | ✅ |
| Configurable columns (author, date, sha), resize/reorder, saved per repo | Free | 🟡 every column resizes, from anywhere along its divider, and can be hidden in Settings; not reorderable, no sha column, one layout for all repositories |
| Filter by author / team | Free | ✅ by author: a filter in the column header dims everybody else, and search takes an author; no teams |
| Hide and solo branches/tags/remotes | Free | ✅ remembered per repository |
| Search commits by message, sha, author | Free | ✅ a bar over the graph with the count and next / previous; message, author, content, date range, path |
| Keyboard navigation of the graph | Free | ✅ arrows, page, home/end |
| Selected-commit detail (message, ids, parents, files) | Free | ✅ message card, author and committer with pictures, fact table, signature badge |
| Jump to parent commit | Free | ✅ |

### Diff, blame, files
| Feature | GitKraken | Perseus |
|---|---|---|
| Unified diff view | Free | ✅ virtualized, line numbers, 4 MiB cap, no-exec-diff safety |
| Side-by-side / split diff, word-level highlights | Free | ✅ one column or side by side (saved), changed words marked inside paired -/+ lines; line staging works in both layouts |
| Syntax highlighting | Free | ✅ about 25 languages and config formats, with a small built-in highlighter (no HTML is ever generated); other files stay plain |
| File history | Free | ✅ |
| Blame | Free | ✅ |
| Edit and save a file from the diff | Free | ❌ *Open in the editor* hands it to VS Code; the conflict resolver can edit by hand |
| Compare two commits or branches | Yes (plan not checked) | ❌ |
| Binary/image diff | Free | ✅ pictures (PNG, JPEG, GIF, WebP, BMP, ICO, AVIF, SVG) before and after, side by side or with a swipe slider; other binaries still say "Binary file" |
| Create / apply patches | Free | ✅ export staged or unstaged changes; apply, optionally staged |
| Cloud Patches (share a patch without a PR) | Pro | ❌ out of scope (needs a cloud) |

### Staging and committing
| Feature | GitKraken | Perseus |
|---|---|---|
| Stage / unstage files | Free | ✅ single, several selected, a folder or all |
| Stage / unstage / discard **hunks and lines** | Free | ✅ pick hunks or single lines; discard asks first |
| Discard changes | Free | ✅ per file, selection or folder, with confirmation |
| Commit with summary + description | Free | ✅ |
| Amend last commit | Free | ✅ message pre-filled |
| Commit templates, conventional-commit helpers | Free | 🟡 the repository's `commit.template` pre-fills the box; no conventional-commit helper |
| Commit author from active profile | Pro (multiple profiles) | ✅ ➕ |
| GPG / SSH commit signing | Free (public) | ✅ per profile: SSH (pick or generate a key) or GPG (key id, through the installed `gpg`), with verification badges |
| Git hooks run on commit / merge / rebase | Free | ✅ git runs them; "Skip commit hooks" option |
| Co-author handling | Free | ✅ adds `Co-authored-by` trailers |

### Branching, merging, rebasing
| Feature | GitKraken | Perseus |
|---|---|---|
| Create / check out branches (incl. remote → tracking) | Free | ✅ |
| Rename / delete branch | Free | ✅ |
| Merge | Free | ✅ menu + drag-and-drop + confirm |
| Rebase onto a branch/commit | Free | ✅ warns about history rewrite |
| **Interactive rebase** (reorder, reword, squash, drop) | Free for public repos only | ✅ ➕ free on private repos; also fixup |
| Squash commits | Free | ✅ through interactive rebase |
| Cherry-pick one commit | Free | ✅ menu + drag-and-drop |
| Cherry-pick several commits with reorder/squash | Free | ✅ Ctrl/Shift+click to select, a dialog to reorder, leave out or combine into one commit; stops on a conflict and continues from the banner |
| Revert a commit | Free | ✅ |
| Reset (soft/mixed/hard) to a commit | Free | ✅ with confirmation |
| Drag-and-drop branch operations | Free | ✅ ➕ explicit rules, refusal messages, conflict forecast in the dialog |
| Detached HEAD checkout | Free | ✅ |
| Gitflow (start/finish features, releases, hotfixes) | Free for public repos only | ✅ ➕ free on private repos; set-up, start and finish for all three kinds, with git flow's own config keys; no support branches or bugfix kind |
| Undo / redo of Git actions | Free | ✅ local branch moves, tags, stashes, and staging, unstaging and discarding of tracked files, toolbar and `Ctrl+Z`; refuses when it would overwrite newer edits; not pushes or untracked files |
| Conflict-state banner with abort / continue | Free | ✅ merge, rebase, cherry-pick, revert |

### Conflict resolution
| Feature | GitKraken | Perseus |
|---|---|---|
| Built-in merge tool (side-by-side with live output, per-line picks) | Free | 🟡 resolver with ours / theirs / both / hand edit; not per-line picks with a live output pane |
| Open conflicts in external tools (Beyond Compare, P4Merge…) | Free | ❌ |
| Conflict Prevention (warn about likely conflicts early) | Pro | ✅ ➕ a toolbar button checks the branch against the main branch as you work and explains the answer in a panel, where you can merge; a merge or rebase dialog says up front whether it would conflict, free. Not done: warnings about other people's branches |
| AI conflict resolution | Paid | ❌ |

### Remotes and sync
| Feature | GitKraken | Perseus |
|---|---|---|
| Fetch (all), pull, push | Free | ✅ with live progress |
| Pull variants (ff, ff-only, rebase), default pull type | Free | ✅ fetch, fast-forward if possible, fast-forward only, rebase; the default is remembered |
| Push options (force-with-lease, tags, set upstream) | Free | ✅ set-upstream, force-with-lease, push all tags |
| Manage remotes (add/remove/rename) | Free | ✅ |
| Cancel a running network operation | Free | ✅ kills the whole process tree |
| Auto-fetch in the background | Free | ✅ interval in Settings (off by default); status also refreshes on window focus and file changes |
| Ahead/behind counts | Free | ✅ per branch in the sidebar and on the toolbar |

### Stash, tags, submodules, worktrees, LFS
| Feature | GitKraken | Perseus |
|---|---|---|
| Stash, pop, apply, drop, list in sidebar | Free | ✅ also only some files, and a click shows what is inside; not single hunks |
| Create (annotated) tags, push/delete tags | Free | ✅ create (light or annotated), delete, push one tag, delete a tag on the remote |
| Submodules (add, update, list) | Free | ✅ list with status markers, add from an address or folder, update all, open as a tab |
| Worktrees (create, open, remove, graph indicator) | Free for public repos only | ✅ ➕ free on private repos; no graph indicator |
| Git LFS | Free for public repos only | 🟡 lists patterns, tracks new ones, large-file warning before commit; no locks |

### Identity, authentication, profiles
| Feature | GitKraken | Perseus |
|---|---|---|
| Multiple profiles (name, email, integrations, preferences) | **Pro** | ✅ ➕ free, unlimited; each carries author, sign-ins, keys, tabs, theme and preferences |
| Per-profile SSH key, offered exclusively | — | ✅ ➕ `IdentitiesOnly` |
| Per-profile tokens kept in the OS keychain | Account-synced | ✅ ➕ local only, never in files; on macOS without a prompt after each update |
| Profile applied without editing `~/.gitconfig` | Optional sync into it | ✅ ➕ command-line overrides; writing it is an option, off by default and undone when turned off |
| Per-repository profile assignment | not documented | ✅ ➕ URL patterns (`github.com/acme/*`) or pin one repository |
| OAuth sign-in: GitHub, GitLab (incl. self-managed host) | Free | ✅ GitHub in one click with the code already copied; device flow, tokens auto-refresh, verified live |
| OAuth / integration: Bitbucket, Azure DevOps | Free | ❌ (paste a token) |
| GitHub Enterprise / Bitbucket Data Center | Advanced+ | 🟡 GitHub Enterprise host + client id; others ❌ |
| One-click SSH key generation | Free | ✅ also for signing keys |
| Password / passphrase / host-trust prompts inside the app | Free | ✅ ➕ in-app dialog, answer goes straight to the git process |
| Requires a vendor account to use the app | Yes | ➕ no account, no login |

### Hosting integrations
| Feature | GitKraken | Perseus |
|---|---|---|
| Pull requests: list, filter, create, review, merge | Free (cloud hosts) | 🟡 GitHub and GitLab: list, create, check out, open in browser, merge; no in-app review |
| PR filter syntax, saved views | Free | ❌ |
| Issues from GitHub / GitLab / Jira / Trello | Pro for Jira/Trello | 🟡 GitHub and GitLab issues listed in the sidebar; Jira/Trello ❌ |
| CI status / GitHub Actions workflows | Free | 🟡 CI state shown per pull request; no workflow browser |
| Browser extension | Free | ❌ |

### Collaboration and planning
| Feature | GitKraken | Perseus |
|---|---|---|
| Launchpad (PRs, issues, WIP by status) | Pro | ❌ |
| Workspaces (group repos; multi-repo fetch) | Local free, Cloud Pro | ❌ (tabs only) |
| Team view (what teammates are working on) | Account | ❌ |
| Code Suggest, DORA / Insights, Boards | Paid | ❌ out of scope |

### AI and agents
| Feature | GitKraken | Perseus |
|---|---|---|
| AI commit message / stash message / PR text | Paid (credits) | ❌ deliberately not built |
| AI commit explanation, Commit Composer | Paid | ❌ |
| Coding-agent sessions on worktrees, integrated terminal | Public repos free | ❌ |
| Kepler (multi-repo agent workspace, separate product) | Preview | ❌ out of scope |
| Bring-your-own model key | Pro | ❌ |

### Productivity and interface
| Feature | GitKraken | Perseus |
|---|---|---|
| Command palette (Ctrl+P: checkout, branch, search, stash, patch…) | Free | ✅ `Ctrl+K` or `Ctrl+P`: actions, branches, profiles |
| Customizable keyboard shortcuts | Free | ✅ Settings → Keyboard shortcuts: a recorder, conflict check, reset; `?` lists them |
| Themes, UI zoom, preferences screens | Free | ✅ light / dark / follow system in three palettes (Midnight, Slate, Indigo), zoom 50–200%, and a Settings page laid out like GitKraken's |
| Integrated terminal | Public repos free | ❌ the toolbar's *Terminal* opens the system's own |
| Right-click context menus | Free | ✅ graph, uncommitted changes, sidebar, files and folders, tabs, repository lists, toolbar |
| Hover/drag feedback and confirm dialogs | Free | ✅ |
| Installers and auto-update | Free | 🟡 installers for the three systems on GitHub Releases, with signed automatic updates; not code-signed or notarized |

### Security, privacy, footprint
| Aspect | GitKraken | Perseus |
|---|---|---|
| Source available / auditable | Closed | ➕ open |
| Cost for private repos | Pro seat | ➕ free |
| Network calls other than your git remotes | Account, sync, AI, telemetry (per their docs) | ➕ the host and OAuth provider you use, GitHub for updates and pictures (both can be turned off), Gravatar only if turned on; no telemetry |
| Tokens at rest | Account-synced integrations | ➕ OS keychain only |
| Webview/IPC hardening | Not documented | ➕ isolation pattern, strict CSP, command allowlist; threat model in `docs/threat-model.md` |
| Never runs repo-configured diff/textconv programs | not documented | ➕ enforced and tested |
| Crash reporting | Cloud-based (per their docs) | ➕ local `perseus.log` only, attached by the user if they choose |
| Runtime | Electron | ➕ Tauri + native Rust core |
| Platforms | Windows, macOS, Linux | 🟡 Windows has the end-to-end tests; macOS is used day to day; Linux only compiles and bundles in CI |

---

## 2. What the numbers say

Of the 113 rows in section 1, Perseus has **84 ✅ or ➕**, **11 🟡** and **18 ❌**. About ten of the ❌ rows are out of
scope on purpose (Kepler, Insights, Boards, team services, cloud patches, AI). Every row counts the same, which flatters
Perseus on the many small ones and hides how much is left in the big ones (workspaces, hosts, the conflict editor).

## 3. What to build next

The order is in the [roadmap](roadmap.md#what-is-next), so that it is kept in one place.

## 4. Caveats

- GitKraken's features come from its public docs, and its pricing page did not extract cleanly, so *which tier* some
  need is partly inferred.
- What only paying users of GitKraken get, profiles above all, comes from its documentation and was not tried.
- Pull requests, issues and CI state for GitHub and GitLab are tested against fake hosts; only signing in was checked
  against the real ones.
- Performance figures are Perseus's own measurements on synthetic repositories
  (`docs/performance.md`); there is no like-for-like benchmark against GitKraken.

## Sources

- GitKraken Desktop features: https://www.gitkraken.com/git-client
- Pricing and plan comparison: https://www.gitkraken.com/pricing
- Documentation index: https://help.gitkraken.com/gitkraken-desktop/ and https://help.gitkraken.com/llms.txt
- Interface guide: https://help.gitkraken.com/start-here/interface
- Profiles: https://help.gitkraken.com/gitkraken-client/profiles/
- Command palette: https://help.gitkraken.com/gitkraken-client/command-palette/
- Worktrees: https://help.gitkraken.com/gitkraken-client/worktrees/
- Interactive rebase: https://help.gitkraken.com/gitkraken-client/interactive-rebase
- Workspaces: https://help.gitkraken.com/gitkraken-client/workspaces/
- Release notes: https://help.gitkraken.com/release-notes/current/
- Pull request filter syntax: https://help.gitkraken.com/gitkraken-desktop/pull-requests-filter-syntax/
- Kepler: https://help.gitkraken.com/kepler
- Performance complaints (reviews, anecdotal): https://thesoftwarescout.com/gitkraken-review-2026-the-best-git-gui-client-for-most-developers/
