import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  RotateCcw,
  RotateCw,
  ChevronRight,
  Clock,
  Cloud,
  FolderOpen,
  GitBranch,
  GitPullRequest,
  PanelLeft,
  RefreshCw,
  Search,
  Terminal,
  WandSparkles,
  X,
  Download,
  Eye,
  FolderPlus,
  Star,
} from "lucide-react";
import { ConflictButton } from "./ConflictButton";
import type { PullMode, PullRequest, RecentRepo, RefInfo, RepoInfo, RepoStatus } from "./ipc";
import { type Key, useT } from "./i18n";
import { undoName } from "./lib/format";
import { repoLabel, splitRecents } from "./lib/repos";
import { bindingText, useBindings } from "./lib/shortcuts";
import { Button, IconButton, Menu, MenuButton, Tooltip } from "./ui";
import { Caret, PopIcon, StashIcon } from "./ui/icons";
import { Picker } from "./ui/Picker";

interface Props {
  repo: RepoInfo | null;
  status: RepoStatus | null;
  busy: boolean;
  loading: boolean;
  recents: RecentRepo[];
  refs: RefInfo[];
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpen: () => void;
  onOpenRecent: (path: string) => void;
  onToggleFavorite: (path: string, favorite: boolean) => void;
  /** Switches to a branch (a remote one gets a tracking branch). */
  onCheckout: (r: RefInfo) => void;
  onFetch: () => void;
  onPull: () => void;
  onPush: () => void;
  /** The default for the Pull button: refuse, merge or rebase when history has diverged. */
  pullMode: PullMode;
  onPullMode: (m: PullMode) => void;
  /** "force" pushes with a lease (confirmed first), "tags" pushes all tags. */
  onPushVariant: (v: "force" | "tags") => void;
  onStash: () => void;
  onNewBranch: () => void;
  /** The conflict button: merge the current branch into the main branch (`ref` is the branch it was checked against). */
  onMergeIntoMain: (branch: string, ref: string) => void;
  /** What the next undo or redo would act on (null when there is nothing to do). */
  undoLabel: string | null;
  redoLabel: string | null;
  onUndo: () => void;
  onRedo: () => void;
  /** Applies the newest stash and removes it. */
  onPop: () => void;
  stashCount: number;
  onClone: () => void;
  onInit: () => void;
  /** How many refs are hidden (or soloed) in the graph; 0 means no filter. */
  filterCount: number;
  onClearFilter: () => void;
  onPalette: () => void;
  onCancelLoad: () => void;
  /** Searches the commits. */
  onSearch: () => void;
  onTerminal: () => void;
  /** The open pull request of the current branch, if there is one. */
  pr: PullRequest | null;
  onPrMenu: (pr: PullRequest, x: number, y: number) => void;
}

