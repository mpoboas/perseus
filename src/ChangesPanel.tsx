import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  TriangleAlert,
  ChevronRight,
  GitCommitHorizontal,
  GitMerge,
  ShieldAlert,
  Trash2,
  Undo2,
} from "lucide-react";
import { FileListItems, FileViewToolbar, type TreeCommand, useFileView } from "./FileList";
import { FileRow } from "./FileRow";
import type { DiffTarget, LargeFile, LineStats, RepoStatus, StatusEntry, WorkSide } from "./ipc";
import { usePref } from "./lib/prefs";
import { matches, useBindings } from "./lib/shortcuts";
import { Avatar, Button, EmptyState, IconButton, Shortcut, Tooltip } from "./ui";
import { Caret, CommitIcon, StashIcon } from "./ui/icons";

interface Props {
  status: RepoStatus | null;
  busy: boolean;
  activeDiff: DiffTarget | null;
  /** The active profile's identity, or null to use git's own configuration. */
  identity: { name: string; email: string } | null;
  /** The address in git's own configuration, for the picture when there is no active profile. */
  gitEmail: string | null;
  onOpenDiff: (t: DiffTarget) => void;
  onStage: (paths: string[]) => void;
  onUnstage: (paths: string[]) => void;
  /** Kept at the text now in the box, for a stash to be named after. Null when there is nothing the user wrote. */
  draft?: { current: string | null };
  onCommit: (message: string, amend: boolean, noVerify: boolean) => Promise<boolean>;
  /** Whether the "Skip commit hooks" box starts ticked (Settings → Commit). */
  skipHooksDefault: boolean;
  onContinue: () => void;
  onAbort: () => void;
  /** Asks for confirmation, then throws the local changes of these paths away. */
  onDiscard: (paths: string[], untracked: boolean) => void;
  /** Right click on files (all the chosen ones) of one list. */
  onFileMenu: (group: ChangeGroup, entries: StatusEntry[], x: number, y: number) => void;
  /** Right click on a folder. */
  onDirMenu: (group: ChangeGroup, dir: string, entries: StatusEntry[], x: number, y: number) => void;
  onStash: () => void;
  /** Opens the conflict resolver for a file. */
  onResolve: (path: string) => void;
  /** The last commit's message, to pre-fill the box when amending. */
  loadLastMessage: () => Promise<string | null>;
  /** The repository's commit template, if it has one. */
  loadTemplate: () => Promise<string | null>;
  /** Staged files over the size threshold, largest first. */
  largeFiles: LargeFile[];
  /** Starts storing files like this through Git LFS (only offered when LFS is installed). */
  onTrackLarge?: (pattern: string) => void;
}

const OPERATION_LABEL = {
  merge: "Merge",
  cherry_pick: "Cherry-pick",
  rebase: "Rebase",
  revert: "Revert",
} as const;

const SUMMARY_SOFT_LIMIT = 72;
/** `Name <email@host>`: what a Co-authored-by trailer needs. */
const COAUTHOR = /^[^<>\r\n]+ <[^<>\s@]+@[^<>\s@]+>$/;

const paths = (e: StatusEntry): string[] => (e.orig_path ? [e.path, e.orig_path] : [e.path]);

export type ChangeGroup = "conflicts" | "unstaged" | "staged";

interface Group {
  id: ChangeGroup;
  title: string;
  entries: StatusEntry[];
  side: (e: StatusEntry) => WorkSide;
  code: (e: StatusEntry) => string;
  stats: (e: StatusEntry) => LineStats | null;
  empty: string;
  bulk?: { label: string; tone: "stage" | "unstage"; run: () => void };
}

