import { useEffect, useId, useMemo, useRef, useState } from "react";
import { BookMarked, ChevronDown, GitFork, Lock, X } from "lucide-react";
import { useT } from "./i18n";
import type { RemoteRepo } from "./ipc";
import { groupByOwner } from "./lib/repos";

function RepoIcon({ repo }: { repo: RemoteRepo }) {
  const t = useT();
  if (repo.private) return <Lock size={13} aria-label={t("clone.isPrivate")} />;
  if (repo.fork) return <GitFork size={13} aria-label={t("clone.isFork")} />;
  return <BookMarked size={13} aria-hidden="true" />;
}

interface Props {
  label: string;
  /** `null` while the host is still being asked. */
  repos: RemoteRepo[] | null;
  chosen: RemoteRepo | null;
  onChoose: (repo: RemoteRepo | null) => void;
}

/** One field that shows the chosen repository; clicking or typing opens the list under it, grouped by owner. */
export function RepoSelect({ label, repos, chosen, onChoose }: Props) {
  const t = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = repos ?? [];
    return groupByOwner(q ? all.filter((r) => r.full_name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)) : all);
  }, [repos, query]);
  const flat = useMemo(() => groups.flatMap((g) => g.repos), [groups]);
  // What the arrows are on; the first match when that one is filtered out.
  const at = Math.max(0, flat.findIndex((r) => r.full_name === active));
  const current = flat[at];

  // Only the keyboard and opening scroll the list; the pointer is already where it points.
  const reveal = useRef(false);
  useEffect(() => {
    if (!open || !reveal.current) return;
    reveal.current = false;
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  });

  const show = () => {
    if (open) return;
    reveal.current = true;
    setActive(chosen?.full_name ?? null);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const choose = (repo: RemoteRepo) => {
    onChoose(repo);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      const next = flat[Math.min(flat.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
      reveal.current = true;
      setActive(next?.full_name ?? null);
    } else if (open && e.key === "Enter") {
      e.preventDefault();
      if (current) choose(current);
    } else if (open && e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (!open && chosen && (e.key === "Backspace" || e.key === "Delete")) {
      onChoose(null);
    }
  };

  const optionId = (r: RemoteRepo) => `${id}-${r.full_name}`;
  const showChosen = chosen && !query;
  return (
    <div className="field top">
      <label htmlFor={id}>{label}</label>
      <div className="repo-select">
        <div className="input-wrap repo-box">
          <input
            id={id}
            ref={input}
            className="input"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-activedescendant={open && current ? optionId(current) : undefined}
            aria-autocomplete="list"
            aria-description={chosen?.full_name}
            value={query}
            placeholder={chosen ? "" : t("clone.search")}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              show();
              setActive(null);
              setQuery(e.target.value);
            }}
            onMouseDown={() => (open ? close() : show())}
            onKeyDown={onKeyDown}
            onBlur={close}
          />
          {showChosen && (
            <div className="repo-chosen" aria-hidden="true">
              <RepoIcon repo={chosen} />
              <span className="rp-name">{chosen.name}</span>
            </div>
          )}
          {/* Pressing these keeps the caret in the field, so the list does not close under the pointer. */}
          <div className="repo-tools" onMouseDown={(e) => e.preventDefault()}>
            {chosen && (
              <button type="button" aria-label={t("clone.clear")} onClick={() => (onChoose(null), input.current?.focus())}>
                <X size={15} />
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => {
                input.current?.focus();
                if (open) close();
                else show();
              }}
            >
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
        {open && (
          <div id={`${id}-list`} ref={list} className="rp-list" role="listbox" aria-label={t("clone.list")} onMouseDown={(e) => e.preventDefault()}>
            {groups.map((g) => (
              <div key={g.owner} role="group" aria-label={g.owner}>
                <div className="rp-group">{g.owner}</div>
                {g.repos.map((r) => (
                  <button
                    key={r.full_name}
                    id={optionId(r)}
                    type="button"
                    tabIndex={-1}
                    role="option"
                    aria-selected={r.full_name === chosen?.full_name}
                    aria-current={r === current}
                    className={r === current ? "rp-item current" : "rp-item"}
                    title={r.description || r.full_name}
                    onMouseMove={() => setActive(r.full_name)}
                    onClick={() => choose(r)}
                  >
                    <RepoIcon repo={r} />
                    <span className="rp-name">{r.name}</span>
                  </button>
                ))}
              </div>
            ))}
            {flat.length === 0 && (
              <p className="muted small rp-empty">
                {repos === null ? t("clone.loading") : repos.length === 0 ? t("clone.none") : t("clone.noMatch")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
