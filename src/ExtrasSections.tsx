import { useEffect, useState } from "react";
import { Check, FileStack, FolderGit2, TreePine, GitMerge, Package, Plus, RefreshCw } from "lucide-react";
import { type FlowKind, type FlowStatus, type LfsStatus, type Submodule, type Worktree, flowStatus, lfsStatus, lfsTrack, listSubmodules, listWorktrees } from "./ipc";
import { SideHead, SideItem, useSections } from "./SideParts";
import { IconButton } from "./ui";

interface Props {
  repoId: number;
  /** Path of the repository: which sections are open is remembered per repository (shared with the Sidebar). */
  repoPath: string;
  /** Icon-rail mode: render only a button per section, with its count. */
  rail?: boolean;
  /** Leaves the rail mode, after a rail button opened its section. */
  onLeaveRail?: () => void;
  /** Changes whenever the repository is reloaded, so these lists follow along. */
  version: unknown;
  busy: boolean;
  /** Opens a submodule (relative path) or worktree (absolute path) as its own repository. */
  onOpen: (path: string) => void;
  onUpdateSubmodules: (path: string | null) => void;
  onAddSubmodule: () => void;
  onFlowStart: (kind: FlowKind) => void;
  onNewWorktree: () => void;
  onWorktreeMenu: (w: Worktree, x: number, y: number) => void;
  onSubmoduleMenu: (s: Submodule, x: number, y: number) => void;
  onFlowMenu: (kind: FlowKind, name: string, x: number, y: number) => void;
  /** Goes to the branch of a flow item, or the commit a worktree has checked out. */
  onJumpToBranch: (branch: string) => void;
  onJump: (oid: string) => void;
  onCheckoutBranch: (branch: string) => void;
  onTrackLfs: (pattern: string) => void;
}

const STATE_HINT: Record<Submodule["state"], string> = {
  clean: "",
  uninitialized: "Not downloaded yet",
  modified: "Checked out at a different commit than the project records",
  conflicted: "Has a merge conflict",
};

/** Submodules, linked worktrees and Git LFS: shown only for repositories that use them. */
/** The section a rail button asked for; scrolled into view once the full sidebar has rendered it. */
let pendingReveal: string | null = null;

