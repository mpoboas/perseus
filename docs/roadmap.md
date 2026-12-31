# Perseus roadmap

What is built, what is missing and in which order it makes sense to build it. Sizes are rough estimates of focused work
for one developer: **S** 1-2 days, **M** 3-5 days, **L** 1-2 weeks, **XL** 2+ weeks. The row-by-row view is in the
[GitKraken comparison](gitkraken-comparison.md), and each release is described in the [changelog](../CHANGELOG.md).

## Status (2026-12-31)

The current version is **0.4.0**. Releases are on [GitHub](https://github.com/mpoboas/perseus/releases), with installers
for Windows, macOS and Linux that update themselves.

| Phase | State | Still open |
|---|---|---|
| 6 UI/UX | Done, then redone in 0.3.0 with GitKraken's layout | The status bar does not show a paused merge or rebase (the changes panel does) |
| 7 Foundations | Done | A repository is still read again in full after each operation |
| 8 Everyday Git | Done | |
| 9 Staging and diffs | Done except small items | Editing a file in the diff, more context around a change, files past the 4 MiB cap |
| 10 Navigation | Done | Reordering columns |
| 11 Conflicts and history editing | Done except the editor's depth | Per-line picks with a live result, external merge tools, squashing selected commits, reverting a range |
| 12 Hosting | GitHub and GitLab | In-app review, filters, Bitbucket, Azure DevOps, Jira and Trello |
| 13 Identity and signing | Done | Uploading a generated SSH key to the host |
| 14 Workflow extras | Mostly | Workspaces, LFS locks, worktrees in the graph; the terminal and AI helpers need a decision |
| 15 Release engineering | Published, unsigned | Code signing, notarization, Linux by hand, a screen-reader pass, the rest of the translation |

## What is next

**1. Small, used every day** (S each)

- Restore a file as it was in any commit.
- Revert one hunk of an old commit.
- Word wrap and "ignore whitespace" in the diff.
- Remove a worktree and delete its branch in one step; show which worktrees have changes.
- Fast-forward the local branch when checking out its remote one.
- Say so when auto-fetch fails. Today it stops without a word until the repository is opened again.
- Squash selected commits and revert a range, straight from the graph.

**2. Larger, still local** (M each)

- Compare any two commits or branches, or the working tree with either.
- Combined diff of several selected commits.
- Stash only some hunks (whole files already work).
- One uncommitted-changes row per worktree in the graph.
- Reorder the graph's columns by dragging their headers.
- Pin a branch to the left of the graph, and a filter for "current branch and its target".
- Conflict detection that uses the pull request's target branch.

**3. Big** (L each)

| Item | Why |
|---|---|
| **Conflict editor**: pick single lines, see the result as you go, open an external merge tool | The largest gap that depends on nobody else |
| **Pull request review** in the app: comments, reviewers, check details, filters | Needs testing against real accounts |
| **Workspaces**: group repositories, fetch them all and see their state | |
| **Bitbucket** and **Azure DevOps**, then Jira and Trello issues | Bitbucket has no sign-in without a secret, so a token |

**4. Reach**

- Translation: the sidebar, the changes panel, the diff and most dialogs are still English
  ([localisation](localisation.md)).
- A pass with VoiceOver and NVDA ([accessibility](accessibility.md)).
- Code signing and notarization, which cost money ([releasing](releasing.md)).

**Smaller gaps**

- Diffs: editing a file in place, expanding context, a whole-file view, "load more" past the 4 MiB cap, languages
  beyond the built-in list.
- Graph: ghost branches are a guess from the row above.
- Commits: a conventional-commit helper.
- Git features: Gitflow support branches and the bugfix kind; LFS locks.
- Hosting: a browser for GitHub Actions workflows; warnings about conflicts with other people's branches.
- Later, if asked for: stacked branches, Markdown preview, file encodings other than UTF-8.

**Built, but not proven where it matters**

- Pull requests, issues, CI state, forking and creating repositories are tested against fake hosts, not against
  real GitHub and GitLab accounts. Signing in was checked against both.
- GPG signing has unit tests for the settings it gives git, but no test signs with a real key.
- Registering `perseus-app://` through the Windows installer.
- Linux: it compiles, passes the tests and bundles in CI, and nobody has run it.
- The end-to-end tests drive the Windows build only; on macOS the interface is checked by hand.

**Probably not worth chasing:** Launchpad, cloud workspaces, team view, Insights, Boards, Kepler and agent
orchestration, Cloud Patches. They depend on a vendor account and a cloud.

## Milestones

Alpha and beta are reached. What separates 0.4.0 from 1.0 is signing, Linux and the accessibility pass.

| Milestone | After | What it means |
|---|---|---|
| **Alpha** | Phase 9 | A Git GUI you could use all day on Windows: unsigned installer, stash, tags, hunk staging, good diffs |
| **Beta** | Phase 12 | Reasons to switch from GitKraken: conflict editor, interactive rebase, pull requests |
| **1.0** | Phase 15 | Signed installers for three platforms, auto-update, security review, docs |
| **After 1.0** | Phase 14's optional items | Terminal, AI helpers, Gitflow |

```
 6 UI & UX ── 7 Foundations ─┬─ 8 Everyday Git ── 9 Staging & diffs ──▶ ALPHA
                              │
                              └─ 10 Navigation & multi-repo ─ 11 Conflicts & history editing ─ 12 Hosting ──▶ BETA
                                          13 Identity, signing, credential UX (can start after 8)
                                          14 Workflow extras ────────────────▶ 15 Release engineering ──▶ 1.0
```

The rest of this document is the original plan, phase by phase. It is kept for the reasoning behind each part; the state of
things is in the tables above.

Phase 6 comes first because it is where progress is *visible*, and every later feature then lands
in a polished shell instead of being retrofitted. It pulls forward a few small items that
later phases list (themes, a basic command palette, a recents list, sidebar folders and filter,
column resizing, line numbers in diffs); those phases keep the remaining depth.

## Standing rules (apply to every phase)

Definition of done for any feature. These come from the conventions the project already has.

1. **Backend**: git runs only through `src-tauri/src/git/cli.rs`; every webview-supplied string
   is validated in `git/validate.rs`; no shell, no secret ever sent to the webview.
2. **New command** = three edits: `COMMANDS` in `build.rs`, a permission in
   `capabilities/default.json`, an entry in `isolation/index.js` (a test enforces this).
3. **Tests**: Rust tests that run real `git` in temp repos (including hostile inputs);
   Vitest for pure frontend logic; keychain/network tests `#[ignore]`d.
4. **Verified in the real app**, not just unit tests, including a **release build** when UI or
   CSP is touched (dev CSP is looser than production).
5. **Docs** updated; `cargo fmt`, `clippy -D warnings`, `cargo deny`, `pnpm audit` clean.
6. **Confirm step** for anything destructive or history-rewriting; refusals explain why.
7. **Commits**: subject line only, no co-author trailer.

---

## Phase 6: UI and UX overhaul  `XL`   (built; see "Delivered" below)

**Goal.** Turn a working prototype into an application that looks and feels finished. No new Git
capabilities: every existing capability gets a clear, fast, good-looking, discoverable interface.

**Design system**
- **Tokens** for color, type, spacing, radius, elevation and motion; a carefully tuned **dark** and
  **light** theme plus "follow system", chosen in the toolbar and the palette, remembered between runs.
- **Icon set** (one consistent family) and a small **component library**: buttons, icon buttons,
  inputs, segmented controls, tabs, chips, avatars, tooltips, dialogs, menus, toasts, spinners,
  skeletons, splitters, keyboard-key hints, empty states.
- Visible focus rings, reduced-motion support, sensible contrast in both themes.

**Application shell**
- **Welcome screen** with recent repositories (new, validated recents store in the backend), a
  primary "Open repository" action, and shortcut hints.
- **Top bar**: repository and branch switcher, fetch / pull / push with ahead/behind and progress,
  profile menu showing the active identity, theme toggle.
- **Status bar** (repo path, operation progress, in-progress merge/rebase indicator).
- **Resizable, collapsible panes** whose sizes persist.
- **Toasts** replace the single status line: success, error (with copy-details), info.

**History and graph**
- Larger rows, **column header with resizable columns**, author **avatars** (initials, no network),
  typed **ref chips** (branch / remote / tag / HEAD), hover and selection states, polished lanes
  and nodes that follow the theme, loading skeletons and empty states.
- **WIP row** at the top of the graph (working-tree summary) that opens the Changes panel.

**Panels**
- **Sidebar**: collapsible sections with counts, a filter box, branch **folders**, current-branch
  emphasis, **ahead/behind** per branch (new backend data), context menus.
- **Commit detail**: header with avatar, copyable id, parent chips, styled message, file list with
  status icons and **+/- line counts** (new backend data), tree/flat toggle.
- **Changes panel**: checkbox staging, per-file counts, collapsible groups, summary + description
  commit box with guidance, clear disabled states.
- **Diff viewer**: line-number gutters, file header with counts, refined colors and hunk headers.

**Everywhere**
- **Command palette** (Ctrl+K / Ctrl+P): open repo, fetch/pull/push, check out branches, switch
  profile, toggle theme, go to a commit; a **shortcuts** cheat-sheet.
- Restyled **Profiles**, sign-in and confirm dialogs.

**Exit.** Every screen reviewed in both themes in the running app and in a **release build**;
keyboard-only use of the main flows; no layout shift or flicker during common operations;
Vitest coverage for the new pure logic; no regressions in the existing test suites.
**Out of scope here.** Syntax highlighting and side-by-side diff (Phase 9), tabs for several
repositories (Phase 10), the full preferences screen (Phase 14).

**Delivered.** Everything above except the items under "Not yet done". Backend: recents store,
per-file line counts, per-branch upstream with ahead/behind/gone. Frontend: tokens and three theme
modes, `src/ui` primitives, `src/lib` helpers (Vitest), welcome screen, toolbar, status bar,
persisted resizable panes and graph columns, WIP row, avatars, ref chips, sidebar tree, commit
detail with tree/flat files, checkbox staging, diff gutters, command palette, toasts, restyled
dialogs. Checked in the running dev app (dark and light) and in a release build, where the only
console messages are the two known isolation-iframe CSP entries (see `docs/security.md`).

**Not done at the time.** The table above has today's state.
- The status bar does not show an in-progress merge/rebase; the working-tree banner does.
- Keyboard-only use of every flow and contrast ratios were not audited formally; focus rings,
  roles and labels are in place, but a real accessibility pass belongs with Phase 15.
- Colors for the "gone" upstream and conflict states were judged by eye only.

---

## Phase 7: Foundations, measurement and an early build  `L`

**Goal.** Replace "I believe it's fast" with numbers, make UI testing automatic, remove the
"reload everything after every action" shortcut, and prove we can ship a build.

- **Performance harness**: generate repos of 10k / 50k / 500k commits (fast-import), measure
  scroll frame time, time-to-first-rows, memory. Close the unmeasured exit criteria from
  Phases 1-2 (60 FPS on 50k rows).
- **E2E harness**: Playwright over WebView2's debug port (the technique used to inspect the
  release build) for the production exe: open repo, graph renders, diff opens, commit, drag-and-drop.
  Runs in CI on Windows.
