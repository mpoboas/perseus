import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Search, SlidersHorizontal, X } from "lucide-react";
import type { CommitStore } from "./commitStore";
import { useT } from "./i18n";
import { findCommits } from "./lib/findCommits";
import { IconButton } from "./ui";

interface Props {
  store: CommitStore;
  /** Rows loaded so far: more can match while the history is still arriving. */
  count: number;
  onJump: (oid: string) => void;
  /** Dates, files and whole messages, which Git has to search. */
  onAdvanced: () => void;
  onClose: () => void;
}

const DEBOUNCE_MS = 150;

/** A search bar over the graph: finds by message, author or id, and steps from match to match. */
export function GraphSearch({ store, count, onJump, onAdvanced, onClose }: Props) {
  const t = useT();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  const jump = useRef(onJump);
  jump.current = onJump;

  useEffect(() => box.current?.focus(), []);
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(text), DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [text]);

  // `count` stands for the store's contents, which live outside React.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hits = useMemo(() => findCommits(store.rows, query), [store, count, query]);
  useEffect(() => {
    setAt(0);
    const first = findCommits(store.rows, query)[0];
    if (first !== undefined) jump.current(store.rows[first].oid);
  }, [query, store]);

  const step = (by: number) => {
    if (hits.length === 0) return;
    const next = (at + by + hits.length) % hits.length;
    setAt(next);
    onJump(store.rows[hits[next]].oid);
  };

  return (
    <div className="graph-search" role="search">
      <Search size={14} />
      <input
        ref={box}
        value={text}
        placeholder={t("find.placeholder")}
        aria-label={t("find.placeholder")}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            step(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      />
      {query.trim() && (
        <span className="graph-search-n" aria-live="polite">
          {hits.length > 0 ? t("find.count", { at: Math.min(at, hits.length - 1) + 1, total: hits.length }) : t("find.none")}
        </span>
      )}
      <IconButton icon={ArrowUp} size="sm" label={t("find.previous")} disabled={hits.length === 0} onClick={() => step(-1)} />
      <IconButton icon={ArrowDown} size="sm" label={t("find.next")} disabled={hits.length === 0} onClick={() => step(1)} />
      <IconButton icon={SlidersHorizontal} size="sm" label={t("find.advanced")} onClick={onAdvanced} />
      <IconButton icon={X} size="sm" label={t("find.close")} onClick={onClose} />
    </div>
  );
}
