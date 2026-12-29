import { useEffect, useMemo, useState } from "react";
import { ExternalLink, GitMerge, RefreshCw } from "lucide-react";
import { predictMerge, type PullRequest, type RefInfo } from "./ipc";
import { useT } from "./i18n";
import { conflictTarget } from "./lib/conflicts";
import { Button, PopoverButton, Tooltip } from "./ui";

type Outcome =
  | { kind: "none"; reason: string }
  | { kind: "checking"; ref: string }
  | { kind: "clean"; ref: string }
  | { kind: "conflicts"; ref: string; files: string[] }
  | { kind: "unsupported" }
  | { kind: "failed"; ref: string };

const SHOWN_FILES = 6;

/** A `>` pointing at a target, like GitKraken's conflict detection icon. */
function ConflictIcon() {
  return (
    <svg width="28" height="22" viewBox="0 0 28 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1.5 5.5c3 0 4 5.5 8 5.5h5M1.5 16.5c3 0 4-5.5 8-5.5" />
      <path d="M12.7 6.2a7.6 7.6 0 1 1 0 9.6" />
      <path d="M15.6 8.1a4 4 0 1 1 0 5.8" />
      <circle cx="18.4" cy="11" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

const Ref = ({ name }: { name: string }) => <span className="tip-ref">{name}</span>;

/**
 * Would the current branch merge cleanly into the main branch? Asked of git without touching the working
 * tree (`merge-tree`), again whenever either branch moves. Pressing the button explains the answer and
 * offers what usually comes next.
 */
export function ConflictButton({
  repoId,
  branch,
  refs,
  pr,
  onOpenPr,
  onMerge,
  disabled,
}: {
  repoId: number;
  branch: string | null;
  refs: RefInfo[];
  /** The branch's open pull request, if there is one. */
  pr: PullRequest | null;
  onOpenPr: (pr: PullRequest) => void;
  /** Merges the current branch into the main branch (`ref` is what was compared against). */
  onMerge: (branch: string, ref: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  const plan = useMemo(() => conflictTarget(refs, branch), [refs, branch]);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "none", reason: "" });
  const [again, setAgain] = useState(0);
  const key = plan.kind === "target" ? `${plan.ref}:${plan.headOid}:${plan.targetOid}` : plan.reason;

  useEffect(() => {
    if (plan.kind === "none") {
      setOutcome({ kind: "none", reason: plan.reason });
      return;
    }
    let live = true;
    setOutcome({ kind: "checking", ref: plan.ref });
    predictMerge(repoId, "HEAD", plan.ref).then(
      (p) => {
        if (!live) return;
        if (!p.supported) setOutcome({ kind: "unsupported" });
        else if (p.conflicts.length > 0) setOutcome({ kind: "conflicts", ref: plan.ref, files: p.conflicts });
        else setOutcome({ kind: "clean", ref: plan.ref });
      },
      () => live && setOutcome({ kind: "failed", ref: plan.ref }),
    );
    return () => {
      live = false;
    };
    // `key` stands for the plan's contents, so a refresh that changes nothing does not run git again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoId, key, again]);

  const files = outcome.kind === "conflicts" ? outcome.files : [];
  /** A translated sentence with the branch's name set as a chip where `{branch}` stands. */
  const about = (key: "conflict.clean" | "conflict.checking" | "conflict.failed", ref: string) => {
    const [before, after] = t(key).split("{branch}");
    return (
      <>
        {before}
        <Ref name={ref} />
        {after}
      </>
    );
  };
  const summary = (() => {
    switch (outcome.kind) {
      case "none":
        return outcome.reason;
      case "checking":
        return about("conflict.checking", outcome.ref);
      case "clean":
        return about("conflict.clean", outcome.ref);
      case "conflicts": {
        const [before, after] = t("conflict.files", { count: files.length }).split("{branch}");
        return (
          <>
            {before}
            <Ref name={outcome.ref} />
            {after}
          </>
        );
      }
      case "unsupported":
        return t("conflict.unsupported");
      case "failed":
        return about("conflict.failed", outcome.ref);
    }
  })();
  const list = files.length > 0 && (
    <ul>
      {files.slice(0, SHOWN_FILES).map((f) => (
        <li key={f}>{f}</li>
      ))}
      {files.length > SHOWN_FILES && <li className="more">{t("conflict.more", { count: files.length - SHOWN_FILES })}</li>}
    </ul>
  );

  const state = outcome.kind === "conflicts" ? "has-conflicts" : outcome.kind === "clean" ? "is-clean" : "";
  return (
    <PopoverButton
      width={340}
      label={t("conflict.title")}
      className="conflict-pop"
      render={(props) => (
        <Tooltip
          label={
            <div className="tip-conflicts">
              {summary}
              {list}
            </div>
          }
        >
          <button
            className={`icon-btn conflict-btn ${state}`}
            aria-label={t("conflict.title")}
            disabled={disabled || outcome.kind === "none" || outcome.kind === "unsupported"}
            {...props}
          >
            <ConflictIcon />
            {files.length > 0 && <span className="conflict-count">{files.length}</span>}
          </button>
        </Tooltip>
      )}
    >
      {(close) => (
        <>
          <h3>{t(outcome.kind === "conflicts" ? "conflict.headConflicts" : outcome.kind === "clean" ? "conflict.headClean" : "conflict.title")}</h3>
          <div className="tip-conflicts">
            <p>{summary}</p>
            {list}
          </div>
          <div className="conflict-actions">
            {pr && (
              <Button
                icon={ExternalLink}
                onClick={() => {
                  close();
                  onOpenPr(pr);
                }}
              >
                {t("conflict.viewPr", { number: pr.number })}
              </Button>
            )}
            {plan.kind === "target" && branch && (
              <Button
                icon={GitMerge}
                onClick={() => {
                  close();
                  onMerge(branch, plan.ref);
                }}
              >
                {t("conflict.merge", { branch })}
              </Button>
            )}
            <Button variant="ghost" icon={RefreshCw} loading={outcome.kind === "checking"} onClick={() => setAgain((n) => n + 1)}>
              {t("conflict.again")}
            </Button>
          </div>
        </>
      )}
    </PopoverButton>
  );
}
