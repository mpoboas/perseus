# Changelog

Commit subjects are the detailed changelog (`git log --format=%s`); this file is the summary for each release.

## Unreleased

- The clone and create windows are laid out properly again: the list of sources had its icons and names on top of
  each other. Names sit beside their fields, the folder is filled in from where your repositories already are,
  the window keeps its size between sources, and the clone window is translated.
- Choosing a repository of your account works as in GitKraken: one field that opens the list under it, searches as you
  type and shows what you chose. *Full path* lets you give the folder another name.
- The clone window no longer offers to fork. Forking the open repository stays in the sidebar and the palette.
- Clone only part of a repository: *Shallow clone* (one branch, by number of commits or since a date) and *Sparse
  checkout* (only the files and folders you list).
- Repositories cloned with a limited history, here or with `git clone --depth`, now show their graph. Before, it failed
  with "An object with id … could not be found".

## 0.4.0: hovering, clicking and a window that remembers

**Hovering and clicking, in the whole window**
- Sidebar: every branch, tag, folder and remote has an eye that hides it from the graph and three dots that open the
  same menu as a right-click. Section titles open with a click, fill the sidebar with a double click and choose
  which sections are shown with a right-click; their count turns into a *+* under the pointer. Remotes, worktrees, submodules,
  issues and Gitflow branches have menus of their own, and clicking a stash shows what is in it.
- Graph: hovering a label shows its whole name and the labels it was covering, and after a moment gently fades the
  commits outside that branch's own line. Every column, the graph included, can be resized from anywhere along its divider. Each column has its own tooltip: the whole message, the author's address, the date. The uncommitted changes row has a menu.
- Files: *Stage File* appears on the row under the pointer, folders can be staged at once, Ctrl/Cmd and Shift select
  several files, and a right-click offers stash, discard, ignore, open in the editor, show in folder and copy path.
- A commit says when there are uncommitted changes and takes you to them.
- Repository lists have a right-click menu. Tooltips look the same everywhere, and everything that can be
  clicked says so with the pointer.

**The window**
- Opens with the size and in the place it had when it was closed, maximized or full screen included. The first time it
  fills the screen.
- The graph's scroll bar no longer turns white on macOS when all commits fit.

## 0.3.0: closer to GitKraken, profiles that carry everything

**Closer to GitKraken**
- The window is laid out like GitKraken's: repository tabs in the title bar, repository and branch pickers, a
  centred toolbar with labels above the icons, collapsible sidebar sections and one panel on the right.
- The tab row also holds the list of open tabs, Settings and the active profile. The toolbar gained the branch's pull
  request, *Terminal*, *Actions* (the command palette) and *Search* (commits). Force push and push tags are on a right-click on
  *Push* and in the palette; the theme is in *Settings → UI Customization*, and the keyboard shortcuts are in the status bar.
- The changes panel says how many files changed and on which branch, stages everything with a green button, and
  keeps hook and co-author options under *Commit options*. The commit button says what is still missing.
- The commit graph has square, rounded corners, colour bands that end in a bright edge, and branch labels of one
  width in their lane's colour. Midnight is the new default palette, with a neutral grey and its own lane colours;
  Slate and Indigo stay in *Settings → UI Customization*.
- Tabs: hovering one shows the folder, dragging reorders them, a right-click renames, favorites or closes, and the
  arrow lists them with a search box. *New Tab* and *Repository management* are pages in the window, the second one with
  each repository's branch and changes. The bell keeps the messages that have already gone away.
- Toolbar: *Pull* has four modes, where the circle sets the default and the name runs it; *Branch* asks for the name in
  the graph itself; *Stash* works at once, named after the text in the commit box (right-click to write a message);
  *Search* is a bar over the graph with the count and the previous and next match; the conflict button explains its
  answer in a panel, and merging is a choice there and no longer what a click does.
- Shortcuts: new tab, close tab, tabs list and Ctrl/⌘ 1 to 9. All but the last can be changed.

**Profiles**
- A profile now carries everything: author, sign-ins, SSH and signing keys, open tabs, theme and preferences. A new
  one starts with a copy of what is in use, and switching puts back what the other had.
