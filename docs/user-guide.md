# Perseus user guide

## First steps

1. **Open a repository** (`Ctrl+O`), **clone** one, or **create** a new one from the welcome screen
   or the command palette. Repositories you opened before are listed on the welcome screen, and the ones you had
   open come back as tabs. The window reopens with the size and in the place you left it.
2. The **graph** in the middle shows the history (branch and tag labels in their own column on the left,
   an avatar on every commit, small rings for merges), the **sidebar** on the left lists branches, tags,
   remotes, stashes and (when the repository has them) pull requests, submodules, worktrees and LFS
   patterns, and the **right panel** shows the selected commit or your working changes.
3. **Right-click** almost anything for what can be done with it. In the sidebar the three dots on a row open the same
   menu.
4. Press **`Ctrl+K`** at any time for the command palette: every action, every branch, every profile.

## Your repositories

- **Tabs** are in the title bar: `Ctrl+T` opens a new one, `Ctrl+W` closes it, `Ctrl+1` to `Ctrl+9` go to one, dragging
  reorders them, and the arrow at the end lists them all with a search box.
- **Repository management** (the folder icon beside the tabs, or the palette) is a page with your open, favorite and
  recent repositories, each with its branch and how many files changed.
- **Clone** (welcome screen, toolbar repository picker, or the palette) has a list of sources down the left,
  like GitKraken's: *Clone with URL*, and one entry per host you can sign in to (GitHub.com, GitLab.com, and
  other GitHub or GitLab hosts your profile has a login for). Pick a host, then
  click *Repository to clone* to see the repositories of your account (up to 500), grouped by owner or
  organization. Type to search them; a lock marks private ones and a fork icon marks forks. They are cloned into
  the folder under *Where to clone to* (*Browse* changes it; it starts as the folder you used last, or the one
  most of your recent repositories are in), in a folder named after the repository unless you write another name
  in *Full path*. This needs the profile to be signed in to that host.
  Two options bring only part of a repository. *Shallow clone* brings one branch, limited to a number of commits
  or to those since a date. *Sparse checkout* puts only the files and folders you list (one per line) in the
  folder, besides the files at the top of the repository.
- **Create** (welcome screen or palette → *Create a new repository…*) uses the same layout: *Local only* makes a
  folder with a new repository in it (optionally with a README as the first commit); *GitHub.com* or *GitLab.com*
  also creates it on the host, under your account or one of your organizations or groups, private or public, and
  pushes the first commit, so it is on the host straight away. The local repository is made first: if the host
  refuses (the name is taken, no permission), you keep the local one and are told why, and if the push fails you
  can push again from the toolbar. Template files (`.gitignore`, a license) are not offered yet.