export function ExtrasSections({ repoId, repoPath, rail = false, onLeaveRail, version, busy, onOpen, onUpdateSubmodules, onAddSubmodule, onFlowStart, onNewWorktree, onWorktreeMenu, onSubmoduleMenu, onFlowMenu, onJumpToBranch, onJump, onCheckoutBranch, onTrackLfs }: Props) {
  const [submodules, setSubmodules] = useState<Submodule[]>([]);
  const [worktrees, setWorktrees] = useState<Worktree[]>([]);
  const [lfs, setLfs] = useState<LfsStatus | null>(null);
  const [flow, setFlow] = useState<FlowStatus | null>(null);
  const [pattern, setPattern] = useState("");
  const sections = useSections(repoPath);

  useEffect(() => {
    let live = true;
    void Promise.allSettled([listSubmodules(repoId), listWorktrees(repoId), lfsStatus(repoId), flowStatus(repoId)]).then(([s, w, l, f]) => {
      if (!live) return;
      setSubmodules(s.status === "fulfilled" ? s.value : []);
      setWorktrees(w.status === "fulfilled" ? w.value : []);
      setLfs(l.status === "fulfilled" ? l.value : null);
      setFlow(f.status === "fulfilled" ? f.value : null);
    });
    return () => {
      live = false;
    };
  }, [repoId, version]);

  const sectionClass = (id: string) => (sections.isOpen(id) ? "side-section open" : "side-section");

  const flowGroups: { kind: FlowKind; title: string; names: string[] }[] = flow?.initialized
    ? [
        { kind: "feature", title: "Features", names: flow.features },
        { kind: "release", title: "Releases", names: flow.releases },
        { kind: "hotfix", title: "Hotfixes", names: flow.hotfixes },
      ]
    : [];
  const showLfs = lfs !== null && (lfs.patterns.length > 0 || lfs.installed);

  useEffect(() => {
    if (rail || !pendingReveal) return;
    const el = document.getElementById(`side-sec-${pendingReveal}`);
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    pendingReveal = null;
  });

  if (rail) {
    const items = [
      { id: "submodules", title: "Submodules", icon: Package, n: submodules.length, show: submodules.length > 0 },
      { id: "flow", title: "Gitflow", icon: GitMerge, n: flowGroups.reduce((t, g) => t + g.names.length, 0), show: !!flow?.initialized },
      { id: "worktrees", title: "Worktrees", icon: TreePine, n: worktrees.length, show: worktrees.length > 0 },
      { id: "lfs", title: "Git LFS", icon: FileStack, n: lfs?.patterns.length ?? 0, show: showLfs },
    ];
    return (
      <>
        {items
          .filter((i) => i.show && sections.shows(i.id))
          .map(({ id, title, icon: Icon, n }) => (
            <button
              key={id}
              className="rail-item"
              aria-label={`${title}, ${n}`}
              title={`${title} (${n})`}
              onClick={() => {
                sections.open(id);
                pendingReveal = id;
                onLeaveRail?.();
              }}
            >
              <Icon size={16} />
              <span className="rail-count">{n}</span>
            </button>
          ))}
      </>
    );
  }

  return (
    <>
      {submodules.length > 0 && sections.shows("submodules") && (
        <section id="side-sec-submodules" className={sectionClass("submodules")}>
          <SideHead sections={sections} id="submodules" title="Submodules" icon={Package} count={submodules.length} add={{ label: "Add a submodule", run: onAddSubmodule, disabled: busy }} />
          {sections.isOpen("submodules") && (
            <ul>
              {submodules.map((s) => (
                <li key={s.path}>
                  <SideItem menu={{ label: "Submodule actions", open: (x, y) => onSubmoduleMenu(s, x, y) }}>
                  <button
                    className="side-row"
                    style={{ paddingLeft: 28 }}
                    title={`${s.path}: ${STATE_HINT[s.state] || "up to date"}`}
                    onDoubleClick={() => (s.state === "uninitialized" ? onUpdateSubmodules(s.path) : onOpen(s.path))}
                  >
                    <FolderGit2 size={13} className="side-icon" />
                    <span className="side-label">{s.path}</span>
                    {s.state !== "clean" && <span className={`side-state state-${s.state}`}>{s.state === "uninitialized" ? "not downloaded" : s.state}</span>}
                  </button>
                  </SideItem>
                </li>
              ))}
              <li className="side-note">
                <button className="link-btn" disabled={busy} onClick={() => onUpdateSubmodules(null)}>
                  <RefreshCw size={12} /> Update all submodules
                </button>
              </li>
            </ul>
          )}
        </section>
      )}
      {flow?.initialized && sections.shows("flow") && (
        <section id="side-sec-flow" className={sectionClass("flow")}>
          <SideHead sections={sections} id="flow" title="Gitflow" icon={GitMerge} count={flow.features.length + flow.releases.length + flow.hotfixes.length} />
          {sections.isOpen("flow") && (
            <ul>
              {flowGroups.map((g) => (
                <li key={g.kind} className="flow-group">
                  <div className="flow-head">
                    <span>{g.title}</span>
                    <IconButton icon={Plus} label={`Start a ${g.kind}`} size="sm" disabled={busy} onClick={() => onFlowStart(g.kind)} />
                  </div>
                  {g.names.map((n) => {
                    const here = flow.current?.kind === g.kind && flow.current.name === n;
                    return (
                      <SideItem key={n} className={here ? "head" : undefined} menu={{ label: `Actions for ${g.kind} ${n}`, open: (x, y) => onFlowMenu(g.kind, n, x, y) }}>
                        {here && <Check size={12} strokeWidth={3} className="side-check" aria-label="Checked out" />}
                        <button
                          className={here ? "side-row head" : "side-row"}
                          style={{ paddingLeft: 28 }}
                          title={flow.config[g.kind] + n}
                          onClick={() => onJumpToBranch(flow.config[g.kind] + n)}
                          onDoubleClick={() => !here && onCheckoutBranch(flow.config[g.kind] + n)}
                        >
                          <GitMerge size={13} className="side-icon" />
                          <span className="side-label">{n}</span>
                        </button>
                      </SideItem>
                    );
                  })}
                  {g.names.length === 0 && <div className="side-note">None</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {worktrees.length > 0 && sections.shows("worktrees") && (
        <section id="side-sec-worktrees" className={sectionClass("worktrees")}>
          <SideHead sections={sections} id="worktrees" title="Worktrees" icon={TreePine} count={worktrees.length} add={{ label: "New worktree", run: onNewWorktree, disabled: busy }} />
          {sections.isOpen("worktrees") && (
            <ul>
              {worktrees.map((w) => (
                <li key={w.path}>
                  <SideItem menu={{ label: "Worktree actions", open: (x, y) => onWorktreeMenu(w, x, y) }}>
                    <button
                      className="side-row"
                      style={{ paddingLeft: 28 }}
                      title={`Working directory: ${w.path}`}
                      onClick={() => onJump(w.head)}
                      onDoubleClick={() => !w.is_main && onOpen(w.path)}
                    >
                      <TreePine size={13} className="side-icon" />
                      <span className="side-label">{w.branch ?? `detached ${w.head.slice(0, 7)}`}</span>
                      {w.is_main && <span className="side-state">main</span>}
                      {w.locked && <span className="side-state">locked</span>}
                    </button>
                  </SideItem>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {showLfs && sections.shows("lfs") && (
        <section id="side-sec-lfs" className={sectionClass("lfs")}>
          <SideHead sections={sections} id="lfs" title="Git LFS" icon={FileStack} count={lfs.patterns.length} />
          {sections.isOpen("lfs") && (
            <ul>
              {lfs.patterns.map((p) => (
                <li key={p} className="side-note selectable">
                  {p}
                </li>
              ))}
              {lfs.patterns.length === 0 && <li className="side-note">Nothing is stored through LFS yet</li>}
              {lfs.installed ? (
                <li className="side-note">
                  <form
                    className="lfs-add"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!pattern.trim()) return;
                      onTrackLfs(pattern.trim());
                      setPattern("");
                    }}
                  >
                    <input className="input" aria-label="Pattern to track with LFS" placeholder="*.psd" value={pattern} onChange={(e) => setPattern(e.target.value)} />
                    <IconButton icon={RefreshCw} label="Track pattern" type="submit" size="sm" disabled={busy || !pattern.trim()} />
                  </form>
                </li>
              ) : (
                <li className="side-note">Git LFS is not installed on this computer</li>
              )}
            </ul>
          )}
        </section>
      )}
      {sections.menu}
    </>
  );
}

export { lfsTrack };
