import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { CircleAlert, GitCommitVertical, GitPullRequest, Keyboard, ZoomIn } from "lucide-react";
import pkg from "../package.json";
import type { RepoInfo } from "./ipc";
import { useT } from "./i18n";
import { Spinner } from "./ui";

interface Props {
  repo: RepoInfo | null;
  busy: string | null;
  progress: string;
  loading: boolean;
  /** Shown once history has loaded, e.g. "1,807 commits · 0.27s". */
  loaded: string;
  commitCount: number;
  lastError: string | null;
  onShowError: () => void;
  /** Stops the running network operation, when there is one. */
  onCancel?: () => void;
  /** Pull-request state of the current branch: `undefined` when the repository has no known host. */
  pr?: { number: number; state: string } | null;
  /** Current zoom, as a percentage. */
  zoom: number;
  onResetZoom: () => void;
  onShortcuts: () => void;
}

/** The app version: asked of Tauri, with package.json as the fallback (a plain browser, tests). */
function useAppVersion(): string {
  const [version, setVersion] = useState<string>(pkg.version);
  useEffect(() => {
    invoke<{ version: string }>("app_info")
      .then((info) => setVersion(info.version))
      .catch(() => undefined);
  }, []);
  return version;
}

export function StatusBar({ repo, busy, progress, loading, loaded, commitCount, lastError, onShowError, onCancel, pr, zoom, onResetZoom, onShortcuts }: Props) {
  const t = useT();
  const version = useAppVersion();
  return (
    <footer className="statusbar">
      <div className="sb-left">
        {busy ? (
          <span className="sb-busy" role="status">
            <Spinner size={12} />
            <strong>{busy}</strong>
            {progress && <span className="sb-progress">{progress}</span>}
            {onCancel && (
              <button className="sb-cancel" onClick={onCancel}>
                {t("status.cancel")}
              </button>
            )}
          </span>
        ) : loading ? (
          <span className="sb-busy" role="status">
            <Spinner size={12} />
            {t("status.reading", { count: commitCount.toLocaleString() })}
          </span>
        ) : repo && pr !== undefined ? (
          <span className={pr ? "sb-item sb-path has-pr selectable" : "sb-item sb-path selectable"} title={repo.path}>
            <GitPullRequest size={12} /> {pr ? t("status.pr", { number: pr.number, state: pr.state }) : t("status.noPr")}
          </span>
        ) : repo ? (
          <span className="sb-item sb-path selectable" title={repo.path}>
            {repo.path}
          </span>
        ) : (
          <span className="sb-item">{t("status.ready")}</span>
        )}
      </div>
      <div className="sb-right">
        {lastError && (
          <button className="sb-item sb-error" onClick={onShowError} title={t("status.showError")}>
            <CircleAlert size={12} /> {t("status.lastFailed")}
          </button>
        )}
        {repo && loaded && (
          <span className="sb-item" title={t("status.historyTime")}>
            <GitCommitVertical size={12} /> {loaded}
          </span>
        )}
        <button className="sb-item sb-btn" onClick={onShortcuts} aria-label={t("tb.shortcuts")} title={t("tb.shortcuts")}>
          <Keyboard size={15} />
        </button>
        <button className="sb-item sb-btn" onClick={onResetZoom} title={t("status.zoomReset")}>
          <ZoomIn size={14} /> {zoom}%
        </button>
        <span className="sb-item sb-version">{version}</span>
      </div>
    </footer>
  );
}