- **Graph snapshot tests** on fixture repos (linear, merges, octopus, criss-cross), as promised in Phase 2.
- **File-system watcher** (`notify`, debounced; worktree + `.git/HEAD|refs|index`) replacing
  refresh-on-focus.
- **Incremental refresh**: after commit, checkout, merge etc. update refs, status and the top of the
  graph rather than restarting the whole stream; keep selection and scroll position.
- **Early packaging**: an **unsigned Windows installer** built in CI, with the credential helper
  bundled (`externalBin`). Surfaces packaging surprises long before 1.0.
- **Housekeeping**: choose the project license (see Decisions), publish the repo structure
  (merge `birth` into `main` through a PR), CONTRIBUTING, issue templates.

**Exit.** Documented performance numbers with budgets; E2E green in CI; ops no longer flicker
the graph; an installer that opens a repo on a clean Windows VM.
**Risks.** Playwright + WebView2 setup; installer + helper bundling paths.

## Phase 8: Everyday Git completeness  `L`

**Goal.** No common daily action sends the user to a terminal.

- **Stash**: create (message, include untracked), list in the sidebar, apply, pop, drop, view diff.
- **Tags**: create lightweight and annotated, delete, push/delete on remote; tag chips already render.
- **Branches**: delete (local and remote) with "unmerged commits" warning, rename, set upstream.
- **Reset** (soft/mixed/hard, hard behind a confirm that shows lost changes), **revert** a commit
  (incl. merge commits with mainline choice).
