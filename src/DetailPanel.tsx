import { useState } from "react";
import { Copy, Download, FilePen, GitCommitVertical, History } from "lucide-react";
import { FileRow } from "./FileRow";
import type { CommitDetail, DiffTarget, FileChange, Person, Signature } from "./ipc";
import { absoluteTime, relativeTime, shortSha } from "./lib/format";
import { FileListItems, FileViewToolbar, type TreeCommand, statusSummary, useFileView } from "./FileList";
import { Avatar, Badge, EmptyState, IconButton, Skeleton, useToast } from "./ui";

interface Props {
  detail: CommitDetail | null;
  files: FileChange[];
  loading: boolean;
  error: string | null;
  activeDiff: DiffTarget | null;
  onJump: (oid: string) => void;
  onOpenFile: (oid: string, file: FileChange) => void;
  onFileHistory: (path: string) => void;
  onExportPatch: (oid: string) => void;
  /** Right click on a file of the commit. */
  onFileMenu: (oid: string, file: FileChange, x: number, y: number) => void;
  onDirMenu: (dir: string, x: number, y: number) => void;
  /** Files changed in the working directory, announced above the commit; 0 shows nothing. */
  wipFiles: number;
  onViewWip: () => void;
  signature: Signature | null;
}

const when = (p: Person) => new Date(p.time * 1000).toLocaleString();

export function DetailPanel({
  detail,
  files,
  loading,
  error,
  activeDiff,
  onJump,
  onOpenFile,
  onFileHistory,
  onExportPatch,
  onFileMenu,
  onDirMenu,
  wipFiles,
  onViewWip,
  signature,
}: Props) {
  const toast = useToast();
  const { view, setView, sort, setSort } = useFileView();
  const [command, setCommand] = useState<TreeCommand | null>(null);

  if (error) return <EmptyState title="Could not load this commit" hint={error} />;
  if (!detail) {
    return loading ? (
      <div className="detail-skeleton">
        <Skeleton width="70%" height={16} />
        <Skeleton width="40%" height={12} />
        <Skeleton height={64} />
      </div>
    ) : (
      <EmptyState icon={GitCommitVertical} title="No commit selected" hint="Click a commit in the graph to see its details." />
    );
  }

  const [title, ...rest] = detail.message.split("\n");
  const body = rest.join("\n").trim();
  const sameAsAuthor =
    detail.committer.name === detail.author.name &&
    detail.committer.email === detail.author.email &&
    detail.committer.time === detail.author.time;

  const totals = files.reduce(
    (t, f) => ({
      add: t.add + (f.stats?.additions ?? 0),
      del: t.del + (f.stats?.deletions ?? 0),
    }),
    { add: 0, del: 0 },
  );

  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast.success(`Copied ${what}`),
      () => toast.error("Could not access the clipboard"),
    );

  const isActive = (f: FileChange) => activeDiff?.kind === "commit" && activeDiff.oid === detail.oid && activeDiff.path === f.path;

  const summaryText = statusSummary(files.map((f) => f.status));

  const fileRow = (f: FileChange, o: { depth: number; nameOnly: boolean }) => (
    <FileRow
      key={f.path}
      path={f.path}
      origPath={f.orig_path}
      code={f.status}
      stats={f.stats}
      active={isActive(f)}
      nameOnly={o.nameOnly}
      depth={o.depth}
      onOpen={() => onOpenFile(detail.oid, f)}
      onMenu={(x, y) => onFileMenu(detail.oid, f, x, y)}
      trailing={
        <span className="row-actions">
          <IconButton icon={History} label={`History of ${f.path}`} size="sm" className="row-action" onClick={() => onFileHistory(f.path)} />
        </span>
      }
    />
  );

  return (
    <div className="detail">
      {wipFiles > 0 && (
        <div className="wip-banner">
          <span>
            {wipFiles} file change{wipFiles === 1 ? "" : "s"} in working directory
          </span>
          <button onClick={onViewWip}>View Changes</button>
        </div>
      )}
      <div className="detail-head">
        <div className="commit-line">
          <span className="commit-line-label">commit:</span>
          <button className="sha-chip link" title="Copy the full commit sha" onClick={() => void copy(detail.oid, "commit id")}>
            <code>{shortSha(detail.oid)}</code>
          </button>
          <IconButton icon={Copy} label="Copy commit id" size="sm" onClick={() => void copy(detail.oid, "commit id")} />
          <button className="sha-chip commit-line-end" onClick={() => onExportPatch(detail.oid)} title="Save this commit as a patch file">
            <Download size={11} /> Patch
          </button>
        </div>

        <section className="detail-message" aria-label="Commit message">
          <h2 className="detail-title selectable">{title}</h2>
          {body && <pre className="detail-body selectable">{body}</pre>}
        </section>

        <section className="detail-people" aria-label="People">
          <div className="person-row">
            <div className="person">
              <Avatar name={detail.author.name} email={detail.author.email} sha={detail.oid} size={44} />
              <div className="person-text">
                <strong title={detail.author.email}>{detail.author.name}</strong>
                <span className="person-when" title={when(detail.author)}>
                  authored {absoluteTime(detail.author.time)} · {relativeTime(detail.author.time)}
                </span>
                {!sameAsAuthor && (
                  <span className="person-when" title={when(detail.committer)}>
                    committed by {detail.committer.name} · {absoluteTime(detail.committer.time)}
                  </span>
                )}
              </div>
            </div>
            {detail.parents.length > 0 && (
              <div className="parents" aria-label={detail.parents.length > 1 ? "Parents" : "Parent"}>
                <span className="commit-line-label">{detail.parents.length > 1 ? "parents:" : "parent:"}</span>
                {detail.parents.map((p) => (
                  <button key={p} className="sha-chip link" onClick={() => onJump(p)} title="Select the parent commit">
                    <code>{shortSha(p)}</code>
                  </button>
                ))}
              </div>
            )}
          </div>
          {signature && signature.status !== "none" && (
            <div className="signature-line">
              {signature.status === "good" && <Badge tone="success">Verified{signature.signer ? ` · ${signature.signer}` : ""}</Badge>}
              {signature.status === "unknown" && <Badge tone="warn">Signed by a key you have not trusted</Badge>}
              {signature.status === "expired" && <Badge tone="warn">Signature expired</Badge>}
              {signature.status === "bad" && <Badge tone="danger">Bad signature</Badge>}
              {signature.status === "error" && <Badge tone="warn">Signed — could not be checked</Badge>}
            </div>
          )}
        </section>
      </div>

      <div className="files-sticky">
        <div className="files-head">
          <h3>
            <FilePen size={14} /> {summaryText || "No file changes"}
            {(totals.add > 0 || totals.del > 0) && (
              <span className="stats">
                <span className="plus">+{totals.add}</span>
                <span className="minus">−{totals.del}</span>
              </span>
            )}
          </h3>
        </div>
        <FileViewToolbar
          view={view}
          setView={setView}
          sort={sort}
          setSort={setSort}
          onCommand={(type) => setCommand((c) => ({ type, n: (c?.n ?? 0) + 1 }))}
        />
      </div>

      <ul className="file-list">
        <FileListItems items={files} view={view} sort={sort} statusOf={(f) => f.status} command={command} renderFile={fileRow} onDirMenu={(dir, _files, x, y) => onDirMenu(dir, x, y)} />
        {files.length === 0 && <li className="muted pad">No file changes (an empty commit).</li>}
      </ul>
    </div>
  );
}
