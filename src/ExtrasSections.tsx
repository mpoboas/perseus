import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, ChevronRight, FileStack, FolderGit2, TreePine, GitMerge, Package, Plus, RefreshCw, Trash2 } from "lucide-react";
import { type FlowKind, type FlowStatus, type LfsStatus, type Submodule, type Worktree, flowStatus, lfsStatus, lfsTrack, listSubmodules, listWorktrees } from "./ipc";
import { usePref } from "./lib/prefs";
import { repoKey } from "./settings/keys";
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
  onFlowFinish: (kind: FlowKind, name: string) => void;
  onRemoveWorktree: (w: Worktree) => void;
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

export function ExtrasSections({ repoId, repoPath, rail = false, onLeaveRail, version, busy, onOpen, onUpdateSubmodules, onAddSubmodule, onFlowStart, onFlowFinish, onRemoveWorktree, onTrackLfs }: Props) {
  const [submodules, setSubmodules] = useState<Submodule[]>([]);
  const [worktrees, setWorktrees] = useState<Worktree[]>([]);
  const [lfs, setLfs] = useState<LfsStatus | null>(null);
  const [flow, setFlow] = useState<FlowStatus | null>(null);
  const [pattern, setPattern] = useState("");
  const [open, setOpen] = usePref<Record<string, boolean>>(repoKey(repoPath, "sidebarOpen"), {});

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

  const toggle = useCallback((id: string) => setOpen((o) => ({ ...o, [id]: !o[id] })), [setOpen]);
  const head = (id: string, icon: React.ReactNode, title: string, count: number) => (
    <button className="side-head" aria-expanded={!!open[id]} onClick={() => toggle(id)}>
      {open[id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      {icon}
      <span>{title}</span>
      <span className="side-count">{count}</span>
    </button>
  );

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
      { id: "worktrees", title: "Worktrees", icon: TreePine, n: worktrees.length, show: worktrees.length > 1 },
      { id: "lfs", title: "Git LFS", icon: FileStack, n: lfs?.patterns.length ?? 0, show: showLfs },
    ];
    return (
      <>
        {items
          .filter((i) => i.show)
          .map(({ id, title, icon: Icon, n }) => (
            <button
              key={id}
              className="rail-item"
              aria-label={`${title}, ${n}`}
              title={`${title} (${n})`}
              onClick={() => {
                setOpen((o) => ({ ...o, [id]: true }));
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
      {submodules.length > 0 && (
        <section id="side-sec-submodules" className="side-section">
          {head("submodules", <Package size={16} />, "Submodules", submodules.length)}
          {open.submodules && (
            <ul>
              {submodules.map((s) => (
                <li key={s.path}>
                  <button
                    className="side-row"
                    style={{ paddingLeft: 28 }}
                    title={`${s.path} — ${STATE_HINT[s.state] || "up to date"}. Double-click to open.`}
                    disabled={s.state === "uninitialized"}
                    onDoubleClick={() => onOpen(s.path)}
                  >
                    <FolderGit2 size={13} className="side-icon" />
                    <span className="side-label">{s.path}</span>
                    {s.state !== "clean" && <span className={`side-state state-${s.state}`}>{s.state === "uninitialized" ? "not downloaded" : s.state}</span>}
                  </button>
                </li>
              ))}
              <li className="side-note">
                <button className="link-btn" disabled={busy} onClick={() => onUpdateSubmodules(null)}>
                  <RefreshCw size={12} /> Update all submodules
                </button>
              </li>
              <li className="side-note">
                <button className="link-btn" disabled={busy} onClick={onAddSubmodule}>
                  <Package size={12} /> Add a submodule…
                </button>
              </li>
            </ul>
          )}
        </section>
      )}
      {flow?.initialized && (
        <section id="side-sec-flow" className="side-section">
          {head("flow", <GitMerge size={16} />, "Gitflow", flow.features.length + flow.releases.length + flow.hotfixes.length)}
          {open.flow && (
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
                      <div key={n} className="side-row-wrap">
                        <span className="side-row flow-name" style={{ paddingLeft: 28 }} title={here ? "Checked out" : undefined}>
                          {here ? <Check size={13} className="side-icon" /> : <GitMerge size={13} className="side-icon" />}
                          <span className="side-label">{n}</span>
                        </span>
                        <IconButton icon={GitMerge} label={`Finish ${g.kind} ${n}`} size="sm" className="row-action" disabled={busy} onClick={() => onFlowFinish(g.kind, n)} />
                      </div>
                    );
                  })}
                  {g.names.length === 0 && <div className="side-note">None</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {worktrees.length > 1 && (
        <section id="side-sec-worktrees" className="side-section">
          {head("worktrees", <TreePine size={16} />, "Worktrees", worktrees.length)}
          {open.worktrees && (
            <ul>
              {worktrees.map((w) => (
                <li key={w.path} className="side-row-wrap">
                  <button
                    className="side-row"
                    style={{ paddingLeft: 28 }}
                    title={`${w.path}${w.is_main ? " (this repository)" : " — double-click to open"}`}
                    disabled={w.is_main}
                    onDoubleClick={() => onOpen(w.path)}
                  >
                    <TreePine size={13} className="side-icon" />
                    <span className="side-label">{w.branch ?? `detached ${w.head.slice(0, 7)}`}</span>
                    {w.locked && <span className="side-state">locked</span>}
                  </button>
                  {!w.is_main && (
                    <IconButton icon={Trash2} label={`Remove worktree ${w.branch ?? w.path}`} size="sm" className="row-action" disabled={busy} onClick={() => onRemoveWorktree(w)} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {showLfs && (
        <section id="side-sec-lfs" className="side-section">
          {head("lfs", <FileStack size={16} />, "Git LFS", lfs.patterns.length)}
          {open.lfs && (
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
    </>
  );
}

export { lfsTrack };