- **Discard changes** for files (hunks arrive in Phase 9).
- **Remotes**: list, add, rename, remove, change URL. **Push options**: force-with-lease (confirm),
  push tags, push to another remote. **Pull variants**: ff-only / merge / rebase, with a default setting.
- **Cancel** for fetch/pull/push (kill the child, clean up), with a visible Cancel button.
- **Undo / redo** of local ref moves, built on a recorded stack of `(ref, old, new)` plus the reflog;
  covers commit, amend, checkout, merge, rebase, reset, branch ops; never claims to undo a push.

**Exit.** Each action has real-git tests and a UI path (menu and, where natural, drag); undo restores
exact ref state in tests; cancel leaves no lock files.
**Depends on.** Phase 7 incremental refresh. **Risks.** Undo semantics with a dirty working tree
(use `reset --keep`, refuse when unsafe).

## Phase 9: Staging, diffs and file history  `L`   → **Alpha**

**Goal.** Match the expected quality of the working-tree and diff experience.

- **Hunk and line staging / unstaging / discarding**: parse the unified diff in Rust, let the
  user select hunks or lines in the diff view, build a patch and apply with
  `git apply --cached [--recount]` (and `-R` for discard).
- **Syntax highlighting** (lazy-loaded, off the main thread; pick the engine in Phase 9 design:
  CodeMirror 6 vs a lighter highlighter), **line numbers**, **side-by-side** mode, **word-level**
  highlights, expandable context, whole-file view.
