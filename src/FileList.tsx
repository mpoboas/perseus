import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDownAZ, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Folder, List, ListFilter, ListTree, Minus, Pencil, Plus, TriangleAlert } from "lucide-react";
import { type FileNode, buildFileTree, dirPaths } from "./lib/fileTree";
import { usePref } from "./lib/prefs";
import { IconButton, Segmented } from "./ui";

export type FileView = "tree" | "flat";
export type FileSort = "path" | "status";

/** Path/Tree choice and sort order, remembered and shared by the commit details and the staging view. */
export function useFileView() {
  const [view, setView] = usePref<FileView>("files.view", "tree");
  const [sort, setSort] = usePref<FileSort>("files.sort", "path");
  return { view, setView, sort, setSort };
}

/** A command for every list under one toolbar: `n` changes each time so the same command can repeat. */
export interface TreeCommand {
  type: "expand" | "collapse";
  n: number;
}

const STATUS_ORDER = ["U", "A", "?", "M", "R", "C", "T", "D"];
const rank = (code: string) => {
  const i = STATUS_ORDER.indexOf(code);
  return i < 0 ? STATUS_ORDER.length : i;
};

export function sortFiles<T extends { path: string }>(items: readonly T[], sort: FileSort, statusOf: (t: T) => string): T[] {
  const byPath = (a: T, b: T) => a.path.localeCompare(b.path);
  return [...items].sort(sort === "status" ? (a, b) => rank(statusOf(a)) - rank(statusOf(b)) || byPath(a, b) : byPath);
}

const LABELS: [string[], string][] = [
  [["A", "?"], "added"],
  [["M"], "modified"],
  [["D"], "deleted"],
  [["R", "C"], "renamed"],
  [["T"], "type changed"],
  [["U"], "conflicted"],
];

/** "3 added, 2 modified"; empty when there is nothing. */
export function statusSummary(codes: readonly string[]): string {
  return LABELS.map(([cs, word]) => [codes.filter((c) => cs.includes(c)).length, word] as const)
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}`)
    .join(", ");
}

interface ToolbarProps {
  view: FileView;
  setView: (v: FileView) => void;
  sort: FileSort;
  setSort: (s: FileSort) => void;
  onCommand: (type: TreeCommand["type"]) => void;
  /** Extra controls after the toggle (a checkbox, a count…). */
  children?: ReactNode;
}

export function FileViewToolbar({ view, setView, sort, setSort, onCommand, children }: ToolbarProps) {
  return (
    <div className="files-toolbar">
      <IconButton
        icon={sort === "path" ? ArrowDownAZ : ListFilter}
        label={sort === "path" ? "Sorted by path: sort by status instead" : "Sorted by status: sort by path instead"}
        size="sm"
        onClick={() => setSort(sort === "path" ? "status" : "path")}
      />
      <Segmented
        label="File view"
        value={view}
        onChange={setView}
        options={[
          { value: "flat", label: "Path", icon: List },
          { value: "tree", label: "Tree", icon: ListTree },
        ]}
      />
      {children}
      <span className="files-toolbar-end">
        {view === "tree" && (
          <>
            <IconButton icon={ChevronsUpDown} label="Expand all" size="sm" onClick={() => onCommand("expand")} />
            <IconButton icon={ChevronsDownUp} label="Collapse all" size="sm" onClick={() => onCommand("collapse")} />
          </>
        )}
      </span>
    </div>
  );
}

interface ListProps<T extends { path: string }> {
  items: readonly T[];
  view: FileView;
  sort: FileSort;
  statusOf: (t: T) => string;
  command: TreeCommand | null;
  /** Renders one file as an `<li>` (a FileRow). */
  renderFile: (item: T, o: { depth: number; nameOnly: boolean }) => ReactNode;
  /** Right click on a folder, with every file below it. */
  onDirMenu?: (path: string, files: T[], x: number, y: number) => void;
  /** Buttons that appear over a folder on hover. */
  dirActions?: (path: string, files: T[]) => ReactNode;
}

/** Every file below these nodes. */
function filesOf<T>(nodes: readonly FileNode<T>[]): T[] {
  return nodes.flatMap((n) => (n.type === "file" ? [n.item] : filesOf(n.children)));
}

const DIR_ICONS = [
  [["M", "R", "C", "T"], Pencil, "st-mod"],
  [["A", "?"], Plus, "st-add"],
  [["D"], Minus, "st-del"],
  [["U"], TriangleAlert, "st-conflict"],
] as const;

/** What changed below a folder, counted by kind. */
function DirCounts({ codes }: { codes: string[] }) {
  return (
    <span className="dir-counts" title={statusSummary(codes)}>
      {DIR_ICONS.map(([kinds, Icon, cls]) => {
        const n = codes.filter((c) => (kinds as readonly string[]).includes(c)).length;
        return n > 0 ? (
          <span key={cls} className={cls}>
            <Icon size={11} strokeWidth={2.4} />
            {n}
          </span>
        ) : null;
      })}
    </span>
  );
}

/** The `<li>` children of a file list, flat or as folders; the caller supplies the `<ul>`. */
export function FileListItems<T extends { path: string }>({ items, view, sort, statusOf, command, renderFile, onDirMenu, dirActions }: ListProps<T>) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const sorted = useMemo(() => sortFiles(items, sort, statusOf), [items, sort, statusOf]);
  const tree = useMemo(
    () => (view === "tree" ? buildFileTree(items, sort === "status" ? (a, b) => rank(statusOf(a)) - rank(statusOf(b)) : undefined) : []),
    [items, view, sort, statusOf],
  );

  useEffect(() => {
    if (!command) return;
    setClosed(command.type === "expand" ? new Set() : new Set(dirPaths(tree)));
    // Only a new command acts; the tree changing under it must not re-collapse folders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command?.n]);

  if (view === "flat") return <>{sorted.map((f) => renderFile(f, { depth: 0, nameOnly: false }))}</>;

  const nodes = (list: FileNode<T>[], depth: number): ReactNode =>
    list.map((n) => {
      if (n.type === "file") return renderFile(n.item, { depth, nameOnly: true });
      const open = !closed.has(n.path);
      const files = filesOf(n.children);
      return (
        <li key={n.path} className="tree-dir">
          <div
            className="dir-wrap"
            onContextMenu={
              onDirMenu &&
              ((e) => {
                e.preventDefault();
                onDirMenu(n.path, files, e.clientX, e.clientY);
              })
            }
          >
          <button
            className="dir-row"
            style={{ paddingLeft: 8 + depth * 14 }}
            aria-expanded={open}
            onClick={() =>
              setClosed((c) => {
                const next = new Set(c);
                if (!next.delete(n.path)) next.add(n.path);
                return next;
              })
            }
          >
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Folder size={13} />
            <span>{n.name}</span>
            <DirCounts codes={files.map(statusOf)} />
          </button>
          {dirActions?.(n.path, files)}
          </div>
          {open && <ul>{nodes(n.children, depth + 1)}</ul>}
        </li>
      );
    });
  return <>{nodes(tree, 0)}</>;
}
