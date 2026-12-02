import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Eye,
  EyeOff,
  Folder,
  GitBranch,
  Archive,
  CircleDot,
  GitFork,
  GitPullRequest,
  Plus,
  Search,
  Tag,
  TriangleAlert,
  X,
} from "lucide-react";
import type { CiState, HostingInfo, Issue, PullRequest, RefInfo, StashEntry } from "./ipc";
import { relativeTime } from "./lib/format";
import { fuzzyMatch } from "./lib/fuzzy";
import { usePref } from "./lib/prefs";
import { repoKey } from "./settings/keys";
import { type RefNode, buildRefTree } from "./lib/refTree";
import { EmptyState, IconButton, Tooltip } from "./ui";

interface Props {
  /** Path of the open repository: which sections are open is remembered per repository. */
  repoPath: string;
  /** Icon-rail mode: a narrow strip of section icons with their counts. */
  rail?: boolean;
  /** Asks the owner to switch rail mode on (collapse button) or off (rail icon or expand button). */
  onRailChange?: (rail: boolean) => void;
  refs: RefInfo[];
  stashes: StashEntry[];
  /** Refs left out of the graph, and refs the graph is limited to. */
  hidden: ReadonlySet<string>;
  solo: ReadonlySet<string>;
  /** Pull requests and issues of the repository's hosting provider (empty without one). */
  hosting: HostingInfo | null;
  pulls: PullRequest[];
  issues: Issue[];
  ci: Record<string, CiState>;
  hostingError: string | null;
  onPrMenu: (pr: PullRequest, x: number, y: number) => void;
  /** Opens the dialog that forks this repository on its host. */
  onFork: () => void;
  onOpenIssue: (issue: Issue) => void;
  onStashMenu: (entry: StashEntry, x: number, y: number) => void;
  /** Submodules, worktrees and LFS, rendered below the stashes. */
  extras?: React.ReactNode;
  busy: boolean;
  onJump: (target: string) => void;
  onCheckout: (ref: RefInfo) => void;
  onCreateBranch: (name: string) => void;
  onMenu: (ref: RefInfo, x: number, y: number) => void;
}

const SECTIONS: { kind: RefInfo["kind"]; id: string; title: string; icon: typeof GitBranch }[] = [
  { kind: "branch", id: "local", title: "Local", icon: GitBranch },
  { kind: "remote", id: "remote", title: "Remote", icon: Cloud },
  { kind: "tag", id: "tags", title: "Tags", icon: Tag },
];

function Highlight({ text, positions }: { text: string; positions: number[] }) {
  if (positions.length === 0) return <>{text}</>;
  const at = new Set(positions);
  const parts: React.ReactNode[] = [];
  let run = "";
  let marked = false;
  const flush = (key: number) => {
    if (run) parts.push(marked ? <mark key={key}>{run}</mark> : run);
    run = "";
  };
  [...text].forEach((ch, i) => {
    const m = at.has(i);
    if (m !== marked) {
      flush(i);
      marked = m;
    }
    run += ch;
  });
  flush(text.length);
  return <>{parts}</>;
}

/** Sections that start open; every other one starts collapsed. */
const OPEN_BY_DEFAULT = new Set(["local"]);