- **Large and special files**: image diff, binary summary, the 4 MiB cap becomes "load more";
  decode patches in a Worker (original plan item).
- **File history and blame** (`git log --follow`, `git blame --porcelain`), jump from a blame line to its commit.
- **Patches**: create from working changes / a commit, apply a patch file.
- **Commit box**: separate summary and description, character guide, amend pre-filled with the
  previous message, commit templates, co-author trailers.
- **Edit and save a file** from the diff view (small, optional).

**Exit.** Line-staging round-trips on files with CRLF, renames and no-newline-at-EOF; diff of a
5 MB file stays responsive; E2E covers stage-a-line-then-commit.
**Risks.** Patch construction edge cases (the biggest correctness risk in this phase; property-test it).

## Phase 10: Navigation, search and multi-repository  `L`

**Goal.** Move around big histories and many repos comfortably.

- **Commit search** by message, sha, author, date range and touched path (streamed results, jump to commit).
- **Graph filtering**: by author; **hide / solo** refs (persisted per repo); **ghost branches** and
  hover-highlight of a branch's commits; configurable, resizable, reorderable **columns** (author, date, sha).
- **Sidebar**: collapse `feature/*` folders, filter box, ahead/behind per branch, remote groups.
- **Repo tabs** with per-tab state, alias, favorites and a recents list.
- **Clone** (progress, uses the active profile's credentials) and **init**.
- **Open in** terminal / file manager / editor; **deep links** (`perseus-app://open?path=…`, validated).
- **Graph scale work** driven by Phase 7 numbers: commit-graph file generation numbers,
  windowed/lazy lane computation if 500k-row repos miss the budget.

**Exit.** Search over 500k commits returns first hits quickly; tabs survive restart; clone works with
a private repo through a profile.

## Phase 11: Conflicts and history editing  `XL`

**Goal.** The features people pay GitKraken for.

- **Merge conflict editor**: base / ours / theirs and a live output, per-hunk and per-line picks,
  "take all", undo, mark resolved. Reads index stages (`git show :1/:2/:3`), handles
  delete-vs-modify, rename, binary and submodule conflicts, offers external merge tools.
- **Interactive rebase**: todo list with reorder, pick, reword, edit, squash, **fixup**, drop,
  autosquash. Executes via `GIT_SEQUENCE_EDITOR` that installs our prepared todo (and `exec`
  lines for rewording), with stop handling (edit/conflict) feeding the existing continue/abort banner.
  GitKraken lacks fixup/edit, so this can exceed it.
- **Conflict prediction** before merge, rebase and cherry-pick using `git merge-tree --write-tree`
  (git ≥ 2.38; degrade gracefully): show "N files would conflict" in the confirm dialog.
- **Multi-commit cherry-pick** with reorder and squash, revert ranges, **squash selected commits** shortcut.
- Conflict state badges on the graph while an operation is paused.

**Exit.** Resolve a three-file conflict (including delete/modify) entirely in-app in E2E;
interactive rebase of 20 commits with reword + squash + drop yields the expected tree and messages.
**Risks.** Rebase state machine edge cases (external rebases in progress, hooks); the largest item in the plan.

## Phase 12: Hosting integrations  `XL`   → **Beta**

**Goal.** Pull requests and issues without leaving the app. The OAuth tokens already exist.

- **Provider layer in Rust** (tokens never reach the webview): GitHub and GitLab first, then
  Bitbucket Cloud (API token) and Azure DevOps (PAT), plus self-hosted GitHub Enterprise / GitLab.
  Caching, ETags, rate-limit handling, offline behavior.
- **Pull / merge requests**: list with filters, detail (status, reviewers, checks), **create from a
  branch**, check out a PR branch, merge (strategy choice), open in browser. Review comments:
  read first, write later.
- **Issues** list and linking (branch name / commit message conventions).
- **CI status** on commits and PRs (GitHub checks, GitLab pipelines), "run workflow" later.
- Sidebar sections: Pull Requests, Issues; graph badges for PR heads.
- OAuth/token flows for Bitbucket and Azure DevOps where the provider allows them.

**Exit.** Create a PR from a branch on GitHub and GitLab test accounts through the UI; rate-limit tests with a fake server.
**Depends on.** Phase 10 sidebar work. **Risks.** API surface and per-provider quirks; keep the
provider trait small and test with recorded fixtures.

## Phase 13: Identity, signing and credential experience  `L`   (can start after Phase 8)

**Goal.** Finish the part of the product that is meant to be better than GitKraken's.

- **Per-repository profile assignment**: auto-activate on open by repo path or remote URL pattern
  (like git's conditional includes), shown in the toolbar.
- **Credential prompts instead of failures**: an in-app askpass dialog for **SSH key passphrases**
  and **HTTPS username/password**, and a **host-key trust prompt** (today ssh runs in `BatchMode`
  and the first connection to a new host fails by design).
- **Commit signing**: SSH signing (`gpg.format=ssh`, allowed-signers management) and GPG (binary
  detection, pinentry integration), per-profile signing keys, **signature verification badges** in graph and detail.
- **SSH key generation**, copy public key, add it to GitHub/GitLab through the API.
- **Hooks UX**: show hook output and failures, "skip hooks" toggle with a warning.
- **SSH agent emulator**: *evaluate* after askpass lands; build only if passphrase-protected keys
  still can't be used cleanly (it was a stretch goal in the original plan).
- **Threat-model document** and a validator fuzzing pass.

**Exit.** Push over SSH with a passphrase-protected key and a new host succeeds with in-app prompts only;
signed commits verify; profile follows the repo.
**Risks.** Platform differences (pinentry, ssh-agent on Windows); keep prompts out of the
webview's reach of secrets (answers go straight to the child process).

## Phase 14: Workflow extras and power features  `L-XL`

**Goal.** Cover the long tail; sort by user demand.

- **Submodules** (list, init, update, status markers, open as repo), **worktrees** (create, open,
  remove, graph indicator), **Git LFS** (detect, track, status, large-file warnings), **Gitflow** helpers
  (built: set up, start and finish features, releases and hotfixes; no support branches).
- **Command palette** (Ctrl+P), **customizable shortcuts**, **preferences** (themes light/dark/custom,
  zoom, graph options, default pull type, auto-fetch interval), **activity log** viewer.
- **Workspaces** (local): group repos, multi-repo fetch and status.
- **Integrated terminal** (xterm.js + a PTY): treated as high risk; only when explicitly opened by
  the user, with its own IPC commands added to the isolation allowlist and reviewed.
- **Optional AI helpers** (commit message, explain commit, PR text, conflict suggestions) with
  **bring-your-own key** (keychain) and a **local-model option**; opt-in, with a clear "this sends
  your diff to X" notice. Decision-gated (see below).

**Exit.** Each item behind its own test; terminal and AI are feature-flagged until reviewed.

## Phase 15: Release engineering and 1.0  `L`   → **1.0**

**Goal.** Something strangers can install, trust and update.

- **Installers**: Windows (MSI/NSIS), macOS (DMG), Linux (AppImage + deb), bundling the credential helper.
- **Code signing and notarization**: Windows Authenticode/Trusted Signing, Apple Developer ID + notarization.
- **Auto-update** (Tauri updater with signed update manifests, hosted on GitHub Releases);
  its permissions and CSP changes reviewed; update channel setting.
- **Cross-platform verification** of everything: keychain backends (Secret Service availability and a
  clear fallback when absent), file locks, path handling, WebKit/GTK rendering of the canvas, fonts, HiDPI.
- **Accessibility pass**: keyboard-only use, screen-reader names, an accessible list alternative to the
  canvas graph, contrast, reduced motion.
- **Internationalization** scaffolding (strings extracted; Portuguese as a first extra locale if wanted).
- **Security review**: external or structured self-review against the threat model, SBOM, reproducible-build
  notes, `cargo deny` / `pnpm audit` gates, advisory-ignore audit.
- **Docs**: user guide, README with screenshots, comparison page, release notes process.
- **Crash and error logs**: local files, opt-in sharing only (no telemetry by default).

**Exit.** Clean-machine install, update and uninstall on all three platforms; checklist signed off.

---

## Decisions

Taken: MIT license; all three platforms, with Windows and macOS first; GitHub Releases with the built-in updater; a public
repository; no telemetry.

Open, for the owner:

| Decision | Notes |
|---|---|
| **Code-signing budget** (Windows certificate or Trusted Signing, Apple Developer account) | Unsigned builds trigger SmartScreen and Gatekeeper |
| **Terminal inside the app**: yes or no | The largest attack surface in the plan. Today *Terminal* opens your own |
| **AI helpers**: in scope? own key only? local models? | Privacy is a selling point; AI changes the story |
| **Bitbucket or Azure DevOps first** | Bitbucket Cloud needs a pasted token |
| **Name and identifier** | `dev.perseus.app` was meant as a placeholder; trademark and domain were not checked. Changing the identifier now moves everyone's data folder |

## Known limitations being tracked

Resolved since the first version of this list: passphrase-protected SSH keys and unknown hosts (the
in-app askpass prompts), the credential helper next to the app (bundled as a sidecar), macOS keychain prompts after every update, the unmeasured
60 FPS goal (131-152 fps up to 500,000 commits), and the single global profile (per-repository
assignment by URL pattern or pin).

- The graph is re-streamed in full after every operation. It is built off-screen and swapped in, so it
  does not flicker or lose the selection, but a 500,000-commit repository pays the 5.5 s walk each time
  (Phase 7's "incremental refresh" was only done in this quieter form).
- Past about 285,000 rows the stretched scroll bar cannot address every row by scrolling alone; the
  keyboard, search and jump-to-commit still reach all of them (`docs/performance.md`).
- Undo cannot bring back untracked files, nor a stash's untracked files that changed since.
- Linux builds in CI but is untested (Phase 15).
- Bitbucket and Azure DevOps have no sign-in flow (Phase 12).