- Profiles have their own page in Settings, with an icon and colour for each, and pages for SSH, integrations and
  commit signing that follow the active one. The list in the toolbar switches between them.
- *Keep my .gitconfig updated* (off by default) writes the active profile to your global Git configuration, for the
  terminal and other tools. Turning it off puts back what was there.

**Signing in**
- *Sign in with GitHub* is one click from the toolbar's profile menu, the welcome screen and the clone and create
  dialogs. The browser opens with the code already copied, and a profile is made from the account if there is
  none. It keeps the name and address your Git configuration already uses.

**Fewer password prompts on macOS**
- Only the app opens the keychain, once per run. Git's credential helper asks the app for the token, where it
  used to be a second program that macOS asked about separately.
- Tokens are kept through macOS's own `security` tool, as GitHub's CLI does, so an update of Perseus no longer brings
  the prompts back. Tokens you already have move over the first time they are read, which may ask one last time.
  The other side of this is in `docs/threat-model.md`: other programs you run can read them the same way.

**Pictures**
- Authors no longer lose their picture because their newest commit was not pushed yet. Pictures are kept on disk
  between runs, and your own shows without a commit on screen.

## 0.2.0: automatic updates

**Automatic updates**
- Perseus now updates itself: shortly after start-up and every six hours it checks GitHub Releases, and when a
  new version is out a small notice offers *Restart to update*, which downloads, verifies the signature,
  installs and relaunches. *Check for updates* is in the command palette and in *Settings → General → Updates*,
  where the automatic checks can be turned off.
- **If you have 0.1.0, install the next version by hand once** (download it from the releases page): 0.1.0 has
  no updater. From then on, updates arrive by themselves.

## 0.1.0: first release

The first public version of Perseus: a fast, free and open-source visual Git client built with Tauri and Rust.

**Git, every day**
- A commit graph drawn on a canvas and streamed from Rust, smooth on repositories with 100,000+ commits.
- Stage files, hunks and single lines; commit, amend, stash, tags, branches, merge, rebase, cherry-pick, revert,
  reset, fetch / pull / push (with force-with-lease), and undo / redo of branch moves, tags, stashes and file edits.
- Drag a branch or commit onto another to merge, rebase or cherry-pick, with a preview of conflicts first.
- Conflict resolver, interactive rebase editor, file history, blame, search, patch export and apply.
- Several repositories as tabs with favorites and names of your own, clone and init from the app, submodules,
  linked worktrees, Git LFS, Gitflow, auto-fetch and repository maintenance.

**Accounts and hosts**
- Identity profiles (name, e-mail, SSH key, signing key, sign-in) picked by remote, without touching your Git
  configuration; SSH commit signing and signature badges.
- GitHub and GitLab sign-in (device flow / PKCE) or a token; pull and merge requests, issues, CI state, forking,
  and creating and publishing repositories. Secrets live in the operating system's keychain.
- No account required, no telemetry; nothing is sent anywhere except to the Git hosts you talk to.

**Make it yours**
- Light, dark and system themes in two palettes (Slate and Indigo), zoom from 50% to 200%.
- Every keyboard shortcut can be changed (*Settings → Keyboard shortcuts*), with ⌘ on macOS and Ctrl elsewhere.
- Interface in English or European Portuguese (the welcome screen, toolbar, status bar and the shortcut and
  appearance settings are translated; the rest follows).

**Accessibility**
- Contrast of all four themes is tested against WCAG AA; the commit graph is also offered to screen readers as a
  list; the menu key opens the selected commit's context menu; high-contrast modes are handled. A pass with real
  screen readers has not been done yet (`docs/accessibility.md`).

**Platforms**
- Windows is the best tested platform: the installer is built and the end-to-end tests run against it in CI.
  macOS gets one disk image for Apple silicon and Intel (macOS 12 or later), and the app has been launched;
  Linux builds in CI but has not been run by hand.
- Downloads are on the GitHub releases page.
- Installers are not code-signed or notarized yet, so Windows SmartScreen and macOS Gatekeeper will warn on first
  launch (`docs/releasing.md`).

**Known gaps**: in-app pull request review, Bitbucket and Azure DevOps, workspaces, per-line conflict picks, GPG
signing and an integrated terminal. See `docs/roadmap.md`.