export function Sidebar({ repoPath, rail = false, onRailChange, refs, stashes, hidden, solo, hosting, pulls, issues, ci, hostingError, onPrMenu, onFork, onOpenIssue, onStashMenu, extras, busy, onJump, onCheckout, onCreateBranch, onMenu }: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [filter, setFilter] = useState("");
  const [collapsed, setCollapsed] = usePref<Record<string, boolean>>("sidebar.collapsed", {});
  const [openSections, setOpenSections] = usePref<Record<string, boolean>>(repoKey(repoPath, "sidebarOpen"), {});
  const [reveal, setReveal] = useState<string | null>(null);
  const isOpen = (id: string) => openSections[id] ?? OPEN_BY_DEFAULT.has(id);
  const toggleSection = (id: string) => setOpenSections((o) => ({ ...o, [id]: !(o[id] ?? OPEN_BY_DEFAULT.has(id)) }));
  const pickFromRail = (id: string) => {
    setOpenSections((o) => ({ ...o, [id]: true }));
    setReveal(id);
    onRailChange?.(false);
  };
  // After leaving the rail, bring the picked section into view once it is rendered.
  useEffect(() => {
    if (!reveal || rail) return;
    document.getElementById(`side-sec-${reveal}`)?.scrollIntoView({ block: "start" });
    setReveal(null);
  }, [reveal, rail]);

  const submit = () => {
    const n = name.trim();
    if (!n) return;
    onCreateBranch(n);
    setName("");
    setCreating(false);
  };

  const toggle = (id: string) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));
  const filtering = filter.trim().length > 0;

  const shown = refs.filter((r) => r.kind !== "tag");
  const viewing = solo.size > 0 ? shown.filter((r) => solo.has(r.name)).length : shown.filter((r) => !hidden.has(r.name)).length;
  const count = (kind: RefInfo["kind"]) => refs.filter((r) => r.kind === kind).length;
  const railItems: { id: string; title: string; icon: typeof GitBranch; n: number }[] = [
    ...SECTIONS.map((s) => ({ id: s.id, title: s.title, icon: s.icon, n: count(s.kind) })).filter((s) => s.n > 0),
    ...(hosting
      ? [
          { id: "pulls", title: hosting.kind === "git_lab" ? "Merge requests" : "Pull requests", icon: GitPullRequest, n: pulls.length },
          { id: "issues", title: "Issues", icon: CircleDot, n: issues.length },
        ]
      : []),
    ...(stashes.length > 0 ? [{ id: "stashes", title: "Stashes", icon: Archive, n: stashes.length }] : []),
  ];

  if (rail) {
    return (
      <nav className="sidebar sidebar-rail" aria-label="References">
        <button className="rail-collapse" aria-label="Expand the sidebar" title="Expand the sidebar" onClick={() => onRailChange?.(false)}>
          <ChevronRight size={14} />
        </button>
        {railItems.map(({ id, title, icon: Icon, n }) => (
          <button key={id} className="rail-item" aria-label={`${title}, ${n}`} title={`${title} (${n})`} onClick={() => pickFromRail(id)}>
            <Icon size={16} />
            <span className="rail-count">{n}</span>
          </button>
        ))}
        {extras && <div className="rail-extras">{extras}</div>}
      </nav>
    );
  }

  return (
    <nav className="sidebar" aria-label="References">
      <div className="sidebar-viewing">
        <span>Viewing {viewing}</span>
        {onRailChange && (
          <button className="rail-collapse" aria-label="Collapse the sidebar to icons" title="Collapse the sidebar to icons" onClick={() => onRailChange(true)}>
            <ChevronLeft size={14} />
          </button>
        )}
      </div>
      <div className="sidebar-tools">
        <div className="input-wrap has-icon">
          <Search size={14} />
          <input
            className="input"
            value={filter}
            placeholder="Filter branches and tags"
            aria-label="Filter references"
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setFilter("")}
          />
        </div>
        <IconButton icon={Plus} label="New branch" disabled={busy} onClick={() => setCreating(true)} />
      </div>

      {creating && (
        <form
          className="sidebar-create"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            autoFocus
            className="input"
            value={name}
            placeholder="new-branch-name"
            aria-label="New branch name"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
            onBlur={() => !name.trim() && setCreating(false)}
          />
          <IconButton icon={Check} label="Create and check out" type="submit" size="sm" disabled={!name.trim()} />
        </form>
      )}

      <div className="sidebar-scroll">
        {refs.length === 0 && <EmptyState icon={GitBranch} title="No references" hint="Branches and tags appear here." />}
        {SECTIONS.map(({ kind, id, title, icon: Icon }) => {
          const all = refs.filter((r) => r.kind === kind);
          if (all.length === 0) return null;
          const matches = filtering
            ? all
                .map((r) => ({ r, m: fuzzyMatch(filter, r.name) }))
                .filter((x): x is { r: RefInfo; m: NonNullable<typeof x.m> } => x.m !== null)
                .sort((a, b) => b.m.score - a.m.score)
            : [];
          if (filtering && matches.length === 0) return null;
          const open = filtering || isOpen(id);
          return (
            <section key={id} id={`side-sec-${id}`} className="side-section">
              <button className="side-head" aria-expanded={open} onClick={() => toggleSection(id)}>
                {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <Icon size={14} />
                <span>{title}</span>
                <span className="side-count">{filtering ? matches.length : all.length}</span>
              </button>
              {open &&
                (filtering ? (
                  <ul>
                    {matches.map(({ r, m }) => (
                      <RefRow
                        key={r.name}
                        state={hidden.has(r.name) ? "hidden" : solo.has(r.name) ? "solo" : undefined}
                        info={r}
                        label={<Highlight text={r.name} positions={m.positions} />}
                        depth={0}
                        onJump={onJump}
                        onCheckout={onCheckout}
                        onMenu={onMenu}
                      />
                    ))}
                  </ul>
                ) : (
                  <Tree
                    nodes={buildRefTree(all)}
                    hidden={hidden}
                    solo={solo}
                    depth={0}
                    sectionId={id}
                    collapsed={collapsed}
                    toggle={toggle}
                    onJump={onJump}
                    onCheckout={onCheckout}
                    onMenu={onMenu}
                  />
                ))}
            </section>
          );
        })}
        {hosting && !filtering && (
          <>
            <section id="side-sec-pulls" className="side-section">
              <button className="side-head" aria-expanded={isOpen("pulls")} onClick={() => toggleSection("pulls")}>
                {isOpen("pulls") ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <GitPullRequest size={14} />
                <span>{hosting.kind === "git_lab" ? "Merge requests" : "Pull requests"}</span>
                <span className="side-count">{pulls.length}</span>
              </button>
              {isOpen("pulls") && (
                <ul>
                  {hostingError && <li className="side-note">{hostingError}</li>}
                  {!hostingError && pulls.length === 0 && <li className="side-note">None open</li>}
                  {pulls.map((p) => (
                    <li key={p.number}>
                      <button
                        className="side-row"
                        style={{ paddingLeft: 28 }}
                        title={`#${p.number} ${p.title} — ${p.source_branch} → ${p.target_branch} by ${p.author}`}
                        onClick={(e) => onPrMenu(p, e.clientX, e.clientY)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          onPrMenu(p, e.clientX, e.clientY);
                        }}
                      >
                        <span className={`ci-dot ci-${ci[p.head_sha] ?? "none"}`} aria-label={`Checks: ${ci[p.head_sha] ?? "none"}`} />
                        <span className="side-label">
                          {p.draft && <em>Draft · </em>}
                          {p.title}
                        </span>
                        <span className="side-count">#{p.number}</span>
                      </button>
                    </li>
                  ))}
                  <li className="side-note">
                    <button className="link-btn" onClick={onFork}>
                      <GitFork size={12} /> Fork this repository…
                    </button>
                  </li>
                </ul>
              )}
            </section>
            <section id="side-sec-issues" className="side-section">
              <button className="side-head" aria-expanded={isOpen("issues")} onClick={() => toggleSection("issues")}>
                {isOpen("issues") ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <CircleDot size={14} />
                <span>Issues</span>
                <span className="side-count">{issues.length}</span>
              </button>
              {isOpen("issues") && (
                <ul>
                  {issues.length === 0 && !hostingError && <li className="side-note">None open</li>}
                  {issues.map((i) => (
                    <li key={i.number}>
                      <button className="side-row" style={{ paddingLeft: 28 }} title={`#${i.number} by ${i.author}`} onClick={() => onOpenIssue(i)}>
                        <span className="side-label">{i.title}</span>
                        <span className="side-count">#{i.number}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        {stashes.length > 0 && !filtering && (
          <section id="side-sec-stashes" className="side-section">
            <button className="side-head" aria-expanded={isOpen("stashes")} onClick={() => toggleSection("stashes")}>
              {isOpen("stashes") ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Archive size={14} />
              <span>Stashes</span>
              <span className="side-count">{stashes.length}</span>
            </button>
            {isOpen("stashes") && (
              <ul>
                {stashes.map((s) => (
                  <li key={s.index}>
                    <button
                      className="side-row"
                      style={{ paddingLeft: 28 }}
                      title="Right-click to apply, pop or drop"
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onStashMenu(s, e.clientX, e.clientY);
                      }}
                      onDoubleClick={(e) => onStashMenu(s, e.clientX, e.clientY)}
                    >
                      <Archive size={13} className="side-icon" />
                      <span className="side-label">{s.message.replace(/^(WIP on|On) [^:]+: /, "")}</span>
                      <span className="side-count">{relativeTime(s.time)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {!filtering && extras}
        {filtering && !SECTIONS.some((s) => refs.some((r) => r.kind === s.kind && fuzzyMatch(filter, r.name))) && (
          <EmptyState icon={Search} title="No matches" hint={`Nothing is named like “${filter.trim()}”.`}>
            <button className="link-btn" onClick={() => setFilter("")}>
              <X size={12} /> Clear filter
            </button>
          </EmptyState>
        )}
      </div>
    </nav>
  );
}

interface TreeProps {
  nodes: RefNode<RefInfo>[];
  hidden: ReadonlySet<string>;
  solo: ReadonlySet<string>;
  depth: number;
  sectionId: string;
  collapsed: Record<string, boolean>;
  toggle: (id: string) => void;
  onJump: Props["onJump"];
  onCheckout: Props["onCheckout"];
  onMenu: Props["onMenu"];
}

function Tree({ nodes, hidden, solo, depth, sectionId, collapsed, toggle, ...rest }: TreeProps) {
  return (
    <ul>
      {nodes.map((n) => {
        if (n.type === "leaf") {
          const state = hidden.has(n.name) ? "hidden" : solo.has(n.name) ? "solo" : undefined;
          return <RefRow key={n.name} info={n.item} label={n.label} depth={depth} state={state} {...rest} />;
        }
        const id = `${sectionId}:${n.path}`;
        const open = !collapsed[id];
        return (
          <li key={id}>
            <button
              className="side-row side-folder"
              style={{ paddingLeft: 10 + depth * 14 }}
              aria-expanded={open}
              onClick={() => toggle(id)}
            >
              {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <Folder size={13} />
              <span className="side-label">{n.label}</span>
              <span className="side-count">{n.count}</span>
            </button>
            {open && (
              <Tree nodes={n.children} hidden={hidden} solo={solo} depth={depth + 1} sectionId={sectionId} collapsed={collapsed} toggle={toggle} {...rest} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** How the graph treats a ref: left out ("hidden") or the only one shown ("solo"). */
interface RowProps {
  state?: "hidden" | "solo";
  info: RefInfo;
  label: React.ReactNode;
  depth: number;
  onJump: Props["onJump"];
  onCheckout: Props["onCheckout"];
  onMenu: Props["onMenu"];
}

function RefRow({ state, info, label, depth, onJump, onCheckout, onMenu }: RowProps) {
  const Icon = info.kind === "tag" ? Tag : info.kind === "remote" ? Cloud : GitBranch;
  const hint =
    info.kind === "tag" ? info.name : `${info.name} — double-click to check out, right-click for more`;
  return (
    <li>
      <Tooltip label={hint} side="top">
        <button
          className={`side-row${info.is_head ? " head" : ""}${state === "hidden" ? " hidden-ref" : ""}`}
          style={{ paddingLeft: 10 + depth * 14 + 18 }}
          onClick={() => onJump(info.target)}
          onDoubleClick={() => info.kind !== "tag" && onCheckout(info)}
          onContextMenu={(e) => {
            e.preventDefault();
            onMenu(info, e.clientX, e.clientY);
          }}
        >
          <Icon size={13} className="side-icon" />
          <span className="side-label">{label}</span>
          {state === "hidden" && <EyeOff size={12} className="side-icon" aria-label="Hidden in the graph" />}
          {state === "solo" && <Eye size={12} className="side-check" aria-label="Shown alone in the graph" />}
          {info.gone && (
            <span className="side-gone" title="The upstream branch no longer exists on the remote">
              <TriangleAlert size={12} /> gone
            </span>
          )}
          {info.ahead > 0 && (
            <span className="side-ab ahead" title={`${info.ahead} commit(s) to push`}>
              <ArrowUp size={11} />
              {info.ahead}
            </span>
          )}
          {info.behind > 0 && (
            <span className="side-ab behind" title={`${info.behind} commit(s) to pull`}>
              <ArrowDown size={11} />
              {info.behind}
            </span>
          )}
          {info.is_head && <Check size={13} className="side-check" aria-label="Checked out" />}
        </button>
      </Tooltip>
    </li>
  );
}
