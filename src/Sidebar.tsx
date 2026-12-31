import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Folder,
  GitBranch,
  Archive,
  CircleDot,
  GitFork,
  GitPullRequest,
  Laptop,
  Search,
  Tag,
  TriangleAlert,
  X,
} from "lucide-react";
import type { CiState, HostingInfo, Issue, PullRequest, RefInfo, RemoteInfo, StashEntry } from "./ipc";
import { relativeTime } from "./lib/format";
import { fuzzyMatch } from "./lib/fuzzy";
import { usePref } from "./lib/prefs";
import { type RefFolder, type RefNode, buildRefTree } from "./lib/refTree";
import { SideHead, SideItem, useSections } from "./SideParts";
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
  /** Shows or hides refs in the graph (the eye beside each row). */
  onShowRefs: (names: string[], visible: boolean) => void;
  remotes: RemoteInfo[];
  onAddRemote: () => void;
  onRemoteMenu: (remote: string, x: number, y: number) => void;
  /** Opens the pull request dialog for the checked-out branch; absent when there is none. */
  onCreatePr?: () => void;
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
  onIssueMenu: (issue: Issue, x: number, y: number) => void;
  /** Opens a stash to see what it holds. */
  onOpenStash: (entry: StashEntry) => void;
  /** The stash being looked at. */
  activeStash: string | null;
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
  { kind: "branch", id: "local", title: "Local", icon: Laptop },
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

/** Every ref below a folder. */
const leafNames = (f: RefFolder<RefInfo>): string[] =>
  f.children.flatMap((c) => (c.type === "leaf" ? [c.name] : leafNames(c)));

