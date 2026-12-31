import { type ReactNode, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Download, FolderOpen, FolderPlus, FolderX, GitBranch, Pencil, Search, Star, X } from "lucide-react";
import { type RecentRepo, type RepoOverview, repoOverview } from "./ipc";
import { useT } from "./i18n";
import { usePref } from "./lib/prefs";
import { repoLabel, splitRecents } from "./lib/repos";
import { Button, IconButton, usePopMenu } from "./ui";

interface Props {
  recents: RecentRepo[];
  /** Paths of the open tabs, in their order. */
  open: string[];
  busy: boolean;
  onOpen: () => void;
  onClone: () => void;
  onInit: () => void;
  onOpenRecent: (path: string) => void;
  onCloseTab: (path: string) => void;
  onCloseAll: () => void;
  onRemoveRecent: (path: string) => void;
  onRemoveAll: (paths: string[]) => void;
  onToggleFavorite: (path: string, favorite: boolean) => void;
  onRename: (path: string) => void;
}

/** How many repositories are asked for their state at the same time. */
const AT_ONCE = 4;

/** The branch and changes of each repository, filled in as Git answers. */
function useOverviews(paths: string[], on: boolean) {
  const [found, setFound] = useState<Record<string, RepoOverview>>({});
  const key = paths.join("\0");
  useEffect(() => {
    if (!on) return;
    let live = true;
    const queue = key ? key.split("\0") : [];
    const next = async (): Promise<void> => {
      const path = queue.shift();
      if (path === undefined || !live) return;
      try {
        const o = await repoOverview(path);
        if (live) setFound((f) => ({ ...f, [path]: o }));
      } catch {
        /* a folder that is not a repository any more just shows no summary */
      }
      return next();
    };
    for (let i = 0; i < AT_ONCE; i++) void next();
    return () => {
      live = false;
    };
  }, [key, on]);
  return found;
}

/** Every repository Perseus knows, with what is going on in each: the page behind the folder button. */
export function ReposPage(p: Props) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [summary, setSummary] = usePref("repos.summary", true);
  const [folded, setFolded] = usePref<Record<string, boolean>>("repos.folded", {});
  const known = useMemo(() => p.recents.filter((r) => r.exists).map((r) => r.path), [p.recents]);
  const overviews = useOverviews(known, summary);

  const q = query.trim().toLowerCase();
  const match = (r: RecentRepo) => `${repoLabel(r)} ${r.name} ${r.path}`.toLowerCase().includes(q);
  const opened = p.open.map((path) => p.recents.find((r) => r.path === path)).filter((r): r is RecentRepo => !!r && match(r));
  const { favorites, others } = splitRecents(p.recents.filter(match));

  const pop = usePopMenu();
  const row = (r: RecentRepo, isOpen: boolean) => {
    const o = summary ? overviews[r.path] : undefined;
    const label = repoLabel(r);
    return (
      <li key={r.path} className={r.exists ? "repo-row" : "repo-row missing"}
        onContextMenu={(e) => {
          e.preventDefault();
          pop.open(e.clientX, e.clientY, [
            { label: t("repos.openOne"), icon: FolderOpen, disabled: p.busy || !r.exists, run: () => p.onOpenRecent(r.path) },
            "-",
            { label: t(r.favorite ? "tabs.unfavorite" : "tabs.favorite"), icon: Star, run: () => p.onToggleFavorite(r.path, !r.favorite) },
            { label: t("tabs.rename"), icon: Pencil, run: () => p.onRename(r.path) },
            { label: t("repos.copyPath"), icon: Copy, run: () => void navigator.clipboard.writeText(r.path).catch(() => undefined) },
            "-",
            { label: t(isOpen ? "tabs.close" : "welcome.removeFromList", { name: label }), icon: X, run: () => (isOpen ? p.onCloseTab(r.path) : p.onRemoveRecent(r.path)) },
          ]);
        }}
      >
        <button className="repo-row-main" disabled={p.busy || !r.exists} onClick={() => p.onOpenRecent(r.path)}>
          {r.exists ? <GitBranch size={15} /> : <FolderX size={15} />}
          <strong>{label}</strong>
          <span className="repo-row-path">{r.path}</span>
          {!r.exists && <span className="muted">{t("welcome.missing")}</span>}
          {o && (
            <span className="repo-row-state">
              {o.modified > 0 && <span className="n-mod" title={t("repos.modified")}>~{o.modified}</span>}
              {o.added > 0 && <span className="n-add" title={t("repos.added")}>+{o.added}</span>}
              {o.deleted > 0 && <span className="n-del" title={t("repos.removed")}>−{o.deleted}</span>}
              {o.branch && <span className="repo-branch">{o.branch}</span>}
            </span>
          )}
        </button>
        <IconButton
          icon={Star}
          size="sm"
          active={r.favorite}
          label={t(r.favorite ? "welcome.removeFavorite" : "welcome.addFavorite", { name: label })}
          onClick={() => p.onToggleFavorite(r.path, !r.favorite)}
        />
        <IconButton icon={Pencil} size="sm" label={t("welcome.rename", { name: label })} onClick={() => p.onRename(r.path)} />
        <IconButton
          icon={X}
          size="sm"
          label={t(isOpen ? "tabs.close" : "welcome.removeFromList", { name: label })}
          onClick={() => (isOpen ? p.onCloseTab(r.path) : p.onRemoveRecent(r.path))}
        />
      </li>
    );
  };

  const section = (id: string, title: string, list: RecentRepo[], isOpen: boolean, action?: ReactNode) => {
    const shut = !!folded[id];
    return (
      <section className="repos-section" aria-label={title}>
        <header>
          <button className="repos-fold" aria-expanded={!shut} onClick={() => setFolded({ ...folded, [id]: !shut })}>
            {shut ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
            <h2>{title}</h2>
            <span className="muted">{list.length}</span>
          </button>
          {list.length > 0 && action}
        </header>
        {!shut && (list.length > 0 ? <ul>{list.map((r) => row(r, isOpen))}</ul> : <p className="muted">{t(q ? "tb.noRepositoriesMatch" : "repos.empty")}</p>)}
      </section>
    );
  };

  return (
    <main className="repos-page">
      {pop.node}
      <h1>{t("repos.title")}</h1>
      <div className="repos-bar">
        <Button variant="primary" icon={FolderOpen} disabled={p.busy} onClick={p.onOpen}>
          {t("repos.browse")}
        </Button>
        <Button icon={Download} disabled={p.busy} onClick={p.onClone}>
          {t("repos.clone")}
        </Button>
        <Button icon={FolderPlus} disabled={p.busy} onClick={p.onInit}>
          {t("repos.init")}
        </Button>
        <span className="grow" />
        <label className="set-check">
          <input type="checkbox" checked={summary} onChange={(e) => setSummary(e.target.checked)} />
          <span>{t("repos.summary")}</span>
        </label>
        <label className="pk-search repos-search">
          <Search size={15} />
          <input value={query} placeholder={t("repos.search")} aria-label={t("repos.search")} spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {section(
        "open",
        t("repos.open"),
        opened,
        true,
        <Button size="sm" variant="ghost" onClick={p.onCloseAll}>
          {t("repos.closeAll")}
        </Button>,
      )}
      {section("favorites", t("welcome.favorites"), favorites, false)}
      {section(
        "recent",
        t("welcome.recentLabel"),
        others,
        false,
        <Button size="sm" variant="ghost" onClick={() => p.onRemoveAll(others.map((r) => r.path))}>
          {t("repos.removeAll")}
        </Button>,
      )}
    </main>
  );
}