export function ChangesPanel({
  status,
  busy,
  activeDiff,
  identity,
  gitEmail,
  onOpenDiff,
  onStage,
  onUnstage,
  onCommit,
  onContinue,
  onAbort,
  onDiscard,
  onFileMenu,
  onDirMenu,
  onStash,
  onResolve,
  loadLastMessage,
  loadTemplate,
  draft,
  skipHooksDefault,
  largeFiles,
  onTrackLarge,
}: Props) {
  const commitKeys = useBindings().commit;
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [amend, setAmend] = useState(false);
  const [skipHooks, setSkipHooks] = useState(skipHooksDefault);
  useEffect(() => setSkipHooks(skipHooksDefault), [skipHooksDefault]);
  const [coAuthors, setCoAuthors] = useState<string[]>([]);
  const [coInput, setCoInput] = useState("");
  const [coOpen, setCoOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = usePref("changes.optionsOpen", false);
  const optionsSet = (skipHooks ? 1 : 0) + (coAuthors.length > 0 ? 1 : 0);
  const templateTried = useRef(false);
  const templateLine = useRef("");

  // A repository's commit template pre-fills an empty box once.
  useEffect(() => {
    if (templateTried.current || !status) return;
    templateTried.current = true;
    void loadTemplate().then((t) => {
      if (!t) return;
      const [first, ...rest] = t.replace(/\r/g, "").split("\n");
      templateLine.current = first;
      setSummary((s) => s || first);
      setDescription((d) => d || rest.join("\n").trim());
    });
  }, [status, loadTemplate]);

  // A template or the message being amended is not a name the user gave to these changes.
  const own = summary.trim();
  const ownDraft = own && !amend && own !== templateLine.current.trim() ? own : null;
  useEffect(() => {
    if (!draft) return;
    draft.current = ownDraft;
    return () => {
      draft.current = null;
    };
  }, [draft, ownDraft]);

  /** Amending starts from the previous message instead of an empty box. */
  const toggleAmend = (on: boolean) => {
    setAmend(on);
    if (on && !summary.trim() && !description.trim()) {
      void loadLastMessage().then((m) => {
        if (!m) return;
        const [first, ...rest] = m.replace(/\r/g, "").split("\n");
        setSummary(first);
        setDescription(rest.join("\n").trim());
      });
    }
  };

  const addCoAuthor = () => {
    const v = coInput.trim();
    if (!COAUTHOR.test(v)) return;
    setCoAuthors((l) => (l.includes(v) ? l : [...l, v]));
    setCoInput("");
  };
  const [collapsed, setCollapsed] = usePref<Record<string, boolean>>("changes.collapsed", {});
  const { view, setView, sort, setSort } = useFileView();
  const [command, setCommand] = useState<TreeCommand | null>(null);
  // Several files of one list, chosen with Ctrl or Shift: what the menu and the row buttons then act on.
  const [chosen, setChosen] = useState<{ group: ChangeGroup; paths: string[]; anchor: string } | null>(null);

  if (!status) return <EmptyState icon={GitCommitHorizontal} title="No repository" hint="Open a repository to see its changes." />;

  const conflicted = status.entries.filter((e) => e.conflicted);
  const staged = status.entries.filter((e) => !e.conflicted && e.index);
  const unstaged = status.entries.filter((e) => !e.conflicted && !e.untracked && e.worktree);
  const untracked = status.entries.filter((e) => e.untracked);

  // Untracked files wait to be staged like the modified ones, so they share one list.
  const unstagedAll = [...unstaged, ...untracked];

  const groups: Group[] = [
    {
      id: "conflicts",
      title: "Conflicts",
      entries: conflicted,
      side: () => "unstaged",
      code: () => "U",
      stats: () => null,
      empty: "",
    },
    {
      id: "unstaged",
      title: "Unstaged Files",
      entries: unstagedAll,
      side: (e) => (e.untracked ? "untracked" : "unstaged"),
      code: (e) => (e.untracked ? "?" : (e.worktree ?? "?")),
      stats: (e) => (e.untracked ? null : e.worktree_stats),
      empty: "No unstaged files",
      bulk: {
        label: "Stage All Changes",
        tone: "stage",
        run: () => onStage(unstagedAll.map((e) => e.path)),
      },
    },
    {
      id: "staged",
      title: "Staged Files",
      entries: staged,
      side: () => "staged",
      code: (e) => e.index ?? "?",
      stats: (e) => e.index_stats,
      empty: "No staged files",
      bulk: {
        label: "Unstage All Changes",
        tone: "unstage",
        run: () => onUnstage(staged.flatMap(paths)),
      },
    },
  ];

  const isActive = (side: WorkSide, e: StatusEntry) =>
    activeDiff?.kind === "work" && activeDiff.side === side && activeDiff.path === e.path;

  const hasSummary = summary.trim().length > 0;
  const canCommit = !busy && hasSummary && (staged.length > 0 || amend) && conflicted.length === 0;
  // Why the big button is off: it says so itself.
  const blocker =
    conflicted.length > 0
      ? "Resolve Conflicts to Commit"
      : staged.length === 0 && !amend
        ? "Stage Changes to Commit"
        : !hasSummary
          ? "Type a Message to Commit"
          : null;
  // Trailers go in their own paragraph at the end, as git expects.
  const trailers = coAuthors.map((c) => `Co-authored-by: ${c}`).join("\n");
  const body = [description.trim(), trailers].filter(Boolean).join("\n\n");
  const message = body ? `${summary.trim()}\n\n${body}` : summary.trim();

  const submit = async () => {
    if (!canCommit) return;
    if (await onCommit(message, amend, skipHooks)) {
      setSummary("");
      setDescription("");
      setAmend(false);
      setCoAuthors([]);
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (commitKeys.some((b) => matches(e.nativeEvent, b))) {
      e.preventDefault();
      void submit();
    }
  };

  const plural = (n: number) => `${n} File${n === 1 ? "" : "s"}`;
  const commitLabel = amend
    ? staged.length > 0
      ? `Amend Previous Commit with ${plural(staged.length)}`
      : "Amend Previous Commit"
    : staged.length > 0
      ? `Commit Changes to ${plural(staged.length)}`
      : "Commit Changes";

  return (
    <div className="changes">
      <div className="changes-head">
        <IconButton
          icon={Trash2}
          label={unstaged.length === 0 && untracked.length > 0 ? "Delete all untracked files" : "Discard all changes"}
          size="sm"
          className="discard-all"
          disabled={busy || unstagedAll.length === 0}
          onClick={() => (unstaged.length > 0 ? onDiscard(unstaged.map((e) => e.path), false) : onDiscard(untracked.map((e) => e.path), true))}
        />
        <span className="changes-title">
          {status.entries.length} file change{status.entries.length === 1 ? "" : "s"} on{" "}
          <span className="branch-tag" title={status.branch ?? undefined}>
            {status.branch ?? "detached HEAD"}
          </span>
        </span>
        <Tooltip label={identity ? `Committing as ${identity.name} <${identity.email}>` : "Committing as your Git default identity"}>
          <span className="identity">
            {identity ? <Avatar name={identity.name} email={identity.email} size={22} /> : <Avatar name="Git" email={gitEmail ?? undefined} size={22} />}
          </span>
        </Tooltip>
      </div>
      <div className="changes-scroll">
        {status.operation && (
          <div className="op-banner" role="status">
            <GitMerge size={16} />
            <div>
              <strong>{OPERATION_LABEL[status.operation]} in progress</strong>
              <p>
                {conflicted.length > 0
                  ? `Resolve ${conflicted.length} conflicted file${conflicted.length === 1 ? "" : "s"}, stage them, then continue.`
                  : "All conflicts are resolved. Ready to continue."}
              </p>
              <div className="op-actions">
                <Button size="sm" variant="primary" disabled={busy || conflicted.length > 0} onClick={onContinue}>
                  Continue
                </Button>
                <Button size="sm" variant="danger" disabled={busy} onClick={onAbort}>
                  Abort
                </Button>
              </div>
            </div>
          </div>
        )}

        {status.entries.length === 0 && !status.operation && (
          <EmptyState icon={CheckCircle2} title="Working tree clean" hint="Nothing to commit. Edit a file and it will show up here." />
        )}

        <FileViewToolbar
          view={view}
          setView={setView}
          sort={sort}
          setSort={setSort}
          onCommand={(type) => setCommand((c) => ({ type, n: (c?.n ?? 0) + 1 }))}
        />

        {groups.map((g) => {
          if (g.id === "conflicts" && g.entries.length === 0) return null;
          const open = !collapsed[g.id];
          const live = chosen?.group === g.id ? g.entries.filter((e) => chosen.paths.includes(e.path)) : [];
          /** The chosen files when `e` is one of them, else `e` alone. */
          const target = (e: StatusEntry) => (live.length > 1 && live.includes(e) ? live : [e]);
          const pick = (e: StatusEntry, ev: React.MouseEvent): boolean => {
            if (ev.shiftKey && chosen?.group === g.id) {
              // The rows between the two as they are on screen, so nothing in a closed folder is taken along.
              const rows = [...(ev.currentTarget.closest("section")?.querySelectorAll<HTMLElement>(".file-row") ?? [])].map((x) => x.dataset.path ?? "");
              const [a, b] = [rows.indexOf(chosen.anchor), rows.indexOf(e.path)].sort((x, y) => x - y);
              if (a >= 0) setChosen({ ...chosen, paths: rows.slice(a, b + 1) });
              return true;
            }
            if (ev.ctrlKey || ev.metaKey) {
              const base = chosen?.group === g.id ? chosen.paths : [];
              setChosen({ group: g.id, anchor: e.path, paths: base.includes(e.path) ? base.filter((p) => p !== e.path) : [...base, e.path] });
              return true;
            }
            setChosen({ group: g.id, anchor: e.path, paths: [e.path] });
            return false;
          };
          const move = (entries: StatusEntry[]) => (g.id === "staged" ? onUnstage(entries.flatMap(paths)) : onStage(entries.map((e) => e.path)));
          const renderFile = (e: StatusEntry, o: { depth: number; nameOnly: boolean }) => {
            const side = g.side(e);
            const many = target(e).length;
            return (
              <FileRow
                key={`${g.id}:${e.path}`}
                path={e.path}
                origPath={e.orig_path}
                code={g.code(e)}
                stats={g.stats(e)}
                active={isActive(side, e)}
                nameOnly={o.nameOnly}
                depth={o.depth}
                picked={live.length > 1 && live.includes(e)}
                onOpen={(ev) => {
                  if (pick(e, ev)) return;
                  onOpenDiff({
                    kind: "work",
                    side,
                    path: e.path,
                    orig: side === "staged" ? e.orig_path : null,
                  });
                }}
                onMenu={(x, y) => {
                  if (!live.includes(e)) setChosen({ group: g.id, anchor: e.path, paths: [e.path] });
                  onFileMenu(g.id, target(e), x, y);
                }}
                trailing={
                  g.id === "conflicts" ? (
                    <Button size="sm" variant="primary" disabled={busy} onClick={() => onResolve(e.path)}>
                      Resolve…
                    </Button>
                  ) : (
                    <span className="row-actions">
                      {g.id === "unstaged" && (
                        <IconButton
                          icon={Undo2}
                          label={`Discard changes to ${e.path}`}
                          size="sm"
                          className="row-action"
                          disabled={busy}
                          onClick={() => onDiscard([e.path], !!e.untracked)}
                        />
                      )}
                      <button
                        className={`row-action stage-btn btn-${g.id === "staged" ? "unstage" : "stage"}`}
                        aria-label={`${g.id === "staged" ? "Unstage" : "Stage"} ${e.path}`}
                        disabled={busy}
                        onClick={() => move(target(e))}
                      >
                        {g.id === "staged" ? "Unstage" : "Stage"} {many > 1 ? `${many} Files` : "File"}
                      </button>
                    </span>
                  )
                }
              />
            );
          };
          return (
            <section key={g.id} className="change-group" aria-label={g.title}>
              <div className="group-head">
                <button className="group-toggle" aria-expanded={open} onClick={() => setCollapsed((c) => ({ ...c, [g.id]: open }))}>
                  <Caret open={open} size={10} />
                  <span>
                    {g.title} ({g.entries.length})
                  </span>
                </button>
                {g.id === "conflicts" && <ShieldAlert size={14} className="conflict-icon" />}
                {g.id === "unstaged" && untracked.length > 0 && unstaged.length > 0 && (
                  <IconButton
                    icon={Trash2}
                    label="Delete all untracked files"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      onDiscard(
                        untracked.map((e) => e.path),
                        true,
                      )
                    }
                  />
                )}
                {g.bulk && g.entries.length > 0 && (
                  <Button size="sm" className={`btn-${g.bulk.tone}`} disabled={busy} onClick={g.bulk.run}>
                    {g.bulk.label}
                  </Button>
                )}
              </div>
              {open &&
                (g.entries.length === 0 ? (
                  <p className="muted small group-empty">{g.empty}</p>
                ) : (
                  <ul className="file-list">
                    <FileListItems items={g.entries} view={view} sort={sort} statusOf={g.code} command={command} renderFile={renderFile}
                      onDirMenu={(dir, entries, x, y) => onDirMenu(g.id, dir, entries, x, y)}
                      dirActions={
                        g.id === "conflicts"
                          ? undefined
                          : (dir, entries) => (
                              <span className="row-actions">
                                <button
                                  className={`row-action stage-btn btn-${g.id === "staged" ? "unstage" : "stage"}`}
                                  aria-label={`${g.id === "staged" ? "Unstage" : "Stage"} the folder ${dir}`}
                                  disabled={busy}
                                  onClick={() => move(entries)}
                                >
                                  {g.id === "staged" ? "Unstage" : "Stage"} Folder
                                </button>
                              </span>
                            )
                      }
                    />
                  </ul>
                ))}
            </section>
          );
        })}
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="composer-tabs">
          <span className="composer-tab">
            <CommitIcon size={16} /> Commit
          </span>
          <IconButton icon={StashIcon} label="Stash changes…" disabled={busy || status.entries.length === 0 || !!status.operation} onClick={onStash} />
        </div>
        <label className="check-row">
          <input type="checkbox" checked={amend} onChange={(e) => toggleAmend(e.target.checked)} /> Amend previous commit
        </label>
        <div className="message-box">
          <div className="summary-wrap">
            <input
              placeholder="Commit summary"
              aria-label="Commit summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              onKeyDown={onKey}
            />
            <span
              className={summary.length > SUMMARY_SOFT_LIMIT ? "counter over" : "counter"}
              title={`A summary reads best within ${SUMMARY_SOFT_LIMIT} characters`}
            >
              {SUMMARY_SOFT_LIMIT - summary.length}
            </span>
          </div>
          <textarea
            placeholder="Description"
            aria-label="Commit description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={onKey}
          />
        </div>
        {largeFiles.length > 0 && (
          <div className="callout callout-warn" role="alert">
            <TriangleAlert size={16} />
            <div>
              <strong>{largeFiles.length === 1 ? "A staged file is" : `${largeFiles.length} staged files are`} very large</strong>
              <ul className="large-files">
                {largeFiles.slice(0, 3).map((f) => (
                  <li key={f.path}>
                    <code>{f.path}</code> · {(f.bytes / 1048576).toFixed(1)} MB
                    {onTrackLarge && f.path.includes(".") && (
                      <button type="button" className="link-btn" onClick={() => onTrackLarge(`*.${f.path.split(".").pop()}`)}>
                        Track *.{f.path.split(".").pop()} with LFS
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <span className="muted">Once committed, it stays in the history for good.</span>
            </div>
          </div>
        )}
        <button type="button" className="options-toggle" aria-expanded={optionsOpen} onClick={() => setOptionsOpen((o) => !o)}>
          <ChevronRight size={15} className={optionsOpen ? "turned" : undefined} /> Commit options
          {optionsSet > 0 && <span className="muted"> ({optionsSet} on)</span>}
        </button>
        {optionsOpen && (
          <div className="commit-options">
        <label className="check-row" title="Runs git commit --no-verify: pre-commit and commit-msg hooks are skipped">
          <input type="checkbox" checked={skipHooks} onChange={(e) => setSkipHooks(e.target.checked)} /> Skip commit hooks
          {skipHooks && <span className="warn-text"> · checks like linters will not run</span>}
        </label>
        <div className="coauthors">
          <button type="button" className="link-btn" onClick={() => setCoOpen((o) => !o)}>
            {coOpen ? "Hide co-authors" : coAuthors.length ? `Co-authors (${coAuthors.length})` : "Add co-authors…"}
          </button>
          {coOpen && (
            <>
              <ul>
                {coAuthors.map((c) => (
                  <li key={c}>
                    <span className="selectable">{c}</span>
                    <button type="button" className="link-btn" onClick={() => setCoAuthors((l) => l.filter((x) => x !== c))}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="coauthor-add">
                <input
                  className="input"
                  aria-label="Co-author"
                  placeholder="Name <email@example.com>"
                  value={coInput}
                  onChange={(e) => setCoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCoAuthor();
                    }
                  }}
                />
                <Button type="button" size="sm" disabled={!COAUTHOR.test(coInput.trim())} onClick={addCoAuthor}>
                  Add
                </Button>
              </div>
            </>
          )}
        </div>
          </div>
        )}
        <Button type="submit" icon={CommitIcon} disabled={!canCommit} className="commit-btn">
          {blocker ?? commitLabel}
          {!blocker && commitKeys[0] && <Shortcut keys={commitKeys[0]} />}
        </Button>
      </form>
    </div>
  );
}