export function Sidebar({ repoPath, rail = false, onRailChange, refs, stashes, hidden, solo, onShowRefs, remotes, onAddRemote, onRemoteMenu, onCreatePr, hosting, pulls, issues, ci, hostingError, onPrMenu, onFork, onOpenIssue, onIssueMenu, onOpenStash, activeStash, onStashMenu, extras, busy, onJump, onCheckout, onCreateBranch, onMenu }: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [filter, setFilter] = useState("");
  const [collapsed, setCollapsed] = usePref<Record<string, boolean>>("sidebar.collapsed", {});
  const sections = useSections(repoPath);
  const [reveal, setReveal] = useState<string | null>(null);
  const isOpen = sections.isOpen;
  const pickFromRail = (id: string) => {
    sections.open(id);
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

  const isVisible = (name: string) => (solo.size > 0 ? solo.has(name) : !hidden.has(name));
  const shown = refs.filter((r) => r.kind !== "tag");
  const viewing = shown.filter((r) => isVisible(r.name)).length;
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
  ].filter((i) => sections.shows(i.id));

  if (rail) {
    return (
      <nav className="sidebar sidebar-rail" aria-label="References">
        <button className="rail-collapse" aria-label="Expand the sidebar" title="Expand the sidebar" onClick={() => onRailChange?.(false)}>
          <ChevronRight size={14} strokeWidth={3} />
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

  const refSection = ({ kind, id, title, icon: Icon }: (typeof SECTIONS)[number]) => {
    const all = refs.filter((r) => r.kind === kind);
    // Remotes stay reachable (and can be added) before anything was fetched.
    if (all.length === 0 && (filtering || kind === "tag")) return null;
    if (!sections.shows(id)) return null;
    const matches = filtering
      ? all
          .map((r) => ({ r, m: fuzzyMatch(filter, r.name) }))
          .filter((x): x is { r: RefInfo; m: NonNullable<typeof x.m> } => x.m !== null)
          .sort((a, b) => b.m.score - a.m.score)
      : [];
    if (filtering && matches.length === 0) return null;
    const open = filtering || isOpen(id);
    return (
      <section key={id} id={`side-sec-${id}`} className={open ? "side-section open" : "side-section"}>
        <SideHead
          sections={sections}
          id={id}
          title={title}
          icon={Icon}
          count={filtering ? matches.length : all.length}
          forceOpen={filtering}
          add={
            kind === "branch"
              ? { label: "New branch", run: () => setCreating(true), disabled: busy }
              : kind === "remote"
                ? { label: "Add a remote", run: onAddRemote, disabled: busy }
                : undefined
          }
          menuExtra={[
            { id: "hide-all", label: "Hide all in the graph", run: () => onShowRefs(all.map((r) => r.name), false) },
            { id: "show-all", label: "Show all in the graph", run: () => onShowRefs(all.map((r) => r.name), true) },
          ]}
        />
        {open &&
          (filtering ? (
            <ul>
              {matches.map(({ r, m }) => (
                <RefRow
                  key={r.name}
                  visible={isVisible(r.name)}
                  solo={solo.has(r.name)}
                  onShowRefs={onShowRefs}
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
              nodes={kind === "remote" ? withRemotes(buildRefTree(all), remotes) : buildRefTree(all)}
              isVisible={isVisible}
              solo={solo}
              onShowRefs={onShowRefs}
              onRemoteMenu={kind === "remote" ? onRemoteMenu : undefined}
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
  };

  return (
    <nav className="sidebar" aria-label="References">
      <div className="sidebar-viewing">
        {onRailChange && (
          <button className="rail-collapse" aria-label="Collapse the sidebar to icons" title="Collapse the sidebar to icons" onClick={() => onRailChange(true)}>
            <ChevronLeft size={14} strokeWidth={3} />
          </button>
        )}
        <span>
          Viewing <strong>{viewing}</strong>
        </span>
      </div>
      <div className="sidebar-tools">
        <input
          className="input"
          value={filter}
          placeholder="Filter branches and tags"
          aria-label="Filter references"
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setFilter("")}
        />
        <Search size={15} />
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
        {SECTIONS.filter((x) => x.kind !== "tag").map(refSection)}
        {hosting && !filtering && (
          <>
            {sections.shows("pulls") && (<section id="side-sec-pulls" className={isOpen("pulls") ? "side-section open" : "side-section"}>
              <SideHead
                sections={sections}
                id="pulls"
                title={hosting.kind === "git_lab" ? "Merge requests" : "Pull requests"}
                icon={GitPullRequest}
                count={pulls.length}
                add={onCreatePr && { label: hosting.kind === "git_lab" ? "Create a merge request" : "Create a pull request", run: onCreatePr, disabled: busy }}
              />
              {isOpen("pulls") && (
                <ul>
                  {hostingError && <li className="side-note">{hostingError}</li>}
                  {!hostingError && pulls.length === 0 && <li className="side-note">None open</li>}
                  {pulls.map((p) => (
                    <li key={p.number}>
                      <SideItem menu={{ label: "Pull request actions", open: (x, y) => onPrMenu(p, x, y) }}>
                      <button
                        className="side-row"
                        style={{ paddingLeft: 28 }}
                        title={`#${p.number} ${p.title} — ${p.source_branch} → ${p.target_branch} by ${p.author}`}
                        onClick={(e) => onPrMenu(p, e.clientX, e.clientY)}
                      >
                        <span className={`ci-dot ci-${ci[p.head_sha] ?? "none"}`} aria-label={`Checks: ${ci[p.head_sha] ?? "none"}`} />
                        <span className="side-label">
                          {p.draft && <em>Draft · </em>}
                          {p.title}
                        </span>
                        <span className="side-count">#{p.number}</span>
                      </button>
                      </SideItem>
                    </li>
                  ))}
                  <li className="side-note">
                    <button className="link-btn" onClick={onFork}>
                      <GitFork size={12} /> Fork this repository…
                    </button>
                  </li>
                </ul>
              )}
            </section>)}
            {sections.shows("issues") && (<section id="side-sec-issues" className={isOpen("issues") ? "side-section open" : "side-section"}>
              <SideHead sections={sections} id="issues" title="Issues" icon={CircleDot} count={issues.length} />
              {isOpen("issues") && (
                <ul>
                  {issues.length === 0 && !hostingError && <li className="side-note">None open</li>}
                  {issues.map((i) => (
                    <li key={i.number}>
                      <SideItem menu={{ label: "Issue actions", open: (x, y) => onIssueMenu(i, x, y) }}>
                        <button className="side-row" style={{ paddingLeft: 28 }} title={`#${i.number} ${i.title}, opened by ${i.author}`} onClick={() => onOpenIssue(i)}>
                          <span className="side-label">{i.title}</span>
                          <span className="side-count">#{i.number}</span>
                        </button>
                      </SideItem>
                    </li>
                  ))}
                </ul>
              )}
            </section>)}
          </>
        )}
        {stashes.length > 0 && !filtering && sections.shows("stashes") && (
          <section id="side-sec-stashes" className={isOpen("stashes") ? "side-section open" : "side-section"}>
            <SideHead sections={sections} id="stashes" title="Stashes" icon={Archive} count={stashes.length} />
            {isOpen("stashes") && (
              <ul>
                {stashes.map((s) => (
                  <li key={s.index}>
                    <SideItem menu={{ label: "Stash actions", open: (x, y) => onStashMenu(s, x, y) }}>
                    <button
                      className={activeStash === s.oid ? "side-row current" : "side-row"}
                      style={{ paddingLeft: 28 }}
                      title={s.message}
                      onClick={() => onOpenStash(s)}
                    >
                      <Archive size={13} className="side-icon" />
                      <span className="side-label">{s.message.replace(/^(WIP on|On) [^:]+: /, "")}</span>
                      <span className="side-count">{relativeTime(s.time)}</span>
                    </button>
                    </SideItem>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {!filtering && extras}
        {SECTIONS.filter((x) => x.kind === "tag").map(refSection)}
        {filtering && !SECTIONS.some((s) => refs.some((r) => r.kind === s.kind && fuzzyMatch(filter, r.name))) && (
          <EmptyState icon={Search} title="No matches" hint={`Nothing is named like “${filter.trim()}”.`}>
            <button className="link-btn" onClick={() => setFilter("")}>
              <X size={12} /> Clear filter
            </button>
          </EmptyState>
        )}
      </div>
      {sections.menu}
    </nav>
  );
}

/** The remote-tracking tree, plus the remotes nothing was fetched from yet. */
function withRemotes(nodes: RefNode<RefInfo>[], remotes: RemoteInfo[]): RefNode<RefInfo>[] {
  const have = new Set(nodes.flatMap((n) => (n.type === "folder" ? [n.path] : [])));
  const empty = remotes
    .filter((r) => !have.has(r.name))
    .map((r): RefNode<RefInfo> => ({ type: "folder", label: r.name, path: r.name, children: [], count: 0 }));
  return [...nodes, ...empty];
}

interface TreeProps {
  nodes: RefNode<RefInfo>[];
  isVisible: (name: string) => boolean;
  solo: ReadonlySet<string>;
  onShowRefs: Props["onShowRefs"];
  /** Set in the Remote section, whose outermost folders are the remotes themselves. */
  onRemoteMenu?: Props["onRemoteMenu"];
  depth: number;
  sectionId: string;
  collapsed: Record<string, boolean>;
  toggle: (id: string) => void;
  onJump: Props["onJump"];
  onCheckout: Props["onCheckout"];
  onMenu: Props["onMenu"];
}

function Tree({ nodes, isVisible, solo, onRemoteMenu, depth, sectionId, collapsed, toggle, ...rest }: TreeProps) {
  return (
    <ul>
      {nodes.map((n) => {
        if (n.type === "leaf") {
          return <RefRow key={n.name} info={n.item} label={n.label} depth={depth} visible={isVisible(n.name)} solo={solo.has(n.name)} {...rest} />;
        }
        const id = `${sectionId}:${n.path}`;
        const open = !collapsed[id];
        const names = leafNames(n);
        const visible = names.length === 0 || names.some(isVisible);
        const Icon = onRemoteMenu ? Cloud : Folder;
        return (
          <li key={id}>
            <SideItem
              eye={names.length > 0 ? { visible, name: n.path, onChange: (v) => rest.onShowRefs(names, v) } : undefined}
              menu={onRemoteMenu && { label: "Remote actions", open: (x, y) => onRemoteMenu(n.path, x, y) }}
            >
              <button
                className={`side-row side-folder${visible ? "" : " hidden-ref"}`}
                style={{ paddingLeft: 24 + depth * 14 }}
                aria-expanded={open}
                title={n.path}
                onClick={() => toggle(id)}
              >
                {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <Icon size={13} />
                <span className="side-label">{n.label}</span>
                <span className="side-count">{n.count}</span>
              </button>
            </SideItem>
            {open && (
              <Tree nodes={n.children} isVisible={isVisible} solo={solo} depth={depth + 1} sectionId={sectionId} collapsed={collapsed} toggle={toggle} {...rest} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface RowProps {
  /** Whether the graph shows this ref, and whether it was picked to show alone. */
  visible: boolean;
  solo: boolean;
  onShowRefs: Props["onShowRefs"];
  info: RefInfo;
  label: React.ReactNode;
  depth: number;
  onJump: Props["onJump"];
  onCheckout: Props["onCheckout"];
  onMenu: Props["onMenu"];
}

const commits = (n: number) => `${n} commit${n === 1 ? "" : "s"}`;

/** Click goes to the ref in the graph, double click checks it out, right click opens its menu. */
function RefRow({ visible, solo, onShowRefs, info, label, depth, onJump, onCheckout, onMenu }: RowProps) {
  const Icon = info.kind === "tag" ? Tag : info.kind === "remote" ? Cloud : GitBranch;
  const more = [
    info.gone && "its upstream no longer exists on the remote",
    info.ahead > 0 && `${commits(info.ahead)} to push`,
    info.behind > 0 && `${commits(info.behind)} to pull`,
  ].filter(Boolean);
  return (
    <li>
      <SideItem
        className={info.is_head ? "head" : undefined}
        eye={{ visible, pinned: solo, name: info.name, onChange: (v) => onShowRefs([info.name], v) }}
        menu={{
          label: info.kind === "tag" ? "Tag actions" : info.kind === "remote" ? "Remote branch actions" : "Branch actions",
          open: (x, y) => onMenu(info, x, y),
        }}
      >
        {info.is_head && <Check size={12} strokeWidth={3} className="side-check" aria-label="Checked out" />}
        <Tooltip label={more.length > 0 ? `${info.name}: ${more.join(", ")}` : info.name}>
          <button
            className={`side-row${info.is_head ? " head" : ""}${visible ? "" : " hidden-ref"}`}
            style={{ paddingLeft: 28 + depth * 14 }}
            onClick={() => onJump(info.target)}
            onDoubleClick={() => info.kind !== "tag" && !info.is_head && onCheckout(info)}
          >
            <Icon size={13} className="side-icon" />
            <span className="side-label">{label}</span>
            {info.gone && (
              <span className="side-gone">
                <TriangleAlert size={12} /> gone
              </span>
            )}
            {info.ahead > 0 && (
              <span className="side-ab ahead">
                {info.ahead}
                <ArrowUp size={11} />
              </span>
            )}
            {info.behind > 0 && (
              <span className="side-ab behind">
                {info.behind}
                <ArrowDown size={11} />
              </span>
            )}
          </button>
        </Tooltip>
      </SideItem>
    </li>
  );
}
