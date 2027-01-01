import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GitCommitHorizontal,
  Minus,
  Plus,
  Trash2,
  FolderOpen,
  Terminal,
  Code2,
  GitBranch,
  GitBranchPlus,
  History,
  Archive,
  Cable,
  Download,
  FolderPlus,
  Keyboard,
  Package,
  GitMerge,
  Search,
  Settings,
  Moon,
  PanelLeft,
  RefreshCw,
  Sun,
  Tag,
  User,
  Users,
  X,
  Redo2,
  Undo2,
  Pencil,
  Star,
  Link2,
  Wrench,
  GitFork,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { type Endpoint, type GraphAction, type Head, dropActions, menuActions } from "./actions";
import { type ChangeGroup, ChangesPanel } from "./ChangesPanel";
import { CommandPalette, type PaletteItem } from "./CommandPalette";
import { UpdateBanner, checkForUpdatesNow } from "./UpdateBanner";
import { t } from "./i18n";
import { CommitStore } from "./commitStore";
import { ConfirmDialog } from "./ConfirmDialog";
import { FileHistoryDialog } from "./FileHistoryDialog";
import { DetailPanel } from "./DetailPanel";
import { DiffView } from "./DiffView";
import { GraphCanvas, type WipSummary } from "./GraphCanvas";
import type { Subject } from "./graphLayout";
import {
  type CommitDetail,
  type DiffTarget,
  type FileChange,
  type StatusEntry,
  type Submodule,
  type Worktree,
  type ChangeSet,
  type GitOp,
  type CiState,
  type GitAction,
  type GraphFilter,
  type HostingInfo,
  type OAuthKind,
  type Issue,
  type MergeMethod,
  type LargeFile,
  type PullRequest,
  type Question,
  type Signature,
  type Prediction,
  type Resolution,
  type TodoItem,
  type HunkPick,
  type PatchSource,
  type PatchMode,
  type ProfilesSnapshot,
  type Profile,
  type RecentRepo,
  type RefInfo,
  type RemoteInfo,
  type RepoInfo,
  type RepoStatus,
  type StashEntry,
  cancelGitOp,
  answerAskpass,
  addWorktree,
  applyPatchFile,
  type CloneOptions,
  cloneRepo,
  checkoutPullRequest,
  cancelStream,
  ciState,
  closeRepo,
  createPullRequest,
  hostingInfo,
  listIssues,
  listPullRequests,
  mergePullRequest,
  openInBrowser,
  cloneFromHost,
  createRepository,
  type ChosenFolder,
  type CreateRequest,
  type RemoteRepo,
  interactiveRebase,
  openIn,
  predictMerge,
  setZoom,
  predictPick,
  resolveConflict,
  commitDetail,
  commitSignature,
  commitFiles,
  commitTemplate,
  createCommit,
  exportPatch,
  gitAction,
  undoRestore,
  undoSnapshot,
  type UndoSnapshot,
  listProfiles,
  listRecentRepos,
  listRefs,
  listRemotes,
  largeStagedFiles,
  lfsTrack,
  listStashes,
  newBranch,
  newOpId,
  openRecentRepo,
  pickAndOpenRepo,
  deleteProfile,
  removeRecentRepo,
  repoStatus,
  runGitOp,
  setActiveProfile,
  setRepoAlias,
  setRepoFavorite,
  forkRepository,
  watchLinks,
  type DeepLink,
  stagePaths,
  streamCommits,
  switchRef,
  unstagePaths,
  openNestedRepo,
  removeWorktree,
  unwatchRepo,
  updateSubmodules,
  addSubmodule,
  flowFinish,
  flowInit,
  flowStart,
  flowStatus,
  type FlowConfig,
  type FlowKind,
  watchAskpass,
  watchRepo,
} from "./ipc";
import { readPref, usePref, writePref } from "./lib/prefs";
import { actionFor, tabFromEvent, undoHint, useBindings } from "./lib/shortcuts";
import { ZOOM_DEFAULT, ZOOM_PREF, sanitizeZoom, stepZoom } from "./lib/zoom";
import { useThemePref } from "./lib/theme";
import { AskpassDialog } from "./AskpassDialog";
import { ExtrasSections } from "./ExtrasSections";
import { type PageId, SettingsPage } from "./settings/SettingsPage";
import { KEYS, LARGE_FILE_DEFAULT, repoKey } from "./settings/keys";
import { CloneDialog } from "./CloneDialog";
import { CreateRepoDialog } from "./CreateRepoDialog";
import { CreatePrDialog } from "./CreatePrDialog";
import { ConflictDialog } from "./ConflictDialog";
import { RebaseDialog } from "./RebaseDialog";
import { NewBranchDialog } from "./NewBranchDialog";
import { ProfileMenu } from "./ProfileMenu";
import { RepoTabs, type Tab as RepoTab } from "./RepoTabs";
import { RenameRepoDialog } from "./RenameRepoDialog";
import { MaintenanceDialog } from "./MaintenanceDialog";
import { ForkDialog } from "./ForkDialog";
import { SearchDialog } from "./SearchDialog";
import { RemotesDialog } from "./RemotesDialog";
import { StashDialog } from "./StashDialog";
import { AddSubmoduleDialog } from "./AddSubmoduleDialog";
import { FlowFinishDialog, FlowInitDialog, FlowStartDialog } from "./GitflowDialogs";
import { CherryPickDialog, type PickCommit } from "./CherryPickDialog";
import { profileFor, type ProfileRule, RULES_KEY } from "./lib/profileRules";
import { TABSETS_KEY, adoptProfilePrefs, forgetProfile, seedProfile } from "./lib/profilePrefs";
import { ProfileDialog } from "./ProfileDialog";
import { GraphSearch } from "./GraphSearch";
import { Notifications } from "./Notifications";
import type { PullDefault } from "./PullMenu";
import { ReposPage } from "./ReposPage";
import { SignInDialog } from "./SignIn";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";
import { Toolbar } from "./Toolbar";
import { retryAvatars, setAvatarRepo } from "./lib/avatars";
import { undoName } from "./lib/format";
import { moveTab, perseusLink, repoLabel, restoreTabs, swapTabSets, type TabSets } from "./lib/repos";
import { layoutMenu } from "./menuLayout";
import { IconButton, Menu, type MenuItem, type PopEntry, Splitter, usePopMenu, useToast } from "./ui";
import { Welcome } from "./Welcome";

interface ActOptions {
  /** Toast shown when the action succeeds (quiet by default). */
  done?: string;
  /** Title of the error toast. */
  fail?: string;
  /** The action edits tracked files (staging, discarding, stashing), so undo records them too. */
  files?: boolean;
}

/** Actions that change files or the index, so their undo needs the file state. */
const FILE_ACTIONS = new Set(["ignore", "discard", "patch", "stash_push", "stash_apply", "stash_pop", "stash_drop"]);

/** One step of the undo history: the branches before and after an action. */
interface UndoEntry {
  label: string;
  before: UndoSnapshot;
  after: UndoSnapshot;
  /** Moving back keeps the changes staged (commits and amends) instead of restoring the files. */
  soft: boolean;
}

const lastOf = <T,>(list: T[]): T | undefined => list[list.length - 1];

const sameSnapshot = (a: UndoSnapshot, b: UndoSnapshot) => JSON.stringify(a) === JSON.stringify(b);