- **Favorites**: the star next to a repository (welcome screen, the repository picker in the toolbar, or a
  tab's right-click menu) pins it under *Favorites*, listed first and by name. Favorites never fall off the
  list of recent repositories; the other recents keep the last 20.
- **Names**: *Rename* (the pencil on the welcome screen, a tab's menu, double-clicking a tab, or the palette)
  gives a repository a name of your own, shown in tabs, lists and the toolbar. The folder keeps its name,
  which stays visible next to it; clearing the field goes back to the folder's name.
- **Tabs per profile**: each profile keeps its own set of open tabs. When *you* switch profile (the profile menu at
  the top right, or the palette) Perseus keeps the tabs of the profile you leave and brings back the other's, with the repository
  that was in front. A profile with no tabs yet starts with the repository you are looking at. A profile
  that a repository's rule or pin picks on opening does not move your tabs.
- **Links**: *Copy a Perseus link to this repository* (palette) and *Copy a Perseus link to this commit* (a
  commit's menu) make `perseus-app://open?path=…&commit=…` addresses. Opening one, from a chat or a web page,
  opens the repository in Perseus and selects the commit. A link only ever opens a folder and shows a
  commit. A repository Perseus has opened before opens straight away; a folder it has not seen asks you
  first, in a window of its own. Installed copies register the `perseus-app://` address themselves; for a
  copy you only unpacked, use *Settings → General → Links → Register for this user*. Launching Perseus a
  second time (with or without a link) brings the running window forward instead of opening another.
- **Maintenance** (palette → *Repository maintenance…*): shows how many loose and packed objects the
  repository has and whether Git would soon clean it up itself, and runs *Optimize* (`git gc`: it only removes
  unreachable objects older than two weeks), *Rebuild the commit graph file*, *Check integrity* (`git fsck`,
  listing what it finds), *Forget stale remote branches* and a slower *Deep optimize*. Any of them can be
  stopped. There is deliberately no "delete everything unreachable now".

## Committing

- Select the **uncommitted changes** row at the top of the graph (`// WIP`). The panel on the right lists the files:
  hover one and press **Stage File** or **Unstage File**, or use **Stage All Changes**. *Path* and *Tree* change how
  they are listed, and in the tree a whole folder can be staged at once. Click a file to see its diff.
- `Ctrl`/`⌘`+click and `Shift`+click select several files. A right-click offers stage, stash, discard, ignore, history,
  blame, open in the editor, show in folder and copy path for what is selected.
- In a diff, tick **single hunks** or **single lines** to stage only part of a file.
- Diffs are **coloured by language** (about twenty-five languages and config formats), and the **words
  that changed** inside a removed and the added line that replaces it are marked. The two icons in the
  diff's header switch between **one column** and **side by side**; Settings → UI Customization sets the
  default, can turn the colours and word marks off, and opens diffs below the graph instead of in its place.
- **Pictures** (PNG, JPEG, GIF, WebP, BMP, ICO, AVIF, SVG) are shown instead of a text diff: the before and
  the after side by side, or a **Swipe** slider to wipe one over the other, with their sizes. Tiny images are
  enlarged so they can be seen. An SVG can be read as text too.
- Write a summary (and optionally a description), then **Commit** or press `Ctrl+Enter`.
- **Amend the last commit** pre-fills its message. **Add co-authors** appends `Co-authored-by`
  trailers. **Skip commit hooks** runs `git commit --no-verify`. Both are under **Commit options**.
- If a staged file is larger than the limit set in **Preferences** (50 MB by default) a warning
  appears before you commit, with a shortcut to track that type of file with Git LFS.
- **Stash** in the toolbar saves your work aside at once, named after the text in the commit box; right-click it, or use
  the tray beside the *Commit* tab, to write a message. To stash only some files, select them and right-click.
  Stashes appear in the sidebar: click one to see what is in it, right-click to apply, pop or drop.

## Branches, merging and history editing

- **Undo** and **Redo** (toolbar, palette, `Ctrl+Z` / `Ctrl+Shift+Z`) put things back as they were before the
  last action: a commit (its changes stay staged), merge, rebase, checkout, branch delete, **tag** created or
  deleted, **stash** pushed, popped or dropped, and **staging, unstaging and discarding** changes to tracked
  files. Nothing that was pushed is touched. An undo that would overwrite newer work is refused with a message
  and changes nothing: a discard is only brought back while the files are still as the discard left them.
  Untracked files cannot be brought back (git never stored them), except those a stash pop restored, which
  go away again if they are still as they were stashed. The history lasts until you close Perseus.
- In the graph a **laptop** on a branch label means the branch exists on this computer and a **cloud** means a
  remote has it too. Hover a label for its whole name and the labels it was covering; after a moment the commits
  outside that branch's own line fade. Hovering a commit with no label shows, faded, the branch it belongs to.
- Drag the divider between two **columns** of the graph, anywhere along its height, to resize them. The funnel in the
  *Author* header dims every commit by somebody else.
- The toolbar has, on the left, the **repository** and **branch** pickers. Click the repository name to
  search your recent repositories (**View all repositories** lists them with their folders; the three
  icons open, clone or create one). Click the branch name to search the branches and switch with one
  click; type to also find remote branches. The command palette (`Ctrl+K`) has the other repository actions:
  remotes, file manager, editor, patches, maintenance, close.
- Beside the branch is **conflict detection**: it asks git whether the current branch would merge cleanly
  into the main branch (`origin/main`, else `origin/master`, `main` or `master`) and updates whenever
  either moves. Hover it for the answer, or press it for a panel with the files that would clash. **Merging** the current
  branch into the main branch is a choice in that panel: after a confirmation that repeats the conflict check, Perseus checks the
  main branch out (creating it from the remote if needed) and merges into it. On conflicts you resolve
  or abort from the working-tree row, as for any merge; undo (`Ctrl+Z`) takes the merge back. It needs git
  2.38 or newer and is off on the main branch itself.
- In the centre: **Undo, Redo, Pull, Push, Branch, Stash and Pop** (Pop applies the newest stash and removes it), then
  **Terminal**, which opens your own terminal in the repository. The arrow beside *Pull* lists fetch and three kinds of
  pull: the circle chooses what the button does, the name does it now. *Branch* asks for the name in the graph itself.
  On the right, *Actions* is the command palette and *Search* searches commits. Buttons that offer more on a right-click
  say so when you hover them.
- Double-click a branch to check it out; right-click for more (merge, rebase, rename, delete,
  hide from graph, show alone, open in a new worktree, create a pull request).
- **Drag** a branch or commit onto another to merge, rebase or cherry-pick. A dialog explains the
  result first, including whether it would conflict. Operations that rewrite history say so and
  ask for confirmation.
- **Conflicts**: the working-tree view shows a banner while a merge, rebase, cherry-pick or revert is
  paused. **Resolve…** opens the conflict editor (ours, theirs, both, or edit by hand); then
  **Continue** or **Abort**.
- **Interactive rebase**: right-click a commit and choose the interactive rebase action to reorder,
  squash, fix up, drop or reword the commits after it.
- **Cherry-pick several commits**: `Ctrl`+click commits in the graph to pick them one by one, or `Shift`+click
  to take the range from the selected one, then right-click → *Cherry-pick N commits onto…*. A dialog lists them
  oldest first: change the order with the arrows, leave some out, or tick *Combine them into a single commit*
  and write its message. If one conflicts the pick stops there and continues after you resolve it, with the usual
  banner. Merge commits are left out (pick the commits they merged).
- **Gitflow** (palette: *Gitflow: set up…*, *start a feature / release / hotfix…*, *finish the current branch…*):
  set up names the main and develop branches and the prefixes (creating develop if needed) and stores them with
  the same keys `git flow init` uses, so either tool works on the repository. Starting a feature or release
  branches from develop, a hotfix from the main branch. Finishing merges a feature into develop; a release or
  hotfix goes into main, is tagged, and goes back into develop; the branch is removed unless you keep it. If a
  merge stops on conflicts, resolve and continue, then finish again: steps already done are skipped. Once set up,
  the sidebar lists the open branches with a finish button.
- **Reset**, **revert**, **tags** and **discard changes** are on the context menus. Discarding
  always asks first. Tags can be pushed one by one to the remote (`origin`, or the repository's only remote),
  deleted there, or all pushed from the Push menu.

## Finding things

- The graph handles very long histories: past about 285,000 rows the scroll bar is stretched so the last
  commit is still reachable (browsers cannot scroll an area that tall). The mouse wheel keeps moving by rows;
  drag the scroll bar, or use `Home`, `End` and the page keys, to cover distance.
- `Ctrl+F` opens a search bar over the graph, by message, author or content, with the count and the previous and next
  match.
- Right-click a file in a commit or in the working-tree view for its **history** and **blame**.
- The eye on a branch, tag, folder or remote in the sidebar hides it from the graph; *Show only* in its menu shows it alone.
  Both are remembered per repository.
- Sidebar sections open with a click and fill the sidebar with a double click; right-click a title to choose which
  sections are shown.

## Remotes, sign-in and profiles

- **Pull** (with fetch in its menu) and **Push** are in the toolbar; right-click *Push* for
  force push (it uses `--force-with-lease`) and pushing tags. Long operations can be cancelled.
- **Sign in with GitHub** (the profile menu at the top right, the welcome screen, or the clone and create dialogs) opens the
  browser with the code already copied. If you have no profile, one is made from the account.
- **Profiles** (*Settings → Profiles*, or the menu at the top right) carry everything that is yours: name and e-mail,
  sign-ins, SSH and signing keys, open tabs, theme and preferences. A new one starts with a copy of what is in use, and
  switching puts back what the other had.
  - **Automatic switching**: add a pattern such as `github.com/acme/*`; repositories whose remote
    matches use that profile. *Settings → Identity* pins one to the open repository.
  - **Other accounts** (*Settings → Integrations*): GitLab, self-hosted servers, or a personal access token. Tokens are
    stored in the operating system's keychain.
  - **SSH** (*Settings → SSH*): use the local agent, or one key for this profile, which Perseus can generate.
  - **Signing** (*Settings → Commit signing*): SSH, with the path of a key, or GPG, with the id of a key in your
    keyring (`gpg` must be installed). Signed commits show a badge in the commit details.
  - Your global Git configuration is left alone unless you tick *Keep my .gitconfig updated*, which writes the active
    profile to it for the terminal and other tools. Turning it off puts back what was there.
- If Git or SSH needs a password, a passphrase, or a "trust this host?" answer, Perseus shows the
  question in a dialog and passes your answer directly to the git process. Cancel to make the
  operation fail cleanly instead of waiting.

## Pull requests and issues

For repositories whose remote is on GitHub or GitLab and whose profile is signed in, the sidebar lists open
pull (or merge) requests with their CI state, and open issues. Click a pull request for a menu to check it out,
open it in the browser or merge it; use the branch menu to create one.

**Fork** (the link under the pull requests, or the palette's *Fork … on …*) copies the repository to your
account, or to an organization (GitHub) or group (GitLab) you name, under the same name or another one, and adds the
copy as a remote named after its owner. Choose *Make the fork origin* to follow the usual contributor setup:
the fork becomes `origin`, the original is kept as `upstream`, pushes go to the fork and pulls still follow the
original. The address of the new remote comes from the host's answer, and uses SSH when your `origin` does. The
host may need a moment before a new fork can be fetched. Forking needs a signed-in profile; asking again for an
existing fork gives you that fork.

## Submodules, worktrees and LFS

- **Submodules** appear in the sidebar with a marker when they are not downloaded or sit on a
  different commit than the project records. Double-click one to open it as its own tab; *Update all
  submodules* downloads and checks them out. *Add a submodule…* (sidebar, or the palette) takes an address or
  a folder on your computer and a folder inside the repository; the change is staged, so commit it.
- **Worktrees**: right-click a branch → *Check out in a new worktree…*, pick a parent folder, and
  Perseus creates `<folder>/<branch>`. Linked worktrees are listed in the sidebar; double-click to
  open, or remove one with the bin icon.
- **Git LFS**: the sidebar lists the patterns the repository tracks; if `git lfs` is installed you can
  track a new pattern.

## Settings

The gear at the top right (`Ctrl+,`, or `⌘,` on a Mac, or *Settings…* in the palette) opens Settings as a page of its own, laid out
like GitKraken's preferences: sections on the left, the chosen one on the right, everything saved the moment it
changes. `Esc` or *Exit Settings* goes back to where you were.

- **General**: auto-fetch interval (off by default), auto-prune, the default branch name for new repositories, the
  large-file warning, links and updates.
- **Profiles**, **SSH**, **Integrations** and **Commit signing**: who you commit as, and the keys and accounts of the
  active profile.
- **UI Customization**: language, theme (dark, light or follow the system), colours (Midnight, Slate or Indigo, each with a
  dark and a light version), zoom, toolbar labels, date format, which graph columns show, the ghost branch on
  hover, the coloured row bands, diffs, and profile pictures.
- **Keyboard shortcuts**: every shortcut that can move, with a recorder (see below).
- **Activity log**: every git command Perseus ran, with timing and the first line of any error. Passwords inside
  URLs are replaced by `***`. The log lives in memory only.
- **Repo-specific** (for the open repository): the profile it always uses, push after each commit, skip hooks by
  default, and the Git LFS patterns.

Profile pictures: for repositories on github.com, the picture of the GitHub account linked to each commit is
shown (GitHub's own commit record answers this, so it works even when the author's address is private), plus
your own signed-in account. Branches that exist on the remote show the remote owner's picture. Gravatar, which
covers people GitHub does not know, is a separate opt-in because it sends a hash of each address to a third
party. A setting turns all pictures off.

## Keyboard shortcuts

Press `?` for the full list. On a Mac `Ctrl` below is `⌘`. The most useful: `Ctrl+K` palette, `Ctrl+O` open,
`Ctrl+T` / `Ctrl+W` new and close tab, `Ctrl+F` search, `Ctrl+B` sidebar, `F5` refresh, `Ctrl+Enter` commit, `Ctrl+=` / `Ctrl+-` / `Ctrl+0` zoom,
`Esc` close the diff. In the graph, the arrow keys, Page Up/Down and Home/End move between commits, and the
menu key (or `Shift+F10`) opens the selected commit's context menu.

To change one, open *Settings → Keyboard shortcuts*, press **Change** next to the action and then the keys you
want. A combination that something else already uses is shown first and only taken when you confirm; a bare
letter is refused, since it would be typed into text boxes. The ✕ removes a shortcut, the arrow restores its
default, and *Restore all defaults* undoes everything. Changes apply at once and are remembered.

Perseus can also speak Portuguese (Portugal): *Settings → UI Customization → Language*. Not every message is
translated yet; see `docs/localisation.md`. For keyboard, screen-reader and contrast details see
`docs/accessibility.md`.

## Where your data lives

- Profiles, recent repositories, the window's size and downloaded profile pictures: the application data folder
  (`%APPDATA%\dev.perseus.app` on Windows, `~/Library/Application Support/dev.perseus.app` on macOS). Set `PERSEUS_DATA_DIR` to use another folder.
- Tokens: the operating system keychain, never a file.
- Crash log: if Perseus ever panics, a line describing it is appended to `perseus.log` in that same
  folder (rotated at 256 KB). It stays on your computer; attach it to a bug report if you want to.
- Preferences such as pane sizes and theme: the web view's local storage.
- Perseus talks to the Git hosts and OAuth providers you use, to GitHub to look for updates and for profile pictures, and
  to Gravatar only if you turn it on. There is no telemetry.

## Updates

Perseus looks for a new version shortly after it starts and every six hours, and offers *Restart to update* when there
is one. *Check for updates* is in the palette and in *Settings → General → Updates*, where the automatic checks can be
turned off.
