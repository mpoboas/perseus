import { useState } from "react";
import { ChevronDown, GitBranch, Plus, Search, X } from "lucide-react";
import type { RecentRepo } from "./ipc";
import { useT } from "./i18n";
import { tabLabel } from "./lib/repos";
import { useBinding } from "./lib/shortcuts";
import type { Tab } from "./RepoTabs";
import { IconButton, PopoverButton } from "./ui";

interface Props {
  tabs: Tab[];
  activePath: string | null;
  recents: RecentRepo[];
  /** The New Tab page, when it is open as a tab. */
  newTab: { active: boolean; onSelect: () => void; onClose: () => void } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (tab: Tab) => void;
  onClose: (tab: Tab) => void;
}

/** Every open tab in a searchable list, for when there are more than fit in the row. */
export function TabList({ tabs, activePath, recents, newTab, open, onOpenChange, onSelect, onClose }: Props) {
  const t = useT();
  const shortcut = useBinding("tabList");
  return (
    <PopoverButton
      align="end"
      width={300}
      label={t("tabs.list")}
      open={open}
      onOpenChange={onOpenChange}
      render={(props) => <IconButton icon={ChevronDown} label={t("tabs.list")} shortcut={shortcut} {...props} />}
    >
      {(close) => (
        <Rows
          rows={[
            ...tabs.map((tab) => ({
              id: tab.path,
              label: tabLabel(tab, recents),
              hint: tab.path,
              active: tab.path === activePath,
              select: () => onSelect(tab),
              remove: () => onClose(tab),
            })),
            ...(newTab ? [{ id: "", label: t("tabs.new"), hint: "", active: newTab.active, select: newTab.onSelect, remove: newTab.onClose }] : []),
          ]}
          close={close}
        />
      )}
    </PopoverButton>
  );
}

interface RowData {
  id: string;
  label: string;
  hint: string;
  active: boolean;
  select: () => void;
  remove: () => void;
}

function Rows({ rows, close }: { rows: RowData[]; close: () => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => `${r.label} ${r.hint}`.toLowerCase().includes(q));
  const pick = (r: RowData | undefined) => {
    if (!r) return;
    close();
    r.select();
  };
  return (
    <>
      <label className="pk-search">
        <Search size={15} />
        <input
          data-autofocus
          data-stop
          value={query}
          placeholder={t("tabs.search")}
          aria-label={t("tabs.search")}
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && pick(shown[0])}
        />
      </label>
      <div className="pk-head">{t("tabs.open")}</div>
      <div className="popover-scroll">
        {shown.map((r) => (
          <div key={r.id} className="pk-row">
            <button data-stop className={r.active ? "pk-item current" : "pk-item"} title={r.hint || undefined} onClick={() => pick(r)}>
              {r.id ? <GitBranch size={14} className="pk-icon" /> : <Plus size={14} className="pk-icon" />}
              <span className="pk-name">{r.label}</span>
            </button>
            <button className="pk-star pk-close" aria-label={t("tabs.close", { name: r.label })} onClick={r.remove}>
              <X size={14} />
            </button>
          </div>
        ))}
        {shown.length === 0 && <div className="pk-empty">{t("tabs.none")}</div>}
      </div>
    </>
  );
}