export function Toolbar(p: Props) {
  const t = useT();
  const keys = useBindings();
  const { repo, status, busy } = p;
  const publish = !!status?.branch && !status.upstream;
  const [pushMenu, setPushMenu] = useState<{ x: number; y: number } | null>(null);
  const [showAllRepos, setShowAllRepos] = useState(false);
  const recentRepos = p.recents.filter((r) => r.exists && r.path !== repo?.path);
  const listed = repo ? p.recents.find((r) => r.path === repo.path) : undefined;
  const repoName = repo ? (listed ? repoLabel(listed) : repo.name) : t("tb.noRepository");
  const localBranches = p.refs.filter((r) => r.kind === "branch").sort((a, b) => a.name.localeCompare(b.name));
  // A remote branch with no local twin can still be switched to: git makes the tracking branch.
  const remoteOnly = p.refs.filter(
    (r) => r.kind === "remote" && !r.name.endsWith("/HEAD") && !localBranches.some((l) => l.name === r.name.split("/").slice(1).join("/")),
  );

  return (
    <header className="toolbar">
      <div className="tb-group tb-left">
        {/* The sidebar folds itself; this button only brings it back once it is hidden altogether. */}
        {repo && !p.sidebarOpen && (
          <IconButton
            icon={PanelLeft}
            label={t("tb.showSidebar")}
            shortcut={keys.sidebar[0]}
            onClick={p.onToggleSidebar}
          />
        )}
        <Picker
          caption={t("tb.captionRepository")}
          value={repoName}
          ariaLabel={t("tb.switchRepository")}
          disabled={busy}
          placeholder={t("tb.search")}
          width={290}
        >
          {({ query, close }) => {
            const q = query.toLowerCase();
            const matching = recentRepos.filter(
              (r) => !q || r.name.toLowerCase().includes(q) || repoLabel(r).toLowerCase().includes(q) || r.path.toLowerCase().includes(q),
            );
            const { favorites, others } = splitRecents(matching);
            const shown = q || showAllRepos ? others : others.slice(0, 8);
            const row = (r: RecentRepo) => (
              <div key={r.path} className="pk-row">
                <button
                  className="pk-item"
                  title={r.alias ? `${r.name} — ${r.path}` : r.path}
                  onClick={() => {
                    close();
                    p.onOpenRecent(r.path);
                  }}
                >
                  <span className="pk-name">{repoLabel(r)}</span>
                  {(q || showAllRepos) && <span className="pk-hint">{r.path.split(/[\\/]/).slice(-2, -1)[0]}</span>}
                </button>
                <button
                  className={r.favorite ? "pk-star on" : "pk-star"}
                  aria-label={t(r.favorite ? "welcome.removeFavorite" : "welcome.addFavorite", { name: repoLabel(r) })}
                  aria-pressed={r.favorite}
                  onClick={() => p.onToggleFavorite(r.path, !r.favorite)}
                >
                  <Star size={13} fill={r.favorite ? "currentColor" : "none"} />
                </button>
              </div>
            );
            return (
              <>
                {favorites.length > 0 && (
                  <>
                    <div className="pk-head">
                      <Star size={13} />
                      {t("tb.favorites")}
                    </div>
                    {favorites.map(row)}
                  </>
                )}
                <div className="pk-head">
                  <Clock size={13} />
                  {t("tb.recentlyOpened")}
                </div>
                {shown.map(row)}
                {shown.length === 0 && favorites.length === 0 && (
                  <div className="pk-empty">{t(q ? "tb.noRepositoriesMatch" : "tb.noOtherRepositories")}</div>
                )}
                {shown.length === 0 && favorites.length > 0 && <div className="pk-empty">{t("tb.nothingElse")}</div>}
                <div className="pk-foot">
                  {!q ? (
                    <button className="pk-link" onClick={() => setShowAllRepos((v) => !v)}>
                      {t(showAllRepos ? "tb.showFewer" : "tb.viewAll")}
                    </button>
                  ) : (
                    <span />
                  )}
                  <span className="pk-foot-actions">
                    <IconButton
                      icon={FolderOpen}
                      label={t("tb.open")}
                      shortcut={keys.open[0]}
                      onClick={() => {
                        close();
                        p.onOpen();
                      }}
                    />
                    <IconButton
                      icon={Download}
                      label={t("tb.clone")}
                      onClick={() => {
                        close();
                        p.onClone();
                      }}
                    />
                    <IconButton
                      icon={FolderPlus}
                      label={t("tb.create")}
                      onClick={() => {
                        close();
                        p.onInit();
                      }}
                    />
                  </span>
                </div>
              </>
            );
          }}
        </Picker>
        {repo && status && (
          <>
            <ChevronRight size={22} strokeWidth={1.5} className="pk-sep" aria-hidden="true" />
            <Picker
              caption={t("tb.captionBranch")}
              value={status.branch ?? t("tb.detachedHead")}
              ariaLabel={t("tb.switchBranch")}
              tooltip={status.upstream ? t("tb.tracking", { upstream: status.upstream }) : t("tb.noUpstream")}
              disabled={busy}
              placeholder={t("tb.search")}
              width={270}
            >
              {({ query, close }) => {
                const q = query.toLowerCase();
                const local = localBranches.filter((r) => r.name.toLowerCase().includes(q));
                const remote = q ? remoteOnly.filter((r) => r.name.toLowerCase().includes(q)).slice(0, 40) : [];
                const pick = (r: RefInfo) => {
                  close();
                  if (!r.is_head) p.onCheckout(r);
                };
                return (
                  <>
                    {local.map((r) => (
                      <button
                        key={r.name}
                        className={r.is_head ? "pk-item current" : "pk-item"}
                        onClick={() => pick(r)}
                        title={r.upstream ? t("tb.tracking", { upstream: r.upstream }) : undefined}
                      >
                        <GitBranch size={14} className="pk-icon" />
                        <span className="pk-name">{r.name}</span>
                      </button>
                    ))}
                    {remote.map((r) => (
                      <button key={r.name} className="pk-item" onClick={() => pick(r)} title={t("tb.remoteBranchTip")}>
                        <Cloud size={14} className="pk-icon" />
                        <span className="pk-name">{r.name}</span>
                      </button>
                    ))}
                    {local.length + remote.length === 0 && <div className="pk-empty">{t("tb.noBranchesMatch")}</div>}
                  </>
                );
              }}
            </Picker>
            <ConflictButton repoId={repo.id} branch={status.branch} refs={p.refs} onMerge={p.onMergeIntoMain} disabled={busy} />
            {p.pr && (
              <Tooltip label={p.pr.title}>
                <button
                  className={p.pr.draft ? "pr-pill draft" : "pr-pill"}
                  aria-label={t("tb.pullRequest", { number: p.pr.number })}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    if (p.pr) p.onPrMenu(p.pr, r.left, r.bottom + 6);
                  }}
                >
                  <GitPullRequest size={14} />#{p.pr.number}
                </button>
              </Tooltip>
            )}
          </>
        )}
        {repo && p.filterCount > 0 && (
          <button className="chip filter-chip" onClick={p.onClearFilter} title={t("tb.showAllBranches")}>
            <Eye size={13} />
            <span className="chip-text">{t("tb.graphFiltered", { count: p.filterCount })}</span>
            <X size={12} />
          </button>
        )}
      </div>

      {repo && (
        <div className="tb-group tb-actions" role="group" aria-label={t("tb.remoteActions")}>
          <Tooltip label={p.undoLabel ? `${t("tb.undoNamed", { what: undoName(p.undoLabel) })}${keys.undo[0] ? ` (${bindingText(keys.undo[0])})` : ""}` : t("tb.nothingToUndo")}>
            <Button variant="tool" icon={RotateCcw} disabled={busy || !p.undoLabel} onClick={p.onUndo}>
              {t("tb.undo")}
            </Button>
          </Tooltip>
          <Tooltip label={p.redoLabel ? `${t("tb.redoNamed", { what: undoName(p.redoLabel) })}${keys.redo[0] ? ` (${bindingText(keys.redo[0])})` : ""}` : t("tb.nothingToRedo")}>
            <Button variant="tool" icon={RotateCw} disabled={busy || !p.redoLabel} onClick={p.onRedo}>
              {t("tb.redo")}
            </Button>
          </Tooltip>
          <div className="split-btn">
            <Tooltip
              label={
                status?.upstream
                  ? t({ ff_only: "tb.pullFf", merge: "tb.pullMerge", rebase: "tb.pullRebase" }[p.pullMode] as Key)
                  : t("tb.noUpstreamToPull")
              }
            >
              <Button variant="tool" icon={ArrowDownToLine} disabled={busy || !status?.upstream} onClick={p.onPull}>
                {t("tb.pull")}
                {!!status?.behind && <span className="count-pill">{status.behind}</span>}
              </Button>
            </Tooltip>
            <MenuButton
              align="end"
              minWidth={250}
              items={[
                { id: "fetch", label: t("tb.fetchTip"), icon: RefreshCw },
                { id: "sep", separator: true },
                { id: "sec", section: t("tb.pullWhenDiverged") },
                { id: "ff_only", label: t("tb.pullRefuse"), checked: p.pullMode === "ff_only" },
                { id: "merge", label: t("tb.pullMergeCommit"), checked: p.pullMode === "merge" },
                { id: "rebase", label: t("tb.pullRebaseMine"), checked: p.pullMode === "rebase" },
              ]}
              onPick={(id) => (id === "fetch" ? p.onFetch() : p.onPullMode(id as PullMode))}
              render={({ open: _open, ...props }) => (
                <button className="split-arrow" aria-label={t("tb.pullOptions")} disabled={busy} {...props}>
                  <Caret />
                </button>
              )}
            />
          </div>
          <Tooltip
            label={
              <>
                {publish ? t("tb.publishTip") : status?.upstream ? t("tb.pushTo", { upstream: status.upstream }) : t("tb.push")}
                <div className="tip-hint">{t("tb.pushMore")}</div>
              </>
            }
          >
            <Button
              variant="tool"
              icon={ArrowUpFromLine}
              disabled={busy || !status?.branch}
              onClick={p.onPush}
              onContextMenu={(e) => {
                e.preventDefault();
                setPushMenu({ x: e.clientX, y: e.clientY });
              }}
            >
              {t(publish ? "tb.publish" : "tb.push")}
              {!!status?.ahead && status.upstream && <span className="count-pill">{status.ahead}</span>}
            </Button>
          </Tooltip>
          {pushMenu && (
            <Menu
              x={pushMenu.x}
              y={pushMenu.y}
              items={[
                { id: "force", label: t("tb.forcePush"), danger: true, disabled: !status?.upstream },
                { id: "tags", label: t("tb.pushTags") },
              ]}
              onClose={() => setPushMenu(null)}
              onPick={(id) => {
                setPushMenu(null);
                p.onPushVariant(id as "force" | "tags");
              }}
            />
          )}
          <Tooltip label={t("tb.branchTip")}>
            <Button variant="tool" icon={GitBranch} disabled={busy} onClick={p.onNewBranch}>
              {t("tb.branch")}
            </Button>
          </Tooltip>
          <Tooltip label={t("tb.stashTip")}>
            <Button variant="tool" icon={StashIcon} disabled={busy || !status?.entries.length} onClick={p.onStash}>
              {t("tb.stash")}
            </Button>
          </Tooltip>
          <Tooltip label={t(p.stashCount > 0 ? "tb.popTip" : "tb.noStashes")}>
            <Button variant="tool" icon={PopIcon} disabled={busy || p.stashCount === 0} onClick={p.onPop}>
              {t("tb.pop")}
            </Button>
          </Tooltip>
          <div className="tb-sep" aria-hidden="true" />
          <Tooltip label={t("tb.terminalTip")}>
            <Button variant="tool" icon={Terminal} onClick={p.onTerminal}>
              {t("tb.terminal")}
            </Button>
          </Tooltip>
          {p.loading && (
            <Button variant="tool" icon={X} onClick={p.onCancelLoad}>
              {t("tb.stopLoading")}
            </Button>
          )}
        </div>
      )}

      <div className="tb-group tb-right">
        <Tooltip label={t("tb.openPalette")} shortcut={keys.palette[0]}>
          <Button variant="tool" icon={WandSparkles} aria-label={t("tb.openPalette")} onClick={p.onPalette}>
            {t("tb.actions")}
          </Button>
        </Tooltip>
        {repo && (
          <Tooltip label={t("tb.searchCommits")} shortcut={keys.search[0]}>
            <Button variant="tool" icon={Search} aria-label={t("tb.searchCommits")} onClick={p.onSearch}>
              {t("tb.search")}
            </Button>
          </Tooltip>
        )}
      </div>
    </header>
  );
}