function App() {
  const toast = useToast();
  const [theme, setTheme] = useThemePref();

  const [repo, setRepo] = useState<RepoInfo | null>(null);
  const [recents, setRecents] = useState<RecentRepo[]>([]);
  const [refs, setRefs] = useState<RefInfo[]>([]);
  const [stashes, setStashes] = useState<StashEntry[]>([]);
  const [remotes, setRemotes] = useState<RemoteInfo[]>([]);
  /** Where tag pushes go: `origin`, or the repository's first remote when it has none by that name. */
  const defaultRemote = remotes.some((r) => r.name === "origin") ? "origin" : (remotes[0]?.name ?? "origin");
  const [cancellable, setCancellable] = useState(false);
  const [stashOpen, setStashOpen] = useState(false);
  const [addSubmoduleOpen, setAddSubmoduleOpen] = useState(false);
  /** Which Gitflow dialog is open. `then` is the branch to start once the set-up it interrupted is done. */
  const [flowDialog, setFlowDialog] = useState<
    | { type: "init"; initial: FlowConfig; then: FlowKind | null }
    | { type: "start"; kind: FlowKind }
    | { type: "finish"; kind: FlowKind; name: string }
    | null
  >(null);
  /** Commit rows picked with Ctrl/Shift+click (two or more; a single one is just the selection). */
  const [picked, setPicked] = useState<number[]>([]);
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  /** The commits offered to the cherry-pick dialog, oldest first. */
  const [pickCommits, setPickCommits] = useState<PickCommit[] | null>(null);
  /** The remotes dialog; a name opens it with that remote being edited. */
  const [remotesOpen, setRemotesOpen] = useState<boolean | string>(false);
  /** The repository (by folder) being renamed. */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const [forkOpen, setForkOpen] = useState(false);
  /** A commit named by a link, selected once the graph has loaded. */
  const pendingCommit = useRef<{ path: string; commit: string } | null>(null);
  /** A link opened a repository, so the start-up restore must not replace it with the last session's. */
  const linkOpened = useRef(false);
  const gotoCommitRef = useRef<(prefix: string) => void>(() => undefined);
  const [historyPath, setHistoryPath] = useState<string | null>(null);
  const [historyView, setHistoryView] = useState<"history" | "blame">("history");
  const [searchOpen, setSearchOpen] = useState(false);
  /** The bar over the graph; `searchOpen` is the dialog with every filter. */
  const [finding, setFinding] = useState(false);
  /** What fills the window: the repository, the New Tab page, or the list of every repository. */
  const [front, setFront] = useState<"repo" | "new" | "repos">("repo");
  const [newTab, setNewTab] = useState(false);
  const [tabListOpen, setTabListOpen] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [signature, setSignature] = useState<Signature | null>(null);
  const autoProfileFor = useRef<number | null>(null);
  const [hosting, setHosting] = useState<HostingInfo | null>(null);
  const [pulls, setPulls] = useState<PullRequest[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [ci, setCi] = useState<Record<string, CiState>>({});
  const [hostingError, setHostingError] = useState<string | null>(null);
  const [prBranch, setPrBranch] = useState<string | null>(null);
  const [resolvePath, setResolvePath] = useState<string | null>(null);
  const [rebaseBase, setRebaseBase] = useState<{ oid: string; label: string } | null>(null);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [filter, setFilter] = useState<GraphFilter>({ hidden: [], solo: [] });
  const [tabs, setTabs] = usePref<RepoTab[]>("session.tabs", []);
  const restored = useRef(false);
  const [status, setStatus] = useState<RepoStatus | null>(null);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState("");
  const [lastError, setLastError] = useState<{ title: string; detail: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const [selected, setSelected] = useState<number | "wip" | null>(null);
  const [detail, setDetail] = useState<CommitDetail | null>(null);
  /** A stash shown in the details panel: it is a commit, but not one of the graph's rows. */
  const [peek, setPeek] = useState<string | null>(null);
  const pop = usePopMenu();
  const [files, setFiles] = useState<FileChange[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffTarget | null>(null);
  const [diffVersion, setDiffVersion] = useState(0);
  const [reveal, setReveal] = useState<{ row: number; nonce: number } | null>(null);
  const [profiles, setProfiles] = useState<ProfilesSnapshot | null>(null);
  /** Adding (null) or editing a profile. */
  const [profileForm, setProfileForm] = useState<{ profile: Profile | null } | null>(null);
  const [signInTo, setSignInTo] = useState<OAuthKind | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsPage, setSettingsPage] = useState<PageId>("general");
  const openSettings = (page: PageId = "general") => {
    setSettingsPage(page);
    setSettingsOpen(true);
  };
  const [largeFiles, setLargeFiles] = useState<LargeFile[]>([]);
  const [newBranchOpen, setNewBranchOpen] = useState(false);
  /** The name of a new branch is being typed in the graph itself. */
  const [naming, setNaming] = useState(false);
  const draft = useRef<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; actions: GraphAction[] } | null>(null);
  const [confirm, setConfirm] = useState<GraphAction[] | null>(null);

  const [pullMode, setPullMode] = usePref<PullDefault>("git.pullMode", "ff_only");
  const [sidebarOpen, setSidebarOpen] = usePref("layout.sidebarOpen", true);
  const keys = useBindings();
  const [zoomPref, setZoomPref] = usePref<number>(ZOOM_PREF, ZOOM_DEFAULT);
  const zoom = sanitizeZoom(zoomPref);
  useEffect(() => {
    // The browser pane (`pnpm dev`) has no backend to ask; there the call simply fails and the page stays at 100%.
    setZoom(zoom / 100).catch(() => undefined);
  }, [zoom]);
  const [sidebarRail, setSidebarRail] = usePref("sidebarRail", false);
  const [sidebarW, setSidebarW] = usePref("layout.sidebarW", 248);
  const [rightW, setRightW] = usePref("layout.rightW", 380);
  const [diffPlace] = usePref<"inplace" | "below">(KEYS.diffPlace, "inplace");
  const [diffH, setDiffH] = usePref("layout.diffH", 320);
  const [authorW, setAuthorW] = usePref("layout.authorW", 170);
  const [dateW, setDateW] = usePref("layout.dateW", 180);
  const [refsW, setRefsW] = usePref("layout.refsW", 190);
  const [graphW, setGraphW] = usePref("layout.graphW", 0);
  const [dateStyle] = usePref<"absolute" | "relative">(KEYS.dateStyle, "absolute");
  const [showRefs] = usePref<boolean>(KEYS.graphRefs, true);
  const [showAuthor] = usePref<boolean>(KEYS.graphAuthor, true);
  const [showDate] = usePref<boolean>(KEYS.graphDate, true);
  const [ghostBranch] = usePref<boolean>(KEYS.graphGhost, true);
  const [rowBands] = usePref<boolean>(KEYS.graphBands, true);
  const [toolbarLabels] = usePref<boolean>(KEYS.toolbarLabels, true);
  const [autoFetchMinutes] = usePref<number>(KEYS.autoFetch, 0);
  const [autoPrune] = usePref<boolean>(KEYS.autoPrune, false);

  // Rows live outside React state: chunks of 500 would otherwise trigger a re-render each.
  const store = useRef(new CommitStore());
  const streamId = useRef<number | null>(null);
  const frame = useRef(0);
  const detailSeq = useRef(0);
  const wasInOperation = useRef(false);
  const selectedRef = useRef<number | "wip" | null>(null);
  /** Commit to re-select once a reload finishes (row numbers change when history reloads). */
  const keepOid = useRef<string | null>(null);
  /** The selection at the moment a reload started, to tell whether the user changed it meanwhile. */
  const keepSel = useRef<number | "wip" | null>(null);
  const watchId = useRef<number | null>(null);
  const undoStacks = useRef(new Map<string, { undo: UndoEntry[]; redo: UndoEntry[] }>());
  const [, setUndoTick] = useState(0);
  const opIdRef = useRef<number | null>(null);
  const filterRef = useRef<GraphFilter>({ hidden: [], solo: [] });
  const busyRef = useRef<string | null>(null);
  const lastActEnd = useRef(0);
  const adoptedAt = useRef(0);
  const pendingChange = useRef<ChangeSet>({ refs: false, worktree: false });
  const changeTimer = useRef(0);
  const onChangedRef = useRef<(c: ChangeSet) => void>(() => undefined);
  const repoRef = useRef<RepoInfo | null>(null);
  repoRef.current = repo;
  const [skipHooksDefault] = usePref<boolean>(repoKey(repo?.path ?? "-", "skipHooks"), false);
  const fetchOp = (): GitOp => ({ op: "fetch", prune: autoPrune });
  useEffect(() => setAvatarRepo(repo?.id ?? null), [repo?.id]);
  selectedRef.current = selected;
  busyRef.current = busy;

  const report = useCallback((title: string, e: unknown) => {
    const detail = String(e);
    setLastError({ title, detail });
    toast.error(title, detail);
  }, [toast]);

  const scheduleCount = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      setCount(store.current.length);
    });
  }, []);

  const reloadRecents = useCallback(async () => {
    try {
      setRecents(await listRecentRepos());
    } catch {
      /* the welcome list is a nicety; a failure here must not block anything */
    }
  }, []);

  const loadStatus = useCallback(
    async (info: RepoInfo) => {
      try {
        const s = await repoStatus(info.id);
        if (repoRef.current?.id !== info.id) return;
        // A merge/rebase/cherry-pick that stopped on conflicts needs the working-tree view: that is
        // where Abort and Continue live. Only jump on the transition, not on every refresh.
        if (s.operation && !wasInOperation.current) {
          setSelected("wip");
          setPicked([]);
        }
        wasInOperation.current = !!s.operation;
        setStatus(s);
      } catch (e) {
        report("Could not read the working tree", e);
      }
    },
    [report],
  );

  /**
   * Streams the history into the graph. A `silent` reload (after a commit, fetch or an external
   * change) fills a second store and swaps it in when done, so the graph never blanks or flickers
   * and keeps its scroll position.
   */
  const loadGraph = useCallback(
    async (info: RepoInfo, silent = false) => {
      if (streamId.current !== null) await cancelStream(streamId.current);
      const target = silent ? new CommitStore() : store.current;
      if (!silent) {
        store.current.clear();
        setCount(0);
        if (!keepOid.current) {
          setDetail(null);
          setFiles([]);
        }
        setLoaded("");
        setLoading(true);
      }
      const started = performance.now();
      const { streamId: id, done } = streamCommits(
        info.id,
        (chunk) => {
          target.push(chunk);
          if (!silent) scheduleCount();
        },
        filterRef.current,
      );
      streamId.current = id;
      try {
        const summary = await done;
        // A newer load took over while this one was running: it owns the state now, and this
        // result (built from an older store) must not overwrite it.
        if (streamId.current !== id) return;
        if (silent && summary.cancelled) return;
        if (silent) store.current = target;
        setCount(target.length);
        // Put the selection back on the same commit, unless the user picked another one while
        // the history was reloading in the background.
        if (keepOid.current && selectedRef.current === keepSel.current) {
          const row = target.index.get(keepOid.current);
          setSelected(row ?? null);
        }
        const secs = ((performance.now() - started) / 1000).toFixed(2);
        setLoaded(
          `${summary.total.toLocaleString()} commits · ${secs}s${summary.cancelled ? " (stopped)" : ""}`,
        );
        // A link that named a commit: show it now that the history is here.
        const wanted = pendingCommit.current;
        if (wanted && wanted.path === info.path && repoRef.current?.id === info.id) {
          pendingCommit.current = null;
          window.setTimeout(() => gotoCommitRef.current(wanted.commit), 0);
        }
      } catch (e) {
        report("Could not read the history", e);
      } finally {
        if (streamId.current === id) {
          keepOid.current = null;
          streamId.current = null;
          setLoading(false);
        }
      }
    },
    [report, scheduleCount],
  );

  const loadRefs = useCallback(
    async (info: RepoInfo) => {
      try {
        const [r, st, rm] = await Promise.all([
          listRefs(info.id),
          listStashes(info.id).catch(() => [] as StashEntry[]),
          listRemotes(info.id).catch(() => [] as RemoteInfo[]),
        ]);
        if (repoRef.current?.id === info.id) {
          setRefs(r);
          setStashes(st);
          setRemotes(rm);
        }
      } catch (e) {
        report("Could not list branches", e);
      }
    },
    [report],
  );

  /** Pull requests, issues and their checks. Quiet on failure: a repository without a provider is normal. */
  const loadHosting = useCallback(async (info: RepoInfo) => {
    try {
      const h = await hostingInfo(info.id);
      if (repoRef.current?.id !== info.id) return;
      setHosting(h);
      setHostingError(null);
      if (!h) {
        setPulls([]);
        setIssues([]);
        return;
      }
      const [p, i] = await Promise.allSettled([listPullRequests(info.id, "open"), listIssues(info.id)]);
      if (repoRef.current?.id !== info.id) return;
      setPulls(p.status === "fulfilled" ? p.value : []);
      setIssues(i.status === "fulfilled" ? i.value : []);
      const failure = [p, i].find((r) => r.status === "rejected");
      setHostingError(failure && failure.status === "rejected" ? String(failure.reason) : null);
      if (p.status === "fulfilled") {
        // Check states one request each, a few at a time, for the pull requests shown first.
        const shas = [...new Set(p.value.slice(0, 15).map((x) => x.head_sha).filter(Boolean))];
        for (let n = 0; n < shas.length; n += 4) {
          const batch = shas.slice(n, n + 4);
          const states = await Promise.allSettled(batch.map((sha) => ciState(info.id, sha)));
          if (repoRef.current?.id !== info.id) return;
          setCi((c) => ({
            ...c,
            ...Object.fromEntries(batch.flatMap((sha, k) => (states[k].status === "fulfilled" ? [[sha, states[k].value]] : []))),
          }));
        }
      }
    } catch {
      /* no provider, or offline */
    }
  }, []);

  /** "status" after staging; "all" after anything that can move refs or history. */
  const refresh = useCallback(
    async (scope: "status" | "all") => {
      const info = repoRef.current;
      if (!info) return;
      setDiffVersion((v) => v + 1);
      if (scope === "all") {
        setPicked([]);
        await Promise.all([loadStatus(info), loadRefs(info)]);
        // A reload re-numbers rows: remember the commit and find its new row when loading ends.
        const sel = selectedRef.current;
        keepOid.current = typeof sel === "number" ? (store.current.rows[sel]?.oid ?? null) : null;
        keepSel.current = sel;
        void loadGraph(info, true);
      } else {
        await loadStatus(info);
      }
    },
    [loadGraph, loadRefs, loadStatus],
  );

  /** Runs a mutation, then refreshes even on failure: a conflicted merge still changes state. */
  const act = useCallback(
    async (
      label: string,
      scope: "status" | "all",
      fn: (repoId: number) => Promise<unknown>,
      opts: ActOptions = {},
    ) => {
      const info = repoRef.current;
      if (!info) return false;
      setBusy(label);
      setProgress("");
      const files = !!opts.files;
      const before = scope === "all" || files ? await undoSnapshot(info.id, files).catch(() => null) : null;
      let ok = true;
      try {
        await fn(info.id);
      } catch (e) {
        ok = false;
        report(opts.fail ?? "That did not work", e);
      } finally {
        setBusy(null);
        setProgress("");
      }
      if (before) {
        // Whatever changed local branches, even a failed or half-finished action, can be undone.
        const after = await undoSnapshot(info.id, files).catch(() => null);
        if (after && !sameSnapshot(before, after)) {
          const stack = undoStack(info.path);
          stack.undo.push({ label, before, after, soft: /^(Committing|Amending)/.test(label) });
          stack.redo = [];
          setUndoTick((n) => n + 1);
        }
      }
      await refresh(scope);
      // The watcher also sees our own writes; the refresh above already covered them.
      lastActEnd.current = Date.now();
      // Announce success once the view shows it, not before.
      if (ok && opts.done) toast.success(opts.done);
      return ok;
    },
    [refresh, report, toast],
  );

  /** Undo and redo history of the open repository (kept in memory; it ends when the app closes). */
  const undoStack = (path: string) => {
    let s = undoStacks.current.get(path);
    if (!s) undoStacks.current.set(path, (s = { undo: [], redo: [] }));
    return s;
  };

  const stepHistory = async (direction: "undo" | "redo") => {
    const info = repoRef.current;
    if (!info || busyRef.current) return;
    const stack = undoStack(info.path);
    const from = direction === "undo" ? stack.undo : stack.redo;
    const entry = from.pop();
    if (!entry) return;
    setBusy(direction === "undo" ? "Undoing…" : "Redoing…");
    try {
      const [target, left] = direction === "undo" ? [entry.before, entry.after] : [entry.after, entry.before];
      await undoRestore(info.id, target, entry.soft, left);
      (direction === "undo" ? stack.redo : stack.undo).push(entry);
      toast.success(`${direction === "undo" ? "Undid" : "Redid"} ${undoName(entry.label)}`);
    } catch (e) {
      from.push(entry);
      report(direction === "undo" ? "Could not undo" : "Could not redo", e);
    } finally {
      setBusy(null);
      setUndoTick((n) => n + 1);
    }
    await refresh("all");
    lastActEnd.current = Date.now();
  };

  const gitOp = (label: string, op: GitOp, opts?: ActOptions) =>
    act(
      label,
      "all",
      async (id) => {
        const opId = newOpId();
        opIdRef.current = opId;
        setCancellable(true);
        try {
          await runGitOp(id, op, setProgress, opId);
        } finally {
          opIdRef.current = null;
          setCancellable(false);
        }
      },
      opts,
    );

  const cancelRunning = () => {
    if (opIdRef.current !== null) void cancelGitOp(opIdRef.current);
  };

  const doAction = (label: string, action: GitAction, opts?: ActOptions) =>
    act(label, "all", (id) => gitAction(id, action), { ...opts, files: opts?.files ?? FILE_ACTIONS.has(action.action) });

  /** Outside changes (an editor, a terminal, another git client) refresh what moved, quietly. */
  onChangedRef.current = (c) => {
    if (!repoRef.current) return;
    pendingChange.current = {
      refs: pendingChange.current.refs || c.refs,
      worktree: pendingChange.current.worktree || c.worktree,
    };
    // Our own writes and a freshly opened repository's first load already cover what moved, and
    // a running operation refreshes when it ends. Anything that arrives meanwhile waits and is
    // applied afterwards instead of being dropped.
    const wait = Math.max(
      700 - (Date.now() - lastActEnd.current),
      2000 - (Date.now() - adoptedAt.current),
      busyRef.current ? 500 : 0,
    );
    window.clearTimeout(changeTimer.current);
    changeTimer.current = window.setTimeout(
      () => {
        const info = repoRef.current;
        const pending = pendingChange.current;
        pendingChange.current = { refs: false, worktree: false };
        if (!info) return;
        if (busyRef.current) return onChangedRef.current(pending);
        if (pending.refs) void refresh("all");
        else if (pending.worktree) void loadStatus(info);
      },
      Math.max(0, wait),
    );
  };

  const startWatching = (info: RepoInfo) => {
    if (watchId.current !== null) void unwatchRepo(watchId.current);
    watchId.current = watchRepo(info.id, (c) => onChangedRef.current(c));
  };

  // Background fetch on a timer (Settings → General). A failure (say, a login that is needed)
  // pauses it until the next time the user fetches by hand, so no prompt can keep reappearing.
  const autoFetchHealthy = useRef(true);
  useEffect(() => {
    if (!repo || autoFetchMinutes <= 0) return;
    autoFetchHealthy.current = true;
    const timer = window.setInterval(() => {
      const info = repoRef.current;
      if (!info || busyRef.current || document.hidden || !autoFetchHealthy.current) return;
      runGitOp(info.id, { op: "fetch", prune: autoPrune }, () => undefined, newOpId()).then(
        () => void refresh("all"),
        () => {
          autoFetchHealthy.current = false;
        },
      );
    }, autoFetchMinutes * 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo?.id, autoFetchMinutes, autoPrune]);

  // ---- Graph gestures: drag and drop, and the right-click menu ----

  /** HEAD's branch and commit. The commit is found lazily: detached HEAD only shows in the graph rows. */
  const currentHead = (): Head => {
    const branch = status?.branch ?? null;
    const byRef = branch ? refs.find((r) => r.kind === "branch" && r.name === branch)?.target : undefined;
    const oid = byRef ?? store.current.rows.find((r) => r.refs.includes("HEAD"))?.oid ?? null;
    return { branch, oid };
  };

  /** Turns what the pointer touched into something the action rules understand. */
  const endpointFor = (s: Subject): Endpoint | null => {
    if (s.kind === "wip") return null;
    const row = store.current.rows[s.row];
    if (!row) return null;
    const parents = row.parents.length;
    const commit: Endpoint = { type: "commit", oid: row.oid, summary: row.summary, parents };
    if (s.kind === "commit") return commit;

    // The green HEAD badge stands for the checked-out branch, or for the commit if detached.
    const name = s.name === "HEAD" ? (status?.branch ?? null) : s.name;
    const ref = name ? refs.find((r) => r.name === name) : undefined;
    if (!ref) return commit;
    return { type: "ref", name: ref.name, kind: ref.kind, oid: ref.target, isHead: ref.is_head, parents };
  };

  const labelFor = (s: Subject): string => {
    const e = endpointFor(s);
    if (!e) return "";
    if (e.type === "ref") return e.name;
    return `${e.oid.slice(0, 7)} ${e.summary}`.slice(0, 60);
  };

  const hasTrackedChanges = !!status?.entries.some((e) => !e.untracked);

  const execute = (action: GraphAction, name: string) => {
    setConfirm(null);
    setMenu(null);
    const run = action.run;
    const opts: ActOptions = { done: `${action.confirmLabel} finished`, fail: `${action.confirmLabel} failed` };
    switch (run.type) {
      case "git":
        void gitOp(`${action.confirmLabel}…`, run.op, opts);
        break;
      case "switch":
        void act("Switching…", "all", (id) => switchRef(id, run.target), {
          done: "Checked out",
          fail: "Could not check out",
        });
        break;
      case "new_branch":
        void act("Creating branch…", "all", (id) => newBranch(id, name, run.start, true), {
          done: `Created ${name}`,
          fail: "Could not create the branch",
        });
        break;
      case "action": {
        const quick = typeof run.action === "function" ? run.action(name) : run.action;
        const title = quick.action.replace(/_/g, " ");
        void doAction(`${title}…`, quick, {
          done: `${title.replace(/^./, (c) => c.toUpperCase())} done`,
          fail: `${action.confirmLabel} failed`,
        });
        break;
      }
      case "create_pr":
        setPrBranch(run.branch);
        break;
      case "interactive_rebase":
        setRebaseBase({ oid: run.base, label: run.label });
        break;
      case "ui":
        run.run(name);
        break;
      case "copy":
        navigator.clipboard.writeText(run.text).then(
          () => toast.success("Copied to the clipboard"),
          () => toast.error("Could not access the clipboard"),
        );
        break;
    }
  };

  /** Quick actions run straight away; anything that changes history asks first. */
  const choose = (action: GraphAction) => {
    setMenu(null);
    if (action.immediate) execute(action, "");
    else setConfirm([action]);
  };

  const onDrop = (source: Subject, target: Subject) => {
    const [s, t] = [endpointFor(source), endpointFor(target)];
    if (!s || !t || busy) return;
    const { actions, reason } = dropActions(s, t, currentHead());
    if (actions.length > 0) setConfirm(actions);
    else if (reason) toast.info(reason);
  };

  /** Where this commit or branch lives on the host (GitHub or GitLab), or null without one. */
  const webLink = (kind: "commit" | "branch", value: string): string | null => {
    if (!hosting) return null;
    const base = hosting.web_url.replace(/\/$/, "");
    const dash = hosting.kind === "git_lab" ? "/-" : "";
    return kind === "commit" ? `${base}${dash}/commit/${value}` : `${base}${dash}/tree/${value}`;
  };

  /** Menu entries that need app state (sync, copy, export), shared by the graph and sidebar menus. */
  const appActions = (e: Endpoint): GraphAction[] => {
    const out: GraphAction[] = [];
    const plain = (id: string, title: string, run: GraphAction["run"]): GraphAction => ({
      id,
      title,
      description: "",
      confirmLabel: title,
      immediate: true,
      run,
    });
    const ui = (fn: () => void) => ({ type: "ui" as const, run: fn });
    if (e.type === "ref" && e.kind === "branch" && e.isHead) {
      if (status?.upstream) out.push(plain("pull-head", "Pull (fast-forward if possible)", { type: "git", op: { op: "pull", mode: pullMode === "fetch" ? "ff_only" : pullMode } }));
      out.push(plain("push-head", status?.upstream ? "Push" : "Publish (set upstream)", { type: "git", op: { op: "push", set_upstream: !status?.upstream } }));
    }
    if (e.type === "ref" && e.kind === "branch" && remotes.length > 0) {
      const now = refs.find((r) => r.kind === "branch" && r.name === e.name)?.upstream;
      out.push({
        id: "set-upstream",
        title: "Set upstream…",
        description: `The remote branch that ${e.name} pulls from and pushes to. It must already exist on the remote.`,
        confirmLabel: "Set upstream",
        needsName: true,
        nameLabel: "Remote branch",
        nameInitial: now ?? `${defaultRemote}/${e.name}`,
        run: { type: "action", action: (upstream) => ({ action: "set_upstream", branch: e.name, upstream }) },
      });
    }
    if (e.type === "ref" && e.kind !== "tag") {
      const name = e.kind === "remote" ? e.name.split("/").slice(1).join("/") : e.name;
      out.push(plain("copy-branch", "Copy branch name", { type: "copy", text: e.name }));
      const branchUrl = e.kind === "branch" ? webLink("branch", name) : null;
      if (branchUrl) out.push(plain("copy-link-branch", `Copy link to branch: ${e.name}`, { type: "copy", text: branchUrl }));
    }
    const commitUrl = webLink("commit", e.oid);
    if (commitUrl) out.push(plain("copy-link", `Copy link to this commit on ${hosting?.host}`, { type: "copy", text: commitUrl }));
    if (repo) out.push(plain("copy-perseus-link", "Copy a Perseus link to this commit", { type: "copy", text: perseusLink(repo.path, e.oid) }));
    out.push(plain("patch", "Create patch from commit", ui(() => void doExportPatch({ source: "commit", oid: e.oid }))));
    return out;
  };

  /** The menu of a multi-selection: what can be done with all the picked commits at once. */
  const pickedMenu = (x: number, y: number) => {
    const rows = [...picked].sort((a, b) => b - a); // oldest first: parents sit lower in the graph
    const commits = rows.flatMap((r) => store.current.rows[r] ?? []);
    const head = currentHead();
    const n = commits.length;
    const ui = (id: string, title: string, run: () => void): GraphAction => ({
      id,
      title,
      description: "",
      confirmLabel: title,
      immediate: true,
      run: { type: "ui", run },
    });
    setMenu({
      x,
      y,
      actions: [
        ...(head.oid !== null
          ? [
              ui("pick-many", `Cherry-pick ${n} commits onto ${head.branch ?? "HEAD"}…`, () =>
                setPickCommits(
                  commits.map((c) => ({ oid: c.oid, summary: c.summary, author: c.author, merge: c.parents.length > 1 })),
                ),
              ),
            ]
          : []),
        {
          id: "copy-many",
          title: `Copy ${n} commit ids`,
          description: "",
          confirmLabel: "Copy",
          immediate: true,
          run: { type: "copy", text: commits.map((c) => c.oid).join("\n") },
        },
        ui("clear-pick", "Clear the selection", () => setPicked([])),
      ],
    });
  };

  const onMenu = (subject: Subject, x: number, y: number) => {
    if (subject.kind !== "wip" && picked.length > 1 && picked.includes(subject.row) && !busy) {
      pickedMenu(x, y);
      return;
    }
    if (subject.kind === "wip") return openWipMenu(x, y);
    const e = endpointFor(subject);
    if (!e || busy) return;
    setMenu({
      x,
      y,
      actions: [
        ...menuActions(e, currentHead(), defaultRemote),
        ...appActions(e),
        ...(e.type === "ref" ? filterActions(e.name) : []),
      ].filter(
        (a) => a.id !== "create-pr" || hosting,
      ),
    });
  };

  /** Stage, unstage and stash, from the panel and from the menus. */
  const stageFiles = (paths: string[]) => void act("Staging…", "status", (id) => stagePaths(id, paths), { fail: "Could not stage", files: true });
  const unstageFiles = (paths: string[]) => void act("Unstaging…", "status", (id) => unstagePaths(id, paths), { fail: "Could not unstage", files: true });
  const bothPaths = (e: StatusEntry) => (e.orig_path ? [e.path, e.orig_path] : [e.path]);
  const stashFiles = (entries: StatusEntry[]) =>
    void doAction(
      "Stashing…",
      { action: "stash_push", message: null, include_untracked: entries.some((e) => e.untracked), paths: entries.flatMap(bothPaths) },
      { done: entries.length === 1 ? `Stashed ${entries[0].path}` : `Stashed ${entries.length} files`, fail: "Could not stash" },
    );

  /** What the working directory row offers: everything at once. */
  const openWipMenu = (x: number, y: number) => {
    if (busy || !status) return;
    const all = status.entries.filter((e) => !e.conflicted);
    const unstaged = all.filter((e) => e.untracked || e.worktree);
    const staged = all.filter((e) => e.index);
    const plain = !status.operation;
    pop.open(x, y, [
      { label: "View changes", icon: Eye, run: selectWip },
      "-",
      unstaged.length > 0 && { label: "Stage all changes", icon: Plus, run: () => stageFiles(unstaged.map((e) => e.path)) },
      staged.length > 0 && { label: "Unstage all changes", icon: Minus, run: () => unstageFiles(staged.flatMap(bothPaths)) },
      "-",
      plain && all.length > 0 && { label: "Stash all changes", icon: Archive, run: () => stash(draft.current, true) },
      plain && all.length > 0 && { label: "Stash with a message…", run: () => setStashOpen(true) },
      "-",
      unstaged.length > 0 && { label: "Save the unstaged changes as a patch…", run: () => void doExportPatch({ source: "worktree", staged: false }) },
      staged.length > 0 && { label: "Save the staged changes as a patch…", run: () => void doExportPatch({ source: "worktree", staged: true }) },
      "-",
      all.length > 0 && { label: "Discard all changes…", icon: Trash2, danger: true, run: () => askDiscardEntries(all) },
    ]);
  };

  const showFile = (target: "folder" | "editor", path: string) => {
    const info = repoRef.current;
    if (info) void openIn(info.id, target, path).catch((e) => report("Could not open it", e));
  };
  const openHistory = (path: string, view: "history" | "blame") => {
    setHistoryView(view);
    setHistoryPath(path);
  };
  const absolutePath = (path: string) => {
    const sep = repo?.path.includes("\\") ? "\\" : "/";
    return [repo?.path.replace(/[\\/]+$/, "") ?? "", ...path.split("/")].join(sep);
  };
  const copyPaths = (paths: string[]): PopEntry[] => [
    { label: paths.length > 1 ? "Copy file paths" : "Copy file path", icon: Copy, run: () => void copyText(paths.join("\n"), "Copied the path") },
    { label: paths.length > 1 ? "Copy full paths" : "Copy full path", run: () => void copyText(paths.map(absolutePath).join("\n"), "Copied the full path") },
  ];

  /** Patterns for .gitignore: git reads these characters specially, and a name may contain them. */
  const literal = (path: string) => path.replace(/[\\*?[\]!#]|\s+$/g, "\\$&");
  const ignore = (pattern: string) =>
    void doAction("Updating .gitignore…", { action: "ignore", pattern }, { done: `Ignoring ${pattern}`, fail: "Could not update .gitignore" });

  const onFileMenu = (group: ChangeGroup, entries: StatusEntry[], x: number, y: number) => {
    if (busy || entries.length === 0) return;
    const one = entries.length === 1 ? entries[0] : null;
    const files = one ? "file" : `${entries.length} files`;
    if (group === "conflicts") {
      const take = (how: "ours" | "theirs") => void (async () => {
        for (const e of entries) if (!(await doResolve(e.path, { how }))) break;
      })();
      pop.open(x, y, [
        one && { label: "Resolve…", icon: GitMerge, run: () => setResolvePath(one.path) },
        { label: "Use the current version (ours)", run: () => take("ours") },
        { label: "Use the incoming version (theirs)", run: () => take("theirs") },
        { label: "Mark as resolved", icon: Check, run: () => stageFiles(entries.map((e) => e.path)) },
        "-",
        one && { label: "Open in the editor", icon: Code2, run: () => showFile("editor", one.path) },
        one && { label: "Show in folder", icon: FolderOpen, run: () => showFile("folder", one.path) },
        "-",
        ...copyPaths(entries.map((e) => e.path)),
      ]);
      return;
    }
    const tracked = one && !one.untracked && one.index !== "A";
    const there = one && one.worktree !== "D" && one.index !== "D";
    const name = one?.path.split("/").pop() ?? "";
    const dir = one?.path.slice(0, -name.length) ?? "";
    const dot = name.lastIndexOf(".");
    pop.open(x, y, [
      group === "unstaged" && { label: `Stage ${files}`, icon: Plus, run: () => stageFiles(entries.map((e) => e.path)) },
      group === "staged" && { label: `Unstage ${files}`, icon: Minus, run: () => unstageFiles(entries.flatMap(bothPaths)) },
      !status?.operation && { label: `Stash ${files}`, icon: Archive, run: () => stashFiles(entries) },
      group === "unstaged" && { label: `Discard changes to ${files}…`, icon: Undo2, danger: true, run: () => askDiscardEntries(entries) },
      "-",
      one?.untracked && {
        label: "Ignore",
        icon: EyeOff,
        submenu: [
          { label: `Ignore ${name}`, run: () => ignore(`/${literal(one.path)}`) },
          dot > 0 && { label: `Ignore all *${name.slice(dot)} files`, run: () => ignore(`*${literal(name.slice(dot))}`) },
          dir && { label: `Ignore everything in ${dir}`, run: () => ignore(`/${literal(dir)}`) },
        ],
      },
      "-",
      tracked && { label: "File history", icon: History, run: () => openHistory(one.path, "history") },
      tracked && { label: "File blame", icon: Users, run: () => openHistory(one.path, "blame") },
      "-",
      there && { label: "Open in the editor", icon: Code2, run: () => showFile("editor", one.path) },
      there && { label: "Show in folder", icon: FolderOpen, run: () => showFile("folder", one.path) },
      "-",
      ...copyPaths(entries.map((e) => e.path)),
    ]);
  };

  const onDirMenu = (group: ChangeGroup, dir: string, entries: StatusEntry[], x: number, y: number) => {
    if (busy) return;
    pop.open(x, y, [
      group !== "staged" && { label: "Stage all in this folder", icon: Plus, run: () => stageFiles(entries.map((e) => e.path)) },
      group === "staged" && { label: "Unstage all in this folder", icon: Minus, run: () => unstageFiles(entries.flatMap(bothPaths)) },
      group !== "conflicts" && !status?.operation && { label: "Stash all in this folder", icon: Archive, run: () => stashFiles(entries) },
      group === "unstaged" && { label: "Discard all in this folder…", icon: Undo2, danger: true, run: () => askDiscardEntries(entries) },
      "-",
      entries.every((e) => e.untracked) && { label: "Ignore this folder", icon: EyeOff, run: () => ignore(`/${literal(dir)}/`) },
      { label: "Show in folder", icon: FolderOpen, run: () => showFile("folder", dir) },
      "-",
      ...copyPaths([dir]),
    ]);
  };

  /** A file of a commit: it may no longer exist in the working folder, which opening it then says. */
  const onCommitFileMenu = (oid: string, f: FileChange, x: number, y: number) => {
    const url = webLink("commit", oid)?.replace(/\/commit\/([^/]+)$/, "/blob/$1/");
    const link = url && url + f.path.split("/").map(encodeURIComponent).join("/");
    pop.open(x, y, [
      { label: "View the changes", icon: Eye, run: () => setDiff({ kind: "commit", oid, path: f.path, orig: f.orig_path }) },
      { label: "File history", icon: History, run: () => openHistory(f.path, "history") },
      f.status !== "D" && { label: "File blame", icon: Users, run: () => openHistory(f.path, "blame") },
      "-",
      { label: "Open in the editor", icon: Code2, run: () => showFile("editor", f.path) },
      { label: "Show in folder", icon: FolderOpen, run: () => showFile("folder", f.path) },
      "-",
      ...copyPaths([f.path]),
      f.status !== "D" && !peek && link && { label: `Copy link to this file on ${hosting?.host}`, run: () => void copyText(link, "Copied the link") },
    ]);
  };

  /** Discards a mix of tracked and untracked files with a single question. */
  const askDiscardEntries = (entries: StatusEntry[]) => {
    const fresh = entries.filter((e) => e.untracked).map((e) => e.path);
    const known = entries.filter((e) => !e.untracked).map((e) => e.path);
    if (fresh.length === 0 || known.length === 0) return askDiscard(fresh.length > 0 ? fresh : known, fresh.length > 0);
    setConfirm([
      {
        id: "discard",
        title: `Discard changes to ${entries.length} files`,
        description: `Restores ${known.length} to the last committed version and deletes ${fresh.length} that git does not track.`,
        warning: "The deleted files cannot be brought back.",
        confirmLabel: "Discard",
        danger: true,
        run: {
          type: "ui",
          run: () =>
            void (async () => {
              if (await doAction("discard…", { action: "discard", paths: known, untracked: false }, { fail: "Discard failed" })) {
                await doAction("discard…", { action: "discard", paths: fresh, untracked: true }, { done: "Discard done", fail: "Discard failed" });
              }
            })(),
        },
      },
    ]);
  };

  /** Throwing changes away always asks first. Tracked files can be brought back with Undo; untracked ones cannot. */
  const askDiscard = (paths: string[], untracked: boolean) => {
    const what = paths.length === 1 ? paths[0] : `${paths.length} files`;
    setConfirm([
      {
        id: "discard",
        title: `Discard changes to ${what}`,
        description: untracked
          ? `Deletes ${what} from disk. These files are not tracked by git, so nothing can bring them back.`
          : `Restores ${what} to the last committed version, dropping staged and unstaged edits.`,
        warning: untracked ? "This cannot be undone." : `${undoHint()} can bring this back until you close Perseus.`,
        confirmLabel: "Discard",
        danger: true,
        run: { type: "action", action: { action: "discard", paths, untracked } },
      },
    ]);
  };

  /** Hides or isolates refs in the graph; remembered per repository. */
  const changeFilter = (next: GraphFilter) => {
    const info = repoRef.current;
    if (!info) return;
    filterRef.current = next;
    setFilter(next);
    writePref(`filter.${info.path}`, next);
    void loadGraph(info, true);
  };
  const hideRef = (name: string) =>
    changeFilter({ hidden: [...new Set([...filter.hidden, name])], solo: filter.solo.filter((s) => s !== name) });
  /** The eye beside a row: with some refs shown alone, it adds to or takes from those. */
  const showRefsInGraph = (names: string[], visible: boolean) => {
    const set = new Set(names);
    const others = (list: string[]) => list.filter((n) => !set.has(n));
    if (filter.solo.length > 0) {
      changeFilter({ hidden: filter.hidden, solo: visible ? [...others(filter.solo), ...names] : others(filter.solo) });
    } else {
      changeFilter({ hidden: visible ? others(filter.hidden) : [...others(filter.hidden), ...names], solo: [] });
    }
  };
  const soloRef = (name: string) => changeFilter({ hidden: [], solo: [name] });
  const clearFilter = () => changeFilter({ hidden: [], solo: [] });
  const filterCount = filter.hidden.length + filter.solo.length;

  /** Menu entries for hiding or isolating the ref the user clicked. */
  const filterActions = (name: string): GraphAction[] => [
    {
      id: "hide-ref",
      title: `Hide ${name} from the graph`,
      description: "",
      confirmLabel: "Hide",
      immediate: true,
      run: { type: "ui", run: () => hideRef(name) },
    },
    {
      id: "solo-ref",
      title: `Show only ${name}`,
      description: "",
      confirmLabel: "Show only",
      immediate: true,
      run: { type: "ui", run: () => soloRef(name) },
    },
    ...(filterCount > 0
      ? [
          {
            id: "clear-filter",
            title: "Show every branch again",
            description: "",
            confirmLabel: "Show all",
            immediate: true,
            run: { type: "ui" as const, run: clearFilter },
          },
        ]
      : []),
  ];

  const doOpenIn = async (target: "folder" | "terminal" | "editor") => {
    if (!repoRef.current) return;
    try {
      await openIn(repoRef.current.id, target);
    } catch (e) {
      report("Could not open it", e);
    }
  };

  /** Runs a clone (by address, or from the account) with the progress line and the Cancel button. */
  const runClone = async (clone: (opId: number) => Promise<RepoInfo>) => {
    setCloneOpen(false);
    setBusy("Cloning…");
    setProgress("");
    const opId = newOpId();
    opIdRef.current = opId;
    setCancellable(true);
    try {
      const info = await clone(opId);
      toast.success(`Cloned ${info.name}`);
      await adopt(info);
    } catch (e) {
      report("Clone failed", e);
    } finally {
      opIdRef.current = null;
      setCancellable(false);
      setBusy(null);
      setProgress("");
    }
  };

  const doCloneUrl = (url: string, options: CloneOptions, folder: ChosenFolder) =>
    runClone((opId) => cloneRepo(url, options, folder.id, opId, setProgress));

  const doCloneHost = (host: string, repo: RemoteRepo, options: CloneOptions, folder: ChosenFolder) =>
    runClone((opId) =>
      cloneFromHost(host, repo.full_name, options, folder.id, opId, setProgress),
    );

  /** Creates a repository in the chosen folder, and on a host too when asked, with the first commit pushed. */
  const doCreate = async (request: CreateRequest) => {
    setCreateOpen(false);
    setBusy(request.publish ? "Creating and publishing…" : "Creating…");
    setProgress("");
    const opId = newOpId();
    opIdRef.current = opId;
    setCancellable(true);
    try {
      const out = await createRepository(request, opId, setProgress);
      if (out.warning) toast.error(`Created ${out.info.name}, with a problem`, out.warning);
      else toast.success(out.published ? `Published ${out.info.name}` : `Created ${out.info.name}`, out.published ?? undefined);
      await adopt(out.info);
    } catch (e) {
      report("Could not create the repository", e);
    } finally {
      opIdRef.current = null;
      setCancellable(false);
      setBusy(null);
      setProgress("");
    }
  };

  const doResolve = async (path: string, how: Resolution) => {
    const info = repoRef.current;
    if (!info) return false;
    try {
      await resolveConflict(info.id, path, how);
      toast.success(`Resolved ${path}`);
      await refresh("status");
      return true;
    } catch (e) {
      report("Could not resolve the conflict", e);
      return false;
    }
  };

  const doInteractiveRebase = async (items: TodoItem[]) => {
    const base = rebaseBase;
    setRebaseBase(null);
    if (!base) return;
    await act(
      "Rebasing…",
      "all",
      async (id) => {
        const opId = newOpId();
        opIdRef.current = opId;
        setCancellable(true);
        try {
          await interactiveRebase(id, base.oid, items, setProgress, opId);
        } finally {
          opIdRef.current = null;
          setCancellable(false);
        }
      },
      { done: "Rebase finished", fail: "Rebase stopped" },
    );
  };

  /** The pending "merge into main" from the toolbar: what is merged, and into which local branch. */
  const mainMerge = useRef<{ branch: string; into: string } | null>(null);

  /**
   * The toolbar's conflict button: merges the current branch into the main branch. Merging acts on the
   * checked-out branch, so this checks the main branch out first (creating it from the remote if needed).
   */
  const mergeIntoMain = (branch: string, targetRef: string) => {
    if (busy) return;
    const isLocal = refs.some((r) => r.kind === "branch" && r.name === targetRef);
    const into = isLocal ? targetRef : targetRef.split("/").slice(1).join("/");
    mainMerge.current = { branch, into };
    setConfirm([
      {
        id: "merge-into-main",
        title: `Merge ${branch} into ${into}`,
        description:
          `Checks out ${into}, then brings the commits of ${branch} into it. Git fast-forwards when it can and otherwise ` +
          "creates a merge commit. If there are conflicts you can resolve them or abort from the working-tree view.",
        confirmLabel: "Merge",
        run: {
          type: "ui",
          run: () =>
            void act(
              "Merging…",
              "all",
              async (id) => {
                await switchRef(id, { kind: "branch", name: into });
                const opId = newOpId();
                opIdRef.current = opId;
                setCancellable(true);
                try {
                  await runGitOp(id, { op: "merge", rev: branch }, setProgress, opId);
                } finally {
                  opIdRef.current = null;
                  setCancellable(false);
                }
              },
              { done: `Merged ${branch} into ${into}`, fail: "Could not merge" },
            ),
        },
      },
    ]);
  };

  /** What a merge, rebase or cherry-pick would conflict on, asked of git without changing anything. */
  const predictFor = async (action: GraphAction): Promise<Prediction | null> => {
    const info = repoRef.current;
    if (info && action.id === "merge-into-main" && mainMerge.current) {
      return predictMerge(info.id, mainMerge.current.into, mainMerge.current.branch);
    }
    if (!info || action.run.type !== "git") return null;
    const op = action.run.op;
    if (op.op === "merge") return predictMerge(info.id, "HEAD", op.rev);
    if (op.op === "rebase") return predictMerge(info.id, "HEAD", op.onto);
    if (op.op === "cherry_pick") return predictPick(info.id, "HEAD", op.oid);
    return null;
  };

  const pushVariant = (v: "force" | "tags") => {
    if (v === "tags") {
      void gitOp("Pushing tags…", { op: "push", tags: true }, { done: "Tags pushed", fail: "Push failed" });
    } else {
      setConfirm([
        {
          id: "force-push",
          title: "Force push with lease",
          description: `Overwrites ${status?.upstream ?? "the remote branch"} with your ${status?.branch ?? "branch"}. The lease makes git refuse if somebody else pushed commits you have not fetched.`,
          warning: "This rewrites the remote's history. Teammates who already pulled it will have to repair their copies.",
          confirmLabel: "Force push",
          danger: true,
          run: { type: "git", op: { op: "push", force_with_lease: true } },
        },
      ]);
    }
  };

  const onPrMenu = (pr: PullRequest, x: number, y: number) => {
    const info = repoRef.current;
    if (!info || busy) return;
    const label = `#${pr.number} ${pr.title}`;
    const merge = (method: MergeMethod, title: string, description: string): GraphAction => ({
      id: `merge-pr-${method}`,
      title,
      description: `${description} This changes the repository on ${hosting?.host}.`,
      confirmLabel: title,
      run: {
        type: "ui",
        run: () =>
          void act("Merging…", "all", (id) => mergePullRequest(id, pr.number, method), {
            done: `Merged #${pr.number}`,
            fail: "Could not merge",
          }).then((ok) => ok && void loadHosting(info)),
      },
    });
    setMenu({
      x,
      y,
      actions: [
        {
          id: "checkout-pr",
          title: `Check out ${label}`,
          description: "",
          confirmLabel: "Check out",
          immediate: true,
          run: {
            type: "ui",
            run: () =>
              void act(
                "Fetching the pull request…",
                "all",
                async (id) => {
                  const branch = await checkoutPullRequest(id, pr.number);
                  toast.info(`Checked out ${branch}`);
                },
                { fail: "Could not check out the pull request" },
              ),
          },
        },
        {
          id: "open-pr",
          title: "Open in the browser",
          description: "",
          confirmLabel: "Open",
          immediate: true,
          run: { type: "ui", run: () => void openInBrowser(info.id, pr.url).catch((e) => report("Could not open the page", e)) },
        },
        ...(pr.state === "open"
          ? [
              {
                id: "merge-pr",
                title: "Merge…",
                description: `Choose how to merge ${label}.`,
                confirmLabel: "Merge",
                run: {
                  type: "ui" as const,
                  run: () =>
                    setConfirm([
                      merge("merge", "Merge commit", "Adds a merge commit."),
                      merge("squash", "Squash and merge", "Combines the commits into one."),
                      merge("rebase", "Rebase and merge", "Replays the commits onto the target branch."),
                    ]),
                },
              },
            ]
          : []),
      ],
    });
  };

  const doCreatePr = async (head: string, title: string, body: string, base: string, draft: boolean) => {
    const info = repoRef.current;
    setPrBranch(null);
    if (!info) return;
    setBusy("Creating pull request…");
    try {
      const pr = await createPullRequest(info.id, { title, body, head, base, draft });
      toast.success(`Created #${pr.number}`, pr.url);
      void loadHosting(info);
    } catch (e) {
      report("Could not create the pull request", e);
    } finally {
      setBusy(null);
    }
  };

  const doExportPatch = async (source: PatchSource) => {
    const info = repoRef.current;
    if (!info) return;
    try {
      const saved = await exportPatch(info.id, source);
      if (saved) toast.success(`Saved ${saved.name}`, `${saved.bytes.toLocaleString()} bytes`);
    } catch (e) {
      report("Could not export the patch", e);
    }
  };

  const doApplyPatch = async (toIndex: boolean) => {
    const info = repoRef.current;
    if (!info) return;
    setBusy("Applying patch…");
    try {
      const name = await applyPatchFile(info.id, toIndex);
      if (name) toast.success(`Applied ${name}`);
    } catch (e) {
      report("The patch could not be applied", e);
    } finally {
      setBusy(null);
    }
    await refresh("all");
  };

  /** The message of the commit HEAD points at, for amending. Reads refs fresh: the cached list may lag a moment behind a commit made elsewhere. */
  const loadLastMessage = async () => {
    const info = repoRef.current;
    if (!info) return null;
    const now = await listRefs(info.id);
    const oid = now.find((r) => r.kind === "branch" && r.is_head)?.target ?? currentHead().oid;
    if (!oid) return null;
    return (await commitDetail(info.id, oid)).message.trim();
  };

  const loadTemplate = async () => (repoRef.current ? await commitTemplate(repoRef.current.id) : null);

  /** Stage, unstage or discard parts of a file's diff. Discarding asks first. */
  const applyPatch = (path: string, mode: PatchMode, hunks: HunkPick[], what: string) => {
    const action: GitAction = { action: "patch", path, mode, hunks };
    if (mode === "discard") {
      setConfirm([
        {
          id: "discard-parts",
          title: `Discard ${what} in ${path}`,
          description: `Removes ${what} from the file on disk, restoring the staged (or committed) version of those lines.`,
          warning: `${undoHint()} can bring this back until you close Perseus.`,
          confirmLabel: "Discard",
          danger: true,
          run: { type: "action", action },
        },
      ]);
      return;
    }
    const verb = mode === "stage" ? "Staged" : "Unstaged";
    void doAction(mode === "stage" ? "Staging…" : "Unstaging…", action, {
      done: `${verb} ${what}`,
      fail: mode === "stage" ? "Could not stage" : "Could not unstage",
    });
  };

  /** Opens a submodule or linked worktree of the current repository in its own tab. */
  const openNested = async (path: string) => {
    const info = repoRef.current;
    if (!info) return;
    try {
      await adopt(await openNestedRepo(info.id, path));
    } catch (e) {
      report("Could not open it", e);
    }
  };

  const newWorktreeFor = async (branch: string, create = false) => {
    const info = repoRef.current;
    if (!info) return;
    try {
      const where = await addWorktree(info.id, branch, create);
      if (where) {
        toast.success(`Created a worktree for ${branch}`);
        void loadRefs(info);
      }
    } catch (e) {
      report("Could not create the worktree", e);
    }
  };

  const askNewWorktree = () =>
    setConfirm([
      {
        id: "new-worktree",
        title: "New worktree",
        description: "Checks a branch out in a folder of its own, beside this one. A branch that does not exist yet is created from the current commit.",
        confirmLabel: "Choose folder",
        needsName: true,
        nameLabel: "Branch",
        run: {
          type: "ui",
          run: (branch) => void newWorktreeFor(branch, !refs.some((r) => r.kind === "branch" && r.name === branch)),
        },
      },
    ]);

  const askRemoveWorktree = (w: Worktree) =>
    setConfirm([
      {
        id: "remove-worktree",
        title: `Remove the worktree for ${w.branch ?? w.path}`,
        description: `Deletes the folder ${w.path}. Commits stay in the repository.`,
        warning: "Uncommitted changes in that folder are lost.",
        confirmLabel: "Remove",
        danger: true,
        run: {
          type: "ui",
          run: () =>
            void act("Removing worktree…", "all", (id) => removeWorktree(id, w.path), {
              done: "Worktree removed",
              fail: "Could not remove the worktree",
            }),
        },
      },
    ]);

  const onWorktreeMenu = (w: Worktree, x: number, y: number) => {
    if (busy) return;
    pop.open(x, y, [
      !w.is_main && { label: "Open this worktree", icon: FolderOpen, run: () => void openNested(w.path) },
      { label: "Go to its commit", icon: GitCommitHorizontal, run: () => jumpTo(w.head) },
      "-",
      w.branch && { label: "Copy branch name", icon: Copy, run: () => void copyText(w.branch ?? "", "Copied the branch name") },
      { label: "Copy folder path", run: () => void copyText(w.path, "Copied the path") },
      "-",
      !w.is_main && { label: "Remove worktree…", icon: Trash2, danger: true, disabled: w.locked, hint: w.locked ? "locked" : undefined, run: () => askRemoveWorktree(w) },
    ]);
  };

  const updateModules = (path: string | null) =>
    void act("Updating submodules…", "all", (id) => updateSubmodules(id, path), {
      done: path ? `Updated ${path}` : "Submodules updated",
      fail: "Could not update the submodules",
    });

  const onSubmoduleMenu = (m: Submodule, x: number, y: number) => {
    if (busy) return;
    const here = m.state !== "uninitialized";
    pop.open(x, y, [
      here && { label: "Open this submodule", icon: FolderOpen, run: () => void openNested(m.path) },
      { label: here ? "Update this submodule" : "Download this submodule", icon: RefreshCw, run: () => updateModules(m.path) },
      { label: "Update all submodules", run: () => updateModules(null) },
      "-",
      here && { label: "Show in folder", run: () => showFile("folder", m.path) },
      { label: "Copy path", icon: Copy, run: () => void copyText(m.path, "Copied the path") },
    ]);
  };

  const onFlowMenu = (kind: FlowKind, name: string, x: number, y: number) => {
    if (!busy) pop.open(x, y, [{ label: `Finish ${kind} ${name}`, icon: GitMerge, run: () => setFlowDialog({ type: "finish", kind, name }) }]);
  };

  const onIssueMenu = (issue: Issue, x: number, y: number) =>
    pop.open(x, y, [
      { label: "Open in the browser", icon: ExternalLink, run: () => openIssue(issue) },
      { label: "Copy link", icon: Copy, run: () => void copyText(issue.url, "Copied the link") },
      { label: "Copy issue number", run: () => void copyText(`#${issue.number}`, "Copied the number") },
    ]);
  const openIssue = (issue: Issue) => {
    const info = repoRef.current;
    if (info) void openInBrowser(info.id, issue.url).catch((e) => report("Could not open the page", e));
  };

  const onRemoteMenu = (name: string, x: number, y: number) => {
    if (busy) return;
    const remote = remotes.find((r) => r.name === name);
    const names = refs.filter((r) => r.kind === "remote" && r.name.startsWith(`${name}/`)).map((r) => r.name);
    const shown = names.some((n) => (filter.solo.length > 0 ? filter.solo.includes(n) : !filter.hidden.includes(n)));
    const web = name === defaultRemote ? hosting?.web_url : null;
    pop.open(x, y, [
      { label: remotes.length > 1 ? "Fetch all remotes" : `Fetch ${name}`, icon: ArrowDownToLine, run: () => void gitOp("Fetching…", fetchOp(), { done: "Fetch complete", fail: "Fetch failed" }) },
      "-",
      remote && { label: `Edit ${name}…`, icon: Pencil, run: () => setRemotesOpen(name) },
      remote && {
        label: `Remove ${name}…`,
        icon: Trash2,
        danger: true,
        run: () =>
          setConfirm([
            {
              id: "remove-remote",
              title: `Remove the remote ${name}`,
              description: `Forgets ${remote.fetch_url} and its branches here. Nothing changes on the remote itself.`,
              confirmLabel: "Remove",
              danger: true,
              run: { type: "action", action: { action: "remote_remove", name } },
            },
          ]),
      },
      "-",
      web && repo && { label: `View ${name} on ${hosting?.host}`, icon: ExternalLink, run: () => void openInBrowser(repo.id, web).catch((e) => report("Could not open the page", e)) },
      "-",
      names.length > 0 && { label: shown ? `Hide ${name} in the graph` : `Show ${name} in the graph`, icon: shown ? EyeOff : Eye, run: () => showRefsInGraph(names, !shown) },
      names.length > 0 && { label: `Show only ${name}`, run: () => changeFilter({ hidden: [], solo: names }) },
      filterCount > 0 && { label: "Show every branch again", run: clearFilter },
      "-",
      // An address can carry a password: that part never reaches the clipboard.
      remote && { label: `Copy link to ${name}`, icon: Copy, run: () => void copyText(remote.fetch_url.replace(/^(\w+:\/\/)[^/@]*@/, "$1"), "Copied the address") },
    ]);
  };

  const onStashMenu = (entry: StashEntry, x: number, y: number) => {
    if (busy) return;
    const label = entry.message.replace(/^(WIP on|On) [^:]+: /, "") || `stash ${entry.index}`;
    setMenu({
      x,
      y,
      actions: [
        {
          id: "stash-apply",
          title: `Apply “${label}”`,
          description: "",
          confirmLabel: "Apply",
          immediate: true,
          run: { type: "action", action: { action: "stash_apply", index: entry.index } },
        },
        {
          id: "stash-pop",
          title: `Pop “${label}” (apply and remove)`,
          description: "",
          confirmLabel: "Pop",
          immediate: true,
          run: { type: "action", action: { action: "stash_pop", index: entry.index } },
        },
        {
          id: "stash-drop",
          title: `Drop “${label}”`,
          description: "Removes this stash from the list.",
          warning: `${undoHint()} brings it back until you close Perseus; after that git fsck can sometimes recover it.`,
          confirmLabel: "Drop",
          danger: true,
          run: { type: "action", action: { action: "stash_drop", index: entry.index } },
        },
      ],
    });
  };

  const onRefMenu = (ref: RefInfo, x: number, y: number) => {
    if (busy) return;
    const parents = store.current.rows[store.current.index.get(ref.target) ?? -1]?.parents.length;
    const e: Endpoint = { type: "ref", name: ref.name, kind: ref.kind, oid: ref.target, isHead: ref.is_head, parents };
    setMenu({
      x,
      y,
      actions: [
        ...menuActions(e, currentHead(), defaultRemote),
        ...appActions(e),
        ...(ref.kind === "branch" && !ref.is_head
          ? [
              {
                id: "new-worktree",
                title: `Check out ${ref.name} in a new worktree…`,
                description: "",
                confirmLabel: "Choose folder",
                immediate: true,
                run: { type: "ui" as const, run: () => void newWorktreeFor(ref.name) },
              },
            ]
          : []),
        ...filterActions(ref.name),
      ].filter((a) => a.id !== "create-pr" || hosting),
    });
  };

  const copyText = (text: string, done: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast.success(done),
      () => toast.error("Could not access the clipboard"),
    );

  const doFork = async (
    fork: { name: string | null; namespace: string | null },
    remote: { name: string | null; make_origin: boolean },
  ) => {
    const info = repoRef.current;
    if (!info) return;
    setBusy("Forking…");
    try {
      const out = await forkRepository(info.id, fork, remote);
      toast.success(
        `Forked to ${out.fork.full_name}`,
        out.made_origin
          ? "The fork is now origin and the original is upstream. The host may need a moment before it can be fetched."
          : `Added as the remote ${out.remote}. The host may need a moment before it can be fetched.`,
      );
    } catch (e) {
      report("Could not fork", e);
    } finally {
      setBusy(null);
    }
    await refresh("all");
  };

  // ---- Opening and closing repositories ----

  /** A profile is bringing its tabs back: that must not leave the settings page it was chosen from. */
  const switching = useRef(false);

  /** Back to the repository. A New Tab page that was in front became this repository's tab. */
  const showRepo = () => {
    if (!switching.current) setSettingsOpen(false);
    if (front === "new") setNewTab(false);
    setFront("repo");
  };

  const openNewTab = () => {
    setSettingsOpen(false);
    setNewTab(true);
    setFront("new");
  };

  const closeNewTab = () => {
    setNewTab(false);
    if (front === "new") setFront("repo");
  };

  const selectTab = (tab: RepoTab) => {
    if (tab.path === repoRef.current?.path) {
      // The New Tab page stays as a tab when it is only looked away from.
      setSettingsOpen(false);
      setFront("repo");
    } else void openRecent(tab.path);
  };

  const closeAllTabs = async () => {
    setTabs([]);
    writePref("session.last", null);
    await closeCurrent();
  };

  const adopt = async (picked: RepoInfo) => {
    const previous = repoRef.current;
    if (previous && previous.id !== picked.id) await closeRepo(previous.id);
    repoRef.current = picked;
    const saved = readPref<GraphFilter>(`filter.${picked.path}`, { hidden: [], solo: [] });
    filterRef.current = saved;
    setFilter(saved);
    setTabs((t) => (t.some((x) => x.path === picked.path) ? t : [...t, { path: picked.path, name: picked.name }]));
    writePref("session.last", picked.path);
    adoptedAt.current = Date.now();
    wasInOperation.current = false;
    setRepo(picked);
    showRepo();
    setFinding(false);
    setNaming(false);
    startWatching(picked);
    setRefs([]);
    setStashes([]);
    setRemotes([]);
    setStatus(null);
    setDiff(null);
    setSelected(null);
    setHosting(null);
    setPulls([]);
    setIssues([]);
    setCi({});
    setHostingError(null);
    void loadGraph(picked);
    void loadRefs(picked);
    void loadStatus(picked);
    void loadHosting(picked);
    void reloadRecents();
  };

  const open = async () => {
    try {
      const picked = await pickAndOpenRepo();
      if (picked) await adopt(picked);
    } catch (e) {
      report("Could not open the repository", e);
    }
  };

  const openRecent = async (path: string) => {
    try {
      await adopt(await openRecentRepo(path));
    } catch (e) {
      report("Could not open the repository", e);
      void reloadRecents();
    }
  };

  const removeRecent = async (path: string) => {
    try {
      await removeRecentRepo(path);
    } finally {
      void reloadRecents();
    }
  };

  const toggleFavorite = async (path: string, favorite: boolean) => {
    try {
      await setRepoFavorite(path, favorite);
    } catch (e) {
      report("Could not change the favorite", e);
    }
    void reloadRecents();
  };

  const saveAlias = async (path: string, alias: string | null) => {
    setRenaming(null);
    try {
      await setRepoAlias(path, alias);
    } catch (e) {
      report("Could not rename it", e);
    }
    void reloadRecents();
  };

  const closeOtherTabs = async (keep: RepoTab) => {
    setTabs([keep]);
    if (repoRef.current?.path !== keep.path) await openRecent(keep.path);
  };

  /** A `perseus-app://` link: open the folder (already approved by the backend), then show the commit. */
  const openLink = async (link: DeepLink) => {
    linkOpened.current = true;
    if (repoRef.current?.path === link.path) {
      // Already open: just show the commit.
      if (link.commit) gotoCommit(link.commit);
      return;
    }
    pendingCommit.current = link.commit ? { path: link.path, commit: link.commit } : null;
    await openRecent(link.path);
  };
  const openLinkRef = useRef(openLink);
  openLinkRef.current = openLink;

  const closeTab = async (tab: RepoTab, stay = false) => {
    const remaining = tabs.filter((t) => t.path !== tab.path);
    setTabs(remaining);
    if (repoRef.current?.path === tab.path) {
      const next = remaining[remaining.length - 1];
      if (next) {
        await openRecent(next.path);
        if (stay) setFront("repos");
      } else {
        writePref("session.last", null);
        await closeCurrent();
      }
    }
  };

  const closeCurrent = async () => {
    const info = repoRef.current;
    if (!info) return;
    if (streamId.current !== null) await cancelStream(streamId.current);
    repoRef.current = null;
    if (watchId.current !== null) void unwatchRepo(watchId.current);
    watchId.current = null;
    setRepo(null);
    setRefs([]);
    setStashes([]);
    setRemotes([]);
    setStatus(null);
    setDiff(null);
    setSelected(null);
    setPeek(null);
    setDetail(null);
    setFiles([]);
    setLoaded("");
    store.current.clear();
    setCount(0);
    try {
      await closeRepo(info.id);
    } catch (e) {
      report("Could not close the repository", e);
    }
    void reloadRecents();
  };

  // ---- Selection ----

  const loadDetail = useCallback(
    (oid: string) => {
      if (!repo) return;
      const seq = ++detailSeq.current;
      setDetailLoading(true);
      Promise.all([commitDetail(repo.id, oid), commitFiles(repo.id, oid)]).then(
        ([d, f]) => {
          if (seq !== detailSeq.current) return; // a newer selection superseded this one
          setDetail(d);
          setFiles(f);
          setDetailError(null);
          setDetailLoading(false);
        },
        (e) => {
          if (seq !== detailSeq.current) return;
          setDetail(null);
          setFiles([]);
          setDetailError(String(e));
          setDetailLoading(false);
        },
      );
    },
    [repo],
  );

  const select = useCallback(
    (row: number, keepPicked = false) => {
      if (!keepPicked) setPicked([]);
      setPeek(null);
      setSelected(row);
      const commit = store.current.rows[row];
      if (commit) loadDetail(commit.oid);
    },
    [loadDetail],
  );

  const openStash = (entry: StashEntry) => {
    setPicked([]);
    setSelected(null);
    setPeek(entry.oid);
    loadDetail(entry.oid);
  };
  // A stash that was popped or dropped has nothing left to show.
  useEffect(() => {
    if (peek && !stashes.some((x) => x.oid === peek)) setPeek(null);
  }, [peek, stashes]);

  /** Ctrl+click toggles a commit in the multi-selection; Shift+click takes the range from the selected one. */
  const pickRow = useCallback(
    (row: number, range: boolean) => {
      const sel = selectedRef.current;
      const anchor = typeof sel === "number" ? sel : null;
      let next: number[];
      if (range && anchor !== null) {
        const [a, b] = anchor < row ? [anchor, row] : [row, anchor];
        next = Array.from({ length: b - a + 1 }, (_, i) => a + i);
      } else {
        const base = picked.length > 0 ? picked : anchor !== null ? [anchor] : [];
        next = base.includes(row) ? base.filter((r) => r !== row) : [...base, row];
      }
      if (next.length < 2) {
        select(next[0] ?? row);
        return;
      }
      setPicked(next);
      select(row, true);
    },
    [picked, select],
  );

  // ---- Gitflow ----

  const openFlowSetup = async (then: FlowKind | null = null) => {
    const info = repoRef.current;
    if (!info) return;
    try {
      setFlowDialog({ type: "init", initial: (await flowStatus(info.id)).config, then });
    } catch (e) {
      report("Could not read the Gitflow settings", e);
    }
  };

  const openFlowStart = async (kind: FlowKind) => {
    const info = repoRef.current;
    if (!info) return;
    try {
      const s = await flowStatus(info.id);
      setFlowDialog(s.initialized ? { type: "start", kind } : { type: "init", initial: s.config, then: kind });
    } catch (e) {
      report("Could not read the Gitflow settings", e);
    }
  };

  /** Finishes the feature, release or hotfix that is checked out. */
  const openFlowFinishCurrent = async () => {
    const info = repoRef.current;
    if (!info) return;
    try {
      const s = await flowStatus(info.id);
      if (!s.initialized) toast.info("Gitflow is not set up in this repository yet");
      else if (!s.current) toast.info("The checked-out branch is not a feature, release or hotfix");
      else setFlowDialog({ type: "finish", kind: s.current.kind, name: s.current.name });
    } catch (e) {
      report("Could not read the Gitflow settings", e);
    }
  };

  const selectWip = useCallback(() => {
    setPeek(null);
    setSelected("wip");
    setPicked([]);
  }, []);

  const jumpTo = useCallback(
    (oid: string) => {
      const row = store.current.index.get(oid);
      if (row === undefined) {
        toast.info("That commit has not loaded yet");
        return;
      }
      select(row);
      setReveal((r) => ({ row, nonce: (r?.nonce ?? 0) + 1 }));
    },
    [select, toast],
  );

  const gotoCommit = useCallback(
    (prefix: string) => {
      const p = prefix.toLowerCase();
      const row = store.current.rows.findIndex((r) => r.oid.startsWith(p));
      if (row < 0) toast.info("No loaded commit starts with that id");
      else jumpTo(store.current.rows[row].oid);
    },
    [jumpTo, toast],
  );
  gotoCommitRef.current = gotoCommit;

  const checkout = (r: RefInfo) =>
    act(
      "Switching…",
      "all",
      (id) =>
        switchRef(id, {
          kind: "branch",
          // `origin/topic` → `topic`: git creates a tracking branch if it is the only match.
          name: r.kind === "remote" ? r.name.split("/").slice(1).join("/") : r.name,
        }),
      { done: `Checked out ${r.name}`, fail: "Could not check out" },
    );

  // Files change outside the app too; re-read status whenever the window regains focus.
  useEffect(() => {
    const onFocus = () => {
      if (repoRef.current) void loadStatus(repoRef.current);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadStatus]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const reloadProfiles = useCallback(async () => {
    try {
      setProfiles(await listProfiles());
    } catch (e) {
      report("Could not load profiles", e);
    }
  }, [report]);

  useEffect(() => {
    void reloadProfiles();
    void reloadRecents();
  }, [reloadProfiles, reloadRecents]);

  // Warn about big files in the next commit; the check runs only when the staged set changes.
  const stagedKey = status?.entries.filter((e) => e.index).map((e) => e.path).join("\0") ?? "";
  useEffect(() => {
    const info = repoRef.current;
    const limit = readPref<number>(KEYS.largeFile, LARGE_FILE_DEFAULT);
    if (!info || !stagedKey || limit <= 0) {
      setLargeFiles([]);
      return;
    }
    let live = true;
    largeStagedFiles(info.id, limit).then(
      (l) => live && setLargeFiles(l),
      () => live && setLargeFiles([]),
    );
    return () => {
      live = false;
    };
  }, [stagedKey, settingsOpen]);

  // Git and ssh ask their questions (passwords, passphrases, host trust) through the window.
  useEffect(() => {
    watchAskpass((q) => setQuestions((l) => [...l, q]));
  }, []);

  // Links from outside (`perseus-app://open?path=…&commit=…`). The backend has already checked the folder.
  useEffect(() => {
    watchLinks((link) => void openLinkRef.current(link)).catch(() => undefined);
  }, []);


  const answerQuestion = (answer: string | null) => {
    const q = questions[0];
    if (!q) return;
    setQuestions((l) => l.slice(1));
    void answerAskpass(q.id, answer);
  };

  // Whether the selected commit is signed.
  useEffect(() => {
    setSignature(null);
    const info = repoRef.current;
    if (!info || !detail) return;
    let live = true;
    commitSignature(info.id, detail.oid).then(
      (s) => live && setSignature(s),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [detail]);

  // The profile follows the repository: an explicit pin, or a rule that matches a remote.
  useEffect(() => {
    if (!repo || !profiles || autoProfileFor.current === repo.id) return;
    const pinned = readPref<string | null>(`repoProfile.${repo.path}`, null);
    if (!pinned && remotes.length === 0) return; // remotes are still loading
    autoProfileFor.current = repo.id;
    const id = profileFor(pinned, readPref<ProfileRule[]>(RULES_KEY, []), remotes.map((r) => r.fetch_url));
    if (id && id !== profiles.active && profiles.profiles.some((p) => p.id === id)) void switchProfile(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, remotes, profiles]);

  // Reopen where the user left off. Only a path already in the recents list can be opened.
  useEffect(() => {
    if (restored.current || recents.length === 0) return;
    restored.current = true;
    // Tabs only make sense for repositories that still exist.
    setTabs((t) => t.filter((x) => recents.some((r) => r.path === x.path && r.exists)));
    const last = readPref<string | null>("session.last", null);
    if (!linkOpened.current && last && recents.some((r) => r.path === last && r.exists)) void openRecent(last);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recents]);

  const activeProfile = profiles?.profiles.find((p) => p.id === profiles.active) ?? null;

  // The look and behaviour follow whichever profile is active, however it came to be.
  const activeId = profiles ? profiles.active : undefined;
  useEffect(() => {
    if (activeId !== undefined) adoptProfilePrefs(activeId);
  }, [activeId]);

  const removeProfile = (p: Profile) =>
    setConfirm([
      {
        id: "delete-profile",
        title: t("profile.deleteTitle", { name: p.name }),
        description: t("profile.deleteText"),
        confirmLabel: t("profile.delete"),
        danger: true,
        run: {
          type: "ui",
          run: () =>
            void deleteProfile(p.id).then(
              () => {
                forgetProfile(p.id);
                void reloadProfiles();
              },
              (e) => report("Could not delete the profile", e),
            ),
        },
      },
    ]);
  const signInToGitHub =
    profiles && !activeProfile?.credentials.some((c) => c.host === "github.com") ? () => setSignInTo("github") : null;
  const identity = activeProfile ? { name: activeProfile.user_name, email: activeProfile.user_email } : null;

  /**
   * Chooses the profile that commits and talks to remotes. When the user picks it (`swapTabs`), the open
   * tabs are kept for the profile being left and the new profile's own tabs come back. A profile that
   * a repository's rule or pin selects on opening does not move the tabs.
   */
  const switchProfile = async (id: string | null, swapTabs = false, known = profiles?.profiles) => {
    const from = profiles?.active ?? null;
    try {
      await setActiveProfile(id);
      await reloadProfiles();
    } catch (e) {
      report("Could not switch profile", e);
      return;
    }
    let restoredTabs = 0;
    if (swapTabs && id !== from) {
      const current = { tabs, last: repoRef.current?.path ?? null };
      const { sets, next } = swapTabSets(readPref<TabSets>(TABSETS_KEY, {}), from, id, current);
      writePref(TABSETS_KEY, sets);
      const open = repoRef.current;
      if (next) {
        const { tabs: usable, show } = restoreTabs(next, (path) => recents.some((r) => r.path === path && r.exists));
        restoredTabs = usable.length;
        setTabs(usable);
        if (show && show !== open?.path) {
          switching.current = true;
          await openRecent(show).finally(() => (switching.current = false));
        }
        else if (!show && open) setTabs([{ path: open.path, name: open.name }]);
      }
      // First time with this profile: it starts with the tabs that are open.
    }
    const name = known?.find((p) => p.id === id)?.name;
    toast.success(
      name ? t("profile.switched", { name }) : t("profile.usingGit"),
      restoredTabs > 0 ? `${restoredTabs} ${restoredTabs === 1 ? "tab" : "tabs"} restored` : undefined,
    );
  };

  // ---- Derived data for the graph ----

  const wip = useMemo<WipSummary | null>(() => {
    // A merge stopped on conflicts keeps the row even with nothing listed: Continue and Abort live there.
    if (!status || (status.entries.length === 0 && !status.operation)) return null;
    let additions = 0;
    let deletions = 0;
    let added = 0;
    let modified = 0;
    let deleted = 0;
    for (const e of status.entries) {
      const code = e.untracked ? "A" : (e.index ?? e.worktree ?? "M");
      if (code === "A") added++;
      else if (code === "D") deleted++;
      else modified++;
      for (const s of [e.index_stats, e.worktree_stats]) {
        additions += s?.additions ?? 0;
        deletions += s?.deletions ?? 0;
      }
    }
    return { files: status.entries.length, additions, deletions, added, modified, deleted };
  }, [status]);

  // The working-tree row only exists while there are changes; drop a stale selection of it.
  useEffect(() => {
    if (!wip) setSelected((s) => (s === "wip" ? null : s));
  }, [wip]);

  const refKinds = useMemo(() => new Map(refs.map((r) => [r.name, r.kind] as const)), [refs]);

  const headRow = useMemo(() => {
    const branch = status?.branch;
    const oid = branch ? refs.find((r) => r.kind === "branch" && r.name === branch)?.target : undefined;
    if (oid) return store.current.index.get(oid) ?? null;
    if (branch === null || branch === undefined) {
      const i = store.current.rows.findIndex((r) => r.refs.includes("HEAD"));
      return i >= 0 ? i : null;
    }
    return null;
    // `count` re-runs this while history streams in, so HEAD is found as soon as its row arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.branch, refs, count]);

  // A freshly opened repository selects the working-tree row (when there are changes) or HEAD, so the
  // right-hand panel shows something instead of "No commit selected".
  const autoSelected = useRef<number | null>(null);
  useEffect(() => {
    if (!repo || autoSelected.current === repo.id || selected !== null || !status || count === 0) return;
    if (wip) {
      autoSelected.current = repo.id;
      selectWip();
    } else if (headRow !== null) {
      autoSelected.current = repo.id;
      select(headRow);
    } else if (!loading) {
      autoSelected.current = repo.id;
      select(0);
    }
  }, [repo, selected, status, count, wip, headRow, loading, select, selectWip]);

  // ---- Keyboard ----

  const diffOpen = !!diff && diffPlace === "inplace";
  const closeDiff = () => {
    setDiff(null);
    // The graph was hidden, not unmounted: give it the keyboard back once it is visible again.
    window.setTimeout(() => document.querySelector<HTMLElement>(".graph-scroller")?.focus({ preventScroll: true }), 0);
  };

  const overlayOpen = paletteOpen || shortcutsOpen || settingsOpen || !!profileForm || !!signInTo || newBranchOpen || !!confirm || !!menu || !!pop.node;
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (e) => {
    // The shortcut recorder in Settings is listening for the keys it is about to bind.
    if (document.querySelector("[data-recording-shortcut]")) return;
    const target = e.target as HTMLElement | null;
    const typing = !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    const inRepo = !!repo && front === "repo" && !settingsOpen;
    const nth = tabFromEvent(e, repo ? tabs.length : 0);
    if (nth !== null) {
      e.preventDefault();
      if (!busy) selectTab(tabs[nth]);
      return;
    }
    const action = actionFor(e, keys, typing);
    if (action === "commit") return; // the message box handles this one itself
    if (action === "undo" || action === "redo") {
      // Inside a text box Ctrl+Z undoes the typing, not the last Git action.
      if (!inRepo || typing) return;
    } else if (action === "search" || action === "sidebar") {
      if (!inRepo) return;
    } else if (action === "help") {
      if (overlayOpen) return;
    }
    switch (action) {
      case "palette":
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      case "open":
        e.preventDefault();
        if (!busy) void open();
        return;
      case "newTab":
        e.preventDefault();
        openNewTab();
        return;
      case "closeTab": {
        e.preventDefault();
        if (busy) return;
        if (settingsOpen) setSettingsOpen(false);
        else if (front === "new") closeNewTab();
        else if (front === "repos") setFront("repo");
        else {
          const tab = tabs.find((x) => x.path === repo?.path);
          if (tab) void closeTab(tab);
        }
        return;
      }
      case "tabList":
        e.preventDefault();
        setTabListOpen((o) => !o);
        return;
      case "search":
        e.preventDefault();
        // Pressed again it goes back to the box, unless that is where the user already is.
        if (finding && !typing) document.querySelector<HTMLInputElement>(".graph-search input")?.focus();
        else setFinding((f) => !f);
        return;
      case "undo":
      case "redo":
        e.preventDefault();
        void stepHistory(action);
        return;
      case "settings":
        e.preventDefault();
        if (settingsOpen) setSettingsOpen(false);
        else openSettings();
        return;
      case "sidebar":
        e.preventDefault();
        setSidebarOpen((o) => !o);
        return;
      case "refresh":
        e.preventDefault();
        void refresh("all");
        void reloadRecents();
        return;
      case "help":
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      case "zoomIn":
      case "zoomOut":
      case "zoomReset":
        e.preventDefault();
        setZoomPref(action === "zoomReset" ? ZOOM_DEFAULT : stepZoom(zoom, action === "zoomIn" ? 1 : -1));
        return;
    }
    if (e.key === "Escape" && diff && !overlayOpen && !historyPath) closeDiff();
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const runPull = (how: PullDefault) =>
    how === "fetch"
      ? void gitOp("Fetching…", fetchOp(), { done: "Fetch complete", fail: "Fetch failed" })
      : void gitOp("Pulling…", { op: "pull", mode: how }, { done: "Pulled", fail: "Pull failed" });

  const stash = (message: string | null, includeUntracked: boolean) =>
    void doAction(
      "Stashing…",
      { action: "stash_push", message: message || null, include_untracked: includeUntracked },
      { done: "Changes stashed", fail: "Could not stash" },
    );

  const createBranch = (name: string) =>
    void act("Creating branch…", "all", (id) => newBranch(id, name, null, true), {
      done: `Created ${name}`,
      fail: "Could not create the branch",
    });

  /** Names a new branch where it will appear. Without that commit on the graph, a dialog asks instead. */
  const startNaming = () => {
    if (headRow === null || diffOpen) {
      setNewBranchOpen(true);
      return;
    }
    setReveal((x) => ({ row: headRow, nonce: (x?.nonce ?? 0) + 1 }));
    setNaming(true);
  };

  // ---- Command palette ----

  const paletteItems = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    const add = (i: PaletteItem) => out.push(i);
    const publish = !!status?.branch && !status.upstream;

    add({ id: "open", title: "Open repository…", group: "Actions", icon: FolderOpen, shortcut: keys.open[0], run: () => void open() });
    add({ id: "clone", title: "Clone a repository…", group: "Actions", icon: Download, run: () => setCloneOpen(true) });
    add({ id: "init", title: "Create a new repository…", group: "Actions", icon: FolderPlus, run: () => setCreateOpen(true) });
    add({ id: "check-updates", title: t("update.check"), group: "Actions", icon: RefreshCw, run: () => void checkForUpdatesNow(t, toast) });
    if (repo) {
      add({ id: "fetch", title: "Fetch", group: "Actions", icon: RefreshCw, run: () => void gitOp("Fetching…", fetchOp(), { done: "Fetch complete", fail: "Fetch failed" }) });
      if (status?.upstream)
        add({ id: "pull", title: "Pull", group: "Actions", icon: ArrowDownToLine, run: () => void gitOp("Pulling…", { op: "pull", mode: pullMode === "fetch" ? "ff_only" : pullMode }, { done: "Pulled", fail: "Pull failed" }) });
      if (status?.branch)
        add({
          id: "push",
          title: publish ? "Publish branch" : "Push",
          group: "Actions",
          icon: ArrowUpFromLine,
          run: () => void gitOp(publish ? "Publishing…" : "Pushing…", { op: "push", set_upstream: publish }, { done: publish ? "Published" : "Pushed", fail: "Push failed" }),
        });
      if (hosting) add({ id: "hosting-refresh", title: "Refresh pull requests and issues", group: "Actions", icon: History, run: () => repoRef.current && void loadHosting(repoRef.current) });
      add({ id: "search", title: "Search commits…", group: "Actions", icon: Search, shortcut: keys.search[0], run: () => setSearchOpen(true) });
      if (wip) add({ id: "show-wip", title: "Show uncommitted changes", group: "Actions", icon: Pencil, run: selectWip });
      add({ id: "stash", title: "Stash changes…", group: "Actions", icon: Archive, run: () => setStashOpen(true) });
      add({ id: "patch-export", title: "Export unstaged changes as a patch…", group: "Actions", icon: Archive, run: () => void doExportPatch({ source: "worktree", staged: false }) });
      add({ id: "patch-export-staged", title: "Export staged changes as a patch…", group: "Actions", icon: Archive, run: () => void doExportPatch({ source: "worktree", staged: true }) });
      add({ id: "patch-apply", title: "Apply a patch file…", group: "Actions", icon: Archive, run: () => void doApplyPatch(false) });
      add({ id: "patch-apply-index", title: "Apply a patch file and stage it…", group: "Actions", icon: Archive, run: () => void doApplyPatch(true) });
      add({ id: "flow-setup", title: "Gitflow: set up…", group: "Actions", icon: GitMerge, run: () => void openFlowSetup() });
      add({ id: "flow-feature", title: "Gitflow: start a feature…", group: "Actions", icon: GitMerge, run: () => void openFlowStart("feature") });
      add({ id: "flow-release", title: "Gitflow: start a release…", group: "Actions", icon: GitMerge, run: () => void openFlowStart("release") });
      add({ id: "flow-hotfix", title: "Gitflow: start a hotfix…", group: "Actions", icon: GitMerge, run: () => void openFlowStart("hotfix") });
      add({ id: "flow-finish", title: "Gitflow: finish the current branch…", group: "Actions", icon: GitMerge, run: () => void openFlowFinishCurrent() });
      add({ id: "add-submodule", title: "Add a submodule…", group: "Actions", icon: Package, run: () => setAddSubmoduleOpen(true) });
      add({ id: "remotes", title: "Manage remotes…", group: "Actions", icon: Cable, run: () => setRemotesOpen(true) });
      if (status?.upstream) {
        add({ id: "pull-merge", title: "Pull (merge)", group: "Actions", icon: ArrowDownToLine, run: () => void gitOp("Pulling…", { op: "pull", mode: "merge" }, { done: "Pulled", fail: "Pull failed" }) });
        add({ id: "pull-rebase", title: "Pull (rebase)", group: "Actions", icon: ArrowDownToLine, run: () => void gitOp("Pulling…", { op: "pull", mode: "rebase" }, { done: "Pulled", fail: "Pull failed" }) });
      }
      if (status?.upstream) add({ id: "push-force", title: "Force push (with lease)…", group: "Actions", icon: ArrowUpFromLine, run: () => pushVariant("force") });
      add({ id: "push-tags", title: "Push all tags", group: "Actions", icon: ArrowUpFromLine, run: () => pushVariant("tags") });
      if (cancellable) add({ id: "cancel", title: "Cancel the running operation", group: "Actions", icon: X, run: cancelRunning });
      add({ id: "undo", title: "Undo", subtitle: lastOf(undoStack(repo.path).undo)?.label, group: "Actions", icon: Undo2, shortcut: keys.undo[0], run: () => void stepHistory("undo") });
      add({ id: "redo", title: "Redo", subtitle: lastOf(undoStack(repo.path).redo)?.label, group: "Actions", icon: Redo2, shortcut: keys.redo[0], run: () => void stepHistory("redo") });
      add({ id: "refresh", title: "Refresh", group: "Actions", icon: History, shortcut: keys.refresh[0], run: () => void refresh("all") });
      add({ id: "newbranch", title: "New branch…", group: "Actions", icon: GitBranchPlus, run: startNaming });
      add({ id: "sidebar", title: sidebarOpen ? "Hide sidebar" : "Show sidebar", group: "Actions", icon: PanelLeft, shortcut: keys.sidebar[0], run: () => setSidebarOpen((o) => !o) });
      add({ id: "open-folder", title: "Show in file manager", group: "Actions", icon: FolderOpen, run: () => void doOpenIn("folder") });
      add({ id: "open-terminal", title: "Open in terminal", group: "Actions", icon: Terminal, run: () => void doOpenIn("terminal") });
      add({ id: "open-editor", title: "Open in editor (VS Code)", group: "Actions", icon: Code2, run: () => void doOpenIn("editor") });
      const here = recents.find((r) => r.path === repo.path);
      add({ id: "rename-repo", title: "Rename this repository in Perseus…", group: "Actions", icon: Pencil, run: () => setRenaming(repo.path) });
      add({
        id: "favorite-repo",
        title: here?.favorite ? "Remove this repository from favorites" : "Add this repository to favorites",
        group: "Actions",
        icon: Star,
        run: () => void toggleFavorite(repo.path, !here?.favorite),
      });
      add({
        id: "copy-repo-link",
        title: "Copy a Perseus link to this repository",
        subtitle: "perseus-app://open?path=…",
        group: "Actions",
        icon: Link2,
        run: () => copyText(perseusLink(repo.path), "Copied the link"),
      });
      add({ id: "maintenance", title: "Repository maintenance (gc, integrity check, commit graph)…", group: "Actions", icon: Wrench, run: () => setMaintenanceOpen(true) });
      if (hosting) add({ id: "fork", title: `Fork ${hosting.path} on ${hosting.host}…`, group: "Actions", icon: GitFork, run: () => setForkOpen(true) });
      add({ id: "close", title: "Close repository", group: "Actions", icon: X, run: () => void closeCurrent() });
    }
    add({ id: "theme-light", title: "Theme: Light", group: "Actions", icon: Sun, run: () => setTheme("light") });
    add({ id: "theme-dark", title: "Theme: Dark", group: "Actions", icon: Moon, run: () => setTheme("dark") });
    add({ id: "theme-system", title: "Theme: Follow system", group: "Actions", icon: Sun, run: () => setTheme("system") });
    add({ id: "zoom-in", title: "Zoom in", group: "Actions", icon: ZoomIn, shortcut: keys.zoomIn[0], run: () => setZoomPref(stepZoom(zoom, 1)) });
    add({ id: "zoom-out", title: "Zoom out", group: "Actions", icon: ZoomOut, shortcut: keys.zoomOut[0], run: () => setZoomPref(stepZoom(zoom, -1)) });
    add({ id: "zoom-reset", title: "Actual size", group: "Actions", icon: ZoomIn, shortcut: keys.zoomReset[0], run: () => setZoomPref(ZOOM_DEFAULT) });
    if (signInToGitHub) add({ id: "signin", title: "Sign in with GitHub", group: "Actions", icon: Users, run: signInToGitHub });
    add({ id: "profiles", title: "Manage profiles…", group: "Actions", icon: Users, run: () => openSettings("profiles") });
    for (const p of profiles?.profiles ?? [])
      if (p.id !== profiles?.active) add({ id: `profile:${p.id}`, title: `Switch to profile ${p.name}`, subtitle: p.user_email, group: "Actions", icon: Users, run: () => void switchProfile(p.id, true) });
    add({ id: "repos", title: t("repos.title"), group: "Actions", icon: FolderOpen, run: () => setFront("repos") });
    add({ id: "new-tab", title: t("tabs.new"), group: "Actions", icon: FolderPlus, shortcut: keys.newTab[0], run: openNewTab });
    add({ id: "shortcuts", title: "Keyboard shortcuts", group: "Actions", icon: Keyboard, shortcut: keys.help[0], run: () => setShortcutsOpen(true) });
    add({ id: "settings", title: "Settings…", group: "Actions", icon: Settings, shortcut: keys.settings[0], run: () => openSettings() });
    add({ id: "activity", title: "Activity log", group: "Actions", icon: History, run: () => openSettings("activity") });

    for (const r of refs) {
      if (r.kind === "tag") {
        add({ id: `tag:${r.name}`, title: `Go to tag ${r.name}`, group: "Branches", icon: Tag, run: () => jumpTo(r.target) });
      } else if (!r.is_head) {
        add({
          id: `co:${r.kind}:${r.name}`,
          title: `Check out ${r.name}`,
          subtitle: r.kind === "remote" ? "remote branch" : "local branch",
          group: "Branches",
          icon: GitBranch,
          run: () => void checkout(r),
        });
      }
    }

    if (profiles) {
      add({ id: "prof:", title: "Use system default identity", group: "Profiles", icon: User, run: () => void switchProfile(null, true) });
      for (const p of profiles.profiles)
        add({ id: `prof:${p.id}`, title: `Use profile ${p.name}`, subtitle: p.user_email, group: "Profiles", icon: User, run: () => void switchProfile(p.id, true) });
    }

    for (const r of recents)
      if (r.exists && r.path !== repo?.path)
        add({ id: `rec:${r.path}`, title: `Open ${repoLabel(r)}`, subtitle: r.path, group: "Repositories", icon: r.favorite ? Star : FolderOpen, run: () => void openRecent(r.path) });
    return out;
    // The closures above read current state; the palette is rebuilt whenever any of it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, status, refs, profiles, recents, sidebarOpen, busy, cancellable, keys, zoom, wip]);

  const menuItems = (actions: GraphAction[]): MenuItem[] => layoutMenu(actions, status?.branch ?? null);

  const publish = !!status?.branch && !status.upstream;
  const maxDiffH = Math.max(160, window.innerHeight - 280);

  const branchPr = pulls.find((x) => x.source_branch === status?.branch) ?? null;

  const welcome = (compact: boolean) => (
    <Welcome
      compact={compact}
      recents={recents}
      busy={!!busy}
      onOpen={() => void open()}
      onOpenRecent={(p) => void openRecent(p)}
      onRemoveRecent={(p) => void removeRecent(p)}
      onToggleFavorite={(p, fav) => void toggleFavorite(p, fav)}
      onRename={(p) => setRenaming(p)}
      onPalette={() => setPaletteOpen(true)}
      onClone={() => setCloneOpen(true)}
      onInit={() => setCreateOpen(true)}
      onSignIn={signInToGitHub}
    />
  );

  return (
    <div className={toolbarLabels ? "app" : "app icons-only"}>
      <RepoTabs
        tabs={repo ? tabs : []}
        activePath={front === "repo" ? (repo?.path ?? null) : null}
        recents={recents}
        onSelect={selectTab}
        onClose={(x) => void closeTab(x)}
        onCloseOthers={(x) => void closeOtherTabs(x)}
        onRename={(x) => setRenaming(x.path)}
        onToggleFavorite={(x, fav) => void toggleFavorite(x.path, fav)}
        onMove={(path, to) => setTabs((l) => moveTab(l, path, to))}
        managing={front === "repos" && !settingsOpen}
        onManage={() => {
          setSettingsOpen(false);
          setFront(front === "repos" && !settingsOpen ? "repo" : "repos");
        }}
        newTab={newTab ? { active: front === "new", onSelect: openNewTab, onClose: closeNewTab } : null}
        onNew={openNewTab}
        listOpen={tabListOpen}
        onListOpen={setTabListOpen}
        end={
          <>
            <Notifications />
            <IconButton
              icon={Settings}
              label={t("tb.settings")}
              shortcut={keys.settings[0]}
              active={settingsOpen}
              onClick={() => (settingsOpen ? setSettingsOpen(false) : openSettings())}
            />
            <ProfileMenu
              repo={repo}
              profiles={profiles}
              busy={!!busy}
              onProfiles={() => openSettings("profiles")}
              onAdd={() => setProfileForm({ profile: null })}
              onIntegrations={() => openSettings("integrations")}
              onSignIn={signInToGitHub}
              onSwitchProfile={(id) => void switchProfile(id, true)}
              onPinProfile={() => {
                if (!repo || !activeProfile) return;
                writePref(`repoProfile.${repo.path}`, activeProfile.id);
                toast.success(`${repo.name} will always use ${activeProfile.name}`);
              }}
            />
          </>
        }
      />

      {settingsOpen && (
        <SettingsPage
          repo={repo}
          profiles={profiles}
          theme={theme}
          onTheme={setTheme}
          initialPage={settingsPage}
          onExit={() => setSettingsOpen(false)}
          profileActions={{
            onSwitch: (id) => void switchProfile(id, true),
            onAdd: () => setProfileForm({ profile: null }),
            onEdit: (profile) => setProfileForm({ profile }),
            onDelete: removeProfile,
            onChanged: async () => {
              await reloadProfiles();
              retryAvatars();
            },
          }}
        />
      )}

      {!settingsOpen && front === "repos" && (
        <ReposPage
          recents={recents}
          open={repo ? tabs.map((x) => x.path) : []}
          busy={!!busy}
          onOpen={() => void open()}
          onClone={() => setCloneOpen(true)}
          onInit={() => setCreateOpen(true)}
          onOpenRecent={(path) => selectTab({ path, name: path })}
          onCloseTab={(path) => {
            const tab = tabs.find((x) => x.path === path);
            if (tab) void closeTab(tab, true);
          }}
          onCloseAll={() => void closeAllTabs()}
          onRemoveRecent={(path) => void removeRecent(path)}
          onRemoveAll={(paths) =>
            setConfirm([
              {
                id: "clear-recents",
                title: t("repos.removeAll"),
                description: t("repos.removeAllText"),
                confirmLabel: t("repos.removeAll"),
                danger: true,
                run: { type: "ui", run: () => void Promise.allSettled(paths.map(removeRecentRepo)).then(() => reloadRecents()) },
              },
            ])
          }
          onToggleFavorite={(path, fav) => void toggleFavorite(path, fav)}
          onRename={(path) => setRenaming(path)}
        />
      )}
      {!settingsOpen && front === "new" && welcome(true)}

      {/* Stays mounted while settings are open, so the graph keeps its place. */}
      <div className="main-view" style={{ display: settingsOpen || front !== "repo" ? "none" : "contents" }}>
      <Toolbar
        repo={repo}
        status={status}
        busy={!!busy}
        loading={loading}
        recents={recents}
        refs={refs}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onOpen={() => void open()}
        onOpenRecent={(p) => void openRecent(p)}
        onCheckout={(r) => void checkout(r)}
        onPull={runPull}
        pullMode={pullMode}
        onPullMode={setPullMode}
        onPushVariant={pushVariant}
        onStash={() => stash(draft.current, true)}
        onStashAs={() => setStashOpen(true)}
        onClone={() => setCloneOpen(true)}
        onInit={() => setCreateOpen(true)}
        filterCount={filterCount}
        onClearFilter={clearFilter}
        onPush={() =>
          void gitOp(
            publish ? "Publishing…" : "Pushing…",
            { op: "push", set_upstream: publish },
            { done: publish ? "Published" : "Pushed", fail: "Push failed" },
          )
        }
        onPalette={() => setPaletteOpen(true)}
        onCancelLoad={() => streamId.current !== null && void cancelStream(streamId.current)}
        onSearch={() => setFinding((f) => !f)}
        searching={finding}
        onTerminal={() => void doOpenIn("terminal")}
        pr={branchPr}
        onOpenPr={(pr) => repo && void openInBrowser(repo.id, pr.url).catch((e) => report("Could not open the page", e))}
        onPrMenu={onPrMenu}
        onNewBranch={startNaming}
        onMergeIntoMain={mergeIntoMain}
        onToggleFavorite={(path, fav) => void toggleFavorite(path, fav)}
        undoLabel={repo ? (lastOf(undoStack(repo.path).undo)?.label ?? null) : null}
        redoLabel={repo ? (lastOf(undoStack(repo.path).redo)?.label ?? null) : null}
        onUndo={() => void stepHistory("undo")}
        onRedo={() => void stepHistory("redo")}
        onPop={() =>
          void doAction("Popping the stash…", { action: "stash_pop", index: 0 }, { done: "Stash applied and removed", fail: "Could not pop the stash" })
        }
        stashCount={stashes.length}
      />

      {repo ? (
        <div className="workspace">
          {sidebarOpen && (
            <>
              <aside className="pane pane-side" style={{ width: sidebarRail || diffOpen ? 40 : sidebarW }}>
                <Sidebar
                  repoPath={repo.path}
                  rail={sidebarRail || diffOpen}
                  onRailChange={(r) => {
                    if (diffOpen) {
                      // Forced into the rail by the open diff: expanding it closes the diff.
                      if (!r) {
                        closeDiff();
                        setSidebarRail(false);
                      }
                      return;
                    }
                    setSidebarRail(r);
                  }}
                  refs={refs}
                  stashes={stashes}
                  hidden={new Set(filter.hidden)}
                  solo={new Set(filter.solo)}
                  onShowRefs={showRefsInGraph}
                  remotes={remotes}
                  onAddRemote={() => setRemotesOpen(true)}
                  onRemoteMenu={onRemoteMenu}
                  onCreatePr={status?.branch ? () => setPrBranch(status.branch) : undefined}
                  hosting={hosting}
                  pulls={pulls}
                  issues={issues}
                  ci={ci}
                  hostingError={hostingError}
                  onPrMenu={onPrMenu}
                  onFork={() => setForkOpen(true)}
                  onOpenIssue={openIssue}
                  onIssueMenu={onIssueMenu}
                  onOpenStash={openStash}
                  activeStash={peek}
                  onStashMenu={onStashMenu}
                  extras={
                    <ExtrasSections
                      repoId={repo.id}
                      repoPath={repo.path}
                      rail={sidebarRail || diffOpen}
                      onLeaveRail={() => {
                        if (diffOpen) closeDiff();
                        setSidebarRail(false);
                      }}
                      version={refs}
                      busy={!!busy}
                      onOpen={(p) => void openNested(p)}
                      onAddSubmodule={() => setAddSubmoduleOpen(true)}
                      onFlowStart={(k) => void openFlowStart(k)}
                      onUpdateSubmodules={updateModules}
                      onSubmoduleMenu={onSubmoduleMenu}
                      onNewWorktree={askNewWorktree}
                      onWorktreeMenu={onWorktreeMenu}
                      onFlowMenu={onFlowMenu}
                      onJump={jumpTo}
                      onJumpToBranch={(name) => {
                        const r = refs.find((x) => x.kind === "branch" && x.name === name);
                        if (r) jumpTo(r.target);
                      }}
                      onCheckoutBranch={(name) => {
                        const r = refs.find((x) => x.kind === "branch" && x.name === name);
                        if (r && !busy) void checkout(r);
                      }}
                      onTrackLfs={(pattern) =>
                        void act("Updating LFS…", "all", (id) => lfsTrack(id, pattern), {
                          done: `Tracking ${pattern} with LFS`,
                          fail: "Could not track the pattern",
                        })
                      }
                    />
                  }
                  busy={!!busy}
                  onJump={jumpTo}
                  onCheckout={(r) => void checkout(r)}
                  onCreateBranch={(name) =>
                    void act("Creating branch…", "all", (id) => newBranch(id, name, null, true), {
                      done: `Created ${name}`,
                      fail: "Could not create the branch",
                    })
                  }
                  onMenu={onRefMenu}
                />
              </aside>
              {!(sidebarRail || diffOpen) && <Splitter
                orientation="vertical"
                label="Resize sidebar"
                value={sidebarW}
                min={190}
                max={440}
                reset={248}
                onChange={setSidebarW}
              />}
            </>
          )}

          <section className="pane-center">
            <div className={diffOpen ? "graph-area covered" : "graph-area"} aria-hidden={diffOpen || undefined}>
              {finding && (
                <GraphSearch
                  store={store.current}
                  count={count}
                  onJump={jumpTo}
                  onAdvanced={() => setSearchOpen(true)}
                  onClose={() => setFinding(false)}
                />
              )}
              <GraphCanvas
                naming={
                  naming
                    ? {
                        onCreate: (name) => {
                          setNaming(false);
                          createBranch(name);
                        },
                        onCancel: () => setNaming(false),
                      }
                    : null
                }
                store={store.current}
                count={count}
                loading={loading}
                selected={selected}
                picked={pickedSet}
                onSelect={select}
                onPick={pickRow}
                onSelectWip={selectWip}
                reveal={reveal}
                onDrop={onDrop}
                onActivateRef={(name) => {
                  const r = refs.find((x) => x.name === name);
                  if (r && r.kind !== "tag" && !r.is_head && !busy) void checkout(r);
                }}
                onMenu={onMenu}
                messageOf={async (oid) => (await commitDetail(repo.id, oid)).message.trim()}
                labelFor={labelFor}
                wip={wip}
                headRow={headRow}
                headBranch={status?.branch ?? null}
                refKinds={refKinds}
                refsW={refsW}
                graphW={graphW}
                onResizeGraph={setGraphW}
                dateStyle={dateStyle}
                showRefs={showRefs}
                showAuthor={showAuthor}
                showDate={showDate}
                ghost={ghostBranch}
                bands={rowBands}
                onResizeRefs={setRefsW}
                authorW={authorW}
                dateW={dateW}
                onResizeAuthor={setAuthorW}
                onResizeDate={setDateW}
              />
            </div>
            {diff &&
              (diffPlace === "inplace" ? (
                <div className="diff-area in-place">
                  <DiffView
                    repoId={repo.id}
                    target={diff}
                    version={diffVersion}
                    onClose={closeDiff}
                    onEdit={(path) => showFile("editor", path)}
                    onPatch={applyPatch}
                    onHistory={(p, v) => {
                      setHistoryView(v);
                      setHistoryPath(p);
                    }}
                    busy={!!busy}
                  />
                </div>
              ) : (
                <>
                  <Splitter
                    orientation="horizontal"
                    label="Resize diff"
                    value={Math.min(diffH, maxDiffH)}
                    min={120}
                    max={maxDiffH}
                    reset={320}
                    invert
                    onChange={setDiffH}
                  />
                  <div className="diff-area" style={{ height: Math.min(diffH, maxDiffH) }}>
                    <DiffView
                    repoId={repo.id}
                    target={diff}
                    version={diffVersion}
                    onClose={closeDiff}
                    onEdit={(path) => showFile("editor", path)}
                    onPatch={applyPatch}
                    onHistory={(p, v) => {
                      setHistoryView(v);
                      setHistoryPath(p);
                    }}
                    busy={!!busy}
                  />
                  </div>
                </>
              ))}
          </section>

          <Splitter
            orientation="vertical"
            label="Resize details panel"
            value={rightW}
            min={320}
            max={700}
            reset={380}
            invert
            onChange={setRightW}
          />
          <aside className="pane pane-right" style={{ width: rightW }}>
            <div className="tab-panel">
              {selected !== "wip" ? (
                <DetailPanel
                  detail={selected === null && !peek ? null : detail}
                  files={files}
                  loading={detailLoading}
                  error={detailError}
                  activeDiff={diff}
                  onJump={jumpTo}
                  onOpenFile={(oid, f) => setDiff({ kind: "commit", oid, path: f.path, orig: f.orig_path })}
                  onFileHistory={(p) => {
                    setHistoryView("history");
                    setHistoryPath(p);
                  }}
                  signature={signature}
                  onExportPatch={(oid) => void doExportPatch({ source: "commit", oid })}
                  onFileMenu={onCommitFileMenu}
                  onDirMenu={(dir, x, y) => pop.open(x, y, [{ label: "Show in folder", icon: FolderOpen, run: () => showFile("folder", dir) }, "-", ...copyPaths([dir])])}
                  wipFiles={wip?.files ?? 0}
                  onViewWip={selectWip}
                />
              ) : (
                <ChangesPanel
                  draft={draft}
                  gitEmail={profiles?.git_email ?? null}
                  largeFiles={largeFiles}
                  onTrackLarge={(pattern) =>
                    void act("Updating LFS…", "all", (id) => lfsTrack(id, pattern), {
                      done: `Tracking ${pattern} with LFS`,
                      fail: "Could not track the pattern",
                    })
                  }
                  status={status}
                  busy={!!busy}
                  activeDiff={diff}
                  identity={identity}
                  onOpenDiff={setDiff}
                  onStage={stageFiles}
                  onUnstage={unstageFiles}
                  onFileMenu={onFileMenu}
                  onDirMenu={onDirMenu}
                  skipHooksDefault={skipHooksDefault}
                  onCommit={async (message, amend, noVerify) => {
                    const ok = await act(amend ? "Amending…" : "Committing…", "all", (id) => createCommit(id, message, amend, noVerify), {
                      done: amend ? "Amended the last commit" : "Committed",
                      fail: "Commit failed",
                    });
                    const info = repoRef.current;
                    if (ok && !amend && info && status?.upstream && readPref<boolean>(repoKey(info.path, "pushAfterCommit"), false)) {
                      void gitOp("Pushing…", { op: "push" }, { done: "Pushed", fail: "Push failed" });
                    }
                    return ok;
                  }}
                  onDiscard={askDiscard}
                  onResolve={setResolvePath}
                  loadLastMessage={loadLastMessage}
                  loadTemplate={loadTemplate}
                  onStash={() => setStashOpen(true)}
                  onContinue={() => void gitOp("Continuing…", { op: "continue" }, { done: "Continued", fail: "Could not continue" })}
                  onAbort={() => void gitOp("Aborting…", { op: "abort" }, { done: "Aborted", fail: "Could not abort" })}
                />
              )}
            </div>
          </aside>
        </div>
      ) : (
        welcome(false)
      )}
      </div>

      <StatusBar
        repo={repo}
        busy={busy}
        progress={progress}
        loading={loading}
        loaded={loaded}
        commitCount={count}
        lastError={lastError?.title ?? null}
        onShowError={() => lastError && toast.error(lastError.title, lastError.detail)}
        onCancel={cancellable ? cancelRunning : undefined}
        pr={
          hosting
            ? branchPr && { number: branchPr.number, state: branchPr.draft ? "draft" : branchPr.state }
            : undefined
        }
        zoom={zoom}
        onResetZoom={() => setZoomPref(ZOOM_DEFAULT)}
        onShortcuts={() => setShortcutsOpen(true)}
      />

      {pop.node}
      {menu && (
        <Menu
          x={menu.x}
          y={menu.y}
          minWidth={280}
          items={menuItems(menu.actions)}
          onClose={() => setMenu(null)}
          onPick={(id) => {
            const a = menu.actions.find((x) => x.id === id);
            if (a) choose(a);
          }}
        />
      )}
      {confirm && (
        <ConfirmDialog
          actions={confirm}
          dirty={hasTrackedChanges}
          onConfirm={execute}
          onCancel={() => setConfirm(null)}
          predict={predictFor}
        />
      )}
      <UpdateBanner />
      {paletteOpen && (
        <CommandPalette items={paletteItems} onClose={() => setPaletteOpen(false)} onGotoCommit={gotoCommit} />
      )}
      {shortcutsOpen && <ShortcutsDialog
          onClose={() => setShortcutsOpen(false)}
          onCustomize={() => {
            setShortcutsOpen(false);
            openSettings("shortcuts");
          }}
        />}
      {renaming &&
        (() => {
          const target = recents.find((r) => r.path === renaming);
          const fallback = renaming.split(/[\/]/).filter(Boolean).pop() ?? renaming;
          return (
            <RenameRepoDialog
              folderName={target?.name ?? fallback}
              alias={target?.alias ?? null}
              onSave={(alias) => void saveAlias(renaming, alias)}
              onClose={() => setRenaming(null)}
            />
          );
        })()}
      {maintenanceOpen && repo && (
        <MaintenanceDialog
          repoId={repo.id}
          repoName={repoLabel(recents.find((r) => r.path === repo.path) ?? repo)}
          onChanged={() => void refresh("all")}
          onClose={() => setMaintenanceOpen(false)}
        />
      )}
      {forkOpen && repo && hosting && (
        <ForkDialog
          hosting={hosting}
          remotes={remotes.map((r) => r.name)}
          onClose={() => setForkOpen(false)}
          onFork={(fork, remote) => {
            setForkOpen(false);
            void doFork(fork, remote);
          }}
        />
      )}
      {flowDialog?.type === "init" && (
        <FlowInitDialog
          initial={flowDialog.initial}
          onClose={() => setFlowDialog(null)}
          onInit={(config) => {
            const then = flowDialog.then;
            setFlowDialog(null);
            void act("Setting up Gitflow…", "all", (id) => flowInit(id, config), {
              done: "Gitflow is set up",
              fail: "Could not set up Gitflow",
            }).then((ok) => ok && then && setFlowDialog({ type: "start", kind: then }));
          }}
        />
      )}
      {flowDialog?.type === "start" && (
        <FlowStartDialog
          kind={flowDialog.kind}
          onClose={() => setFlowDialog(null)}
          onStart={(name) => {
            const kind = flowDialog.kind;
            setFlowDialog(null);
            void act(`Starting the ${kind}…`, "all", (id) => flowStart(id, kind, name), {
              done: `Started ${kind} ${name}`,
              fail: `Could not start the ${kind}`,
            });
          }}
        />
      )}
      {flowDialog?.type === "finish" && (
        <FlowFinishDialog
          kind={flowDialog.kind}
          name={flowDialog.name}
          onClose={() => setFlowDialog(null)}
          onFinish={(options) => {
            const { kind, name } = flowDialog;
            setFlowDialog(null);
            void act(`Finishing the ${kind}…`, "all", (id) => flowFinish(id, kind, name, options), {
              done: `Finished ${kind} ${name}`,
              fail: `Could not finish the ${kind}`,
            });
          }}
        />
      )}
      {addSubmoduleOpen && (
        <AddSubmoduleDialog
          onClose={() => setAddSubmoduleOpen(false)}
          onAdd={(url, path) => {
            setAddSubmoduleOpen(false);
            void act("Adding the submodule…", "all", (id) => addSubmodule(id, url, path), {
              done: "Submodule added: commit it to keep it",
              fail: "Could not add the submodule",
            });
          }}
        />
      )}
      {pickCommits && (
        <CherryPickDialog
          commits={pickCommits}
          target={status?.branch ?? "the detached HEAD"}
          onClose={() => setPickCommits(null)}
          onRun={(oids, squash) => {
            setPickCommits(null);
            setPicked([]);
            void gitOp(
              "Cherry-picking…",
              { op: "cherry_pick_many", oids, squash },
              {
                done: squash ? "Cherry-picked into one commit" : `Cherry-picked ${oids.length} commit${oids.length === 1 ? "" : "s"}`,
                fail: "Cherry-pick stopped",
              },
            );
          }}
        />
      )}
      {stashOpen && status && (
        <StashDialog
          changed={status.entries.length}
          untracked={status.entries.filter((e) => e.untracked).length}
          onClose={() => setStashOpen(false)}
          onStash={(message, includeUntracked) => {
            setStashOpen(false);
            stash(message, includeUntracked);
          }}
        />
      )}
      {resolvePath && repo && (
        <ConflictDialog repoId={repo.id} path={resolvePath} onResolve={doResolve} onClose={() => setResolvePath(null)} />
      )}
      {rebaseBase && repo && (
        <RebaseDialog
          repoId={repo.id}
          base={rebaseBase.oid}
          baseLabel={rebaseBase.label}
          onStart={(items) => void doInteractiveRebase(items)}
          onClose={() => setRebaseBase(null)}
        />
      )}
      {questions[0] && <AskpassDialog key={questions[0].id} question={questions[0]} onAnswer={answerQuestion} />}
      {prBranch && repo && (
        <CreatePrDialog
          head={prBranch}
          bases={refs.filter((r) => r.kind === "branch" && r.name !== prBranch).map((r) => r.name)}
          defaultBase={
            refs.find((r) => r.kind === "branch" && ["main", "master", "develop"].includes(r.name) && r.name !== prBranch)?.name ??
            refs.find((r) => r.kind === "branch" && r.name !== prBranch)?.name ??
            "main"
          }
          defaultTitle={store.current.rows.find((r) => r.refs.includes(prBranch))?.summary ?? prBranch}
          notPushed={!refs.some((r) => r.kind === "remote" && r.name.endsWith(`/${prBranch}`))}
          onClose={() => setPrBranch(null)}
          onCreate={(title, body, base, draft) => void doCreatePr(prBranch, title, body, base, draft)}
        />
      )}
      {searchOpen && repo && (
        <SearchDialog
          repoId={repo.id}
          onClose={() => setSearchOpen(false)}
          onJump={(oid) => {
            setSearchOpen(false);
            jumpTo(oid);
          }}
        />
      )}
      {cloneOpen && (
        <CloneDialog
          onClose={() => setCloneOpen(false)}
          onCloneUrl={(url, options, folder) => void doCloneUrl(url, options, folder)}
          onCloneHost={(host, repo, options, folder) => void doCloneHost(host, repo, options, folder)}
          onProfiles={() => {
            setCloneOpen(false);
            openSettings("integrations");
          }}
          onSignIn={(kind) => {
            setCloneOpen(false);
            setSignInTo(kind);
          }}
        />
      )}
      {createOpen && (
        <CreateRepoDialog
          defaultBranch={readPref<string>(KEYS.defaultBranch, "main")}
          onClose={() => setCreateOpen(false)}
          onCreate={(request) => void doCreate(request)}
          onProfiles={() => {
            setCreateOpen(false);
            openSettings("integrations");
          }}
          onSignIn={(kind) => {
            setCreateOpen(false);
            setSignInTo(kind);
          }}
        />
      )}
      {historyPath && repo && (
        <FileHistoryDialog
          repoId={repo.id}
          path={historyPath}
          initialView={historyView}
          onClose={() => setHistoryPath(null)}
          onJump={(oid) => {
            setHistoryPath(null);
            jumpTo(oid);
          }}
        />
      )}
      {remotesOpen && (
        <RemotesDialog
          editing={typeof remotesOpen === "string" ? remotesOpen : undefined}
          remotes={remotes}
          onClose={() => setRemotesOpen(false)}
          onAction={(action, done) => doAction("Updating remotes…", action, { done, fail: "Remote change failed" })}
        />
      )}
      {newBranchOpen && (
        <NewBranchDialog
          from={status?.branch ?? "the current commit"}
          onClose={() => setNewBranchOpen(false)}
          onCreate={(name) => {
            setNewBranchOpen(false);
            createBranch(name);
          }}
        />
      )}
      {signInTo && (
        <SignInDialog
          kind={signInTo}
          profileId={activeProfile?.id ?? null}
          onClose={() => setSignInTo(null)}
          onManage={() => {
            setSignInTo(null);
            openSettings("integrations");
          }}
          onDone={async () => {
            setSignInTo(null);
            toast.success(t("signin.done", { provider: signInTo === "github" ? "GitHub" : "GitLab" }));
            await reloadProfiles();
            retryAvatars();
            const open = repoRef.current;
            if (open) await Promise.all([loadStatus(open), loadHosting(open)]);
          }}
        />
      )}
      {profileForm && profiles && (
        <ProfileDialog
          profile={profileForm.profile}
          snapshot={profiles}
          onClose={() => setProfileForm(null)}
          onSaved={async (saved, isNew) => {
            if (isNew) seedProfile(saved.id, { tabs, last: repoRef.current?.path ?? null });
            await reloadProfiles();
            setProfileForm(null);
            retryAvatars();
            // The first profile is made to be used; later ones wait until they are chosen.
            if (isNew && profiles.profiles.length === 0) await switchProfile(saved.id, true, [saved]);
          }}
        />
      )}
    </div>
  );
}

export default App;
