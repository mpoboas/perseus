import { type ReactNode, useEffect, useRef, useState } from "react";
import { Folder, FolderKanban, GitBranch, Pencil, Plus, Star, X } from "lucide-react";
import type { RecentRepo } from "./ipc";
import { useT } from "./i18n";
import { tabLabel } from "./lib/repos";
import { isMac, useBinding } from "./lib/shortcuts";
import { TabList } from "./TabList";
import { IconButton, Menu, type MenuItem, Tooltip } from "./ui";
import { WindowControls } from "./WindowControls";

export interface Tab {
  path: string;
  name: string;
}

interface Props {
  tabs: Tab[];
  /** The repository in front; null while another page is. */
  activePath: string | null;
  /** The recent list, which knows each repository's alias and whether it is a favorite. */
  recents: RecentRepo[];
  onSelect: (tab: Tab) => void;
  onClose: (tab: Tab) => void;
  onCloseOthers: (tab: Tab) => void;
  onRename: (tab: Tab) => void;
  onToggleFavorite: (tab: Tab, favorite: boolean) => void;
  /** Dragging a tab puts it at another place in the row. */
  onMove: (path: string, to: number) => void;
  /** The folder button: every repository in one page. */
  managing: boolean;
  onManage: () => void;
  /** The New Tab page, when it is open as a tab. */
  newTab: { active: boolean; onSelect: () => void; onClose: () => void } | null;
  onNew: () => void;
  listOpen: boolean;
  onListOpen: (open: boolean) => void;
  /** What sits at the right end of the row (notifications, settings, the active profile). */
  end?: ReactNode;
}

const DRAG_THRESHOLD = 6;

/** One tab per repository the user keeps open. Switching reopens it; sizes and picks are remembered. */
export function RepoTabs(p: Props) {
  const { tabs, activePath, recents, newTab } = p;
  const t = useT();
  const [menu, setMenu] = useState<{ x: number; y: number; tab: Tab } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const drag = useRef<{ path: string; x: number; moved: boolean } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const newKey = useBinding("newTab");
  const mac = isMac();
  const favorite = (tab: Tab) => recents.some((r) => r.path === tab.path && r.favorite);

  // With more tabs than fit, the active one must not stay out of sight.
  useEffect(() => {
    list.current?.querySelector(".repo-tab.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activePath, tabs.length, newTab?.active]);

  const items = (tab: Tab): MenuItem[] => [
    { id: "rename", label: t("tabs.rename"), icon: Pencil },
    { id: "favorite", label: t(favorite(tab) ? "tabs.unfavorite" : "tabs.favorite"), icon: Star },
    { id: "sep", separator: true },
    { id: "close", label: t("tabs.closeOne"), icon: X },
    { id: "others", label: t("tabs.closeOthers"), disabled: tabs.length < 2 },
  ];

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !list.current) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < DRAG_THRESHOLD) return;
      d.moved = true;
      setDragging(d.path);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // It takes a neighbour's place once the pointer is past that neighbour's middle, so tabs of
    // different widths do not swap back and forth under a still pointer.
    const boxes = [...list.current.querySelectorAll<HTMLElement>("[data-tab]")].map((el) => el.getBoundingClientRect());
    const from = tabs.findIndex((x) => x.path === d.path);
    const middle = (i: number) => boxes[i].left + boxes[i].width / 2;
    let to = from;
    while (to < boxes.length - 1 && e.clientX > middle(to + 1)) to++;
    while (to > 0 && e.clientX < middle(to - 1)) to--;
    if (to !== from) p.onMove(d.path, to);
  };
  const endDrag = () => {
    setDragging(null);
    // Kept until after the click this release causes, which must not select the tab again.
    window.setTimeout(() => (drag.current = null), 0);
  };

  return (
    <div className={mac ? "repo-tabs mac" : "repo-tabs"} data-tauri-drag-region>
      <IconButton icon={FolderKanban} label={t("repos.title")} className="tabs-open" active={p.managing} onClick={p.onManage} />
      <div className="repo-tab-list" role="tablist" aria-label={t("tabs.open")} ref={list}>
        {tabs.map((tab) => {
          const label = tabLabel(tab, recents);
          const active = tab.path === activePath;
          const Icon = favorite(tab) ? Star : GitBranch;
          return (
            <Tooltip
              key={tab.path}
              label={
                <span className="tab-card">
                  <strong>
                    <Icon size={13} /> {label}
                  </strong>
                  <span>
                    <Folder size={13} /> {tab.path}
                  </span>
                </span>
              }
            >
              <div
                data-tab
                className={`repo-tab${active ? " active" : ""}${dragging === tab.path ? " dragging" : ""}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, tab });
                }}
                onAuxClick={(e) => e.button === 1 && p.onClose(tab)}
                onPointerDown={(e) => {
                  if (e.button === 0) drag.current = { path: tab.path, x: e.clientX, moved: false };
                }}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              >
                <button
                  role="tab"
                  aria-selected={active}
                  className="repo-tab-main"
                  onClick={() => !drag.current?.moved && p.onSelect(tab)}
                  onDoubleClick={() => p.onRename(tab)}
                >
                  <Icon size={13} className={favorite(tab) ? "tab-star" : undefined} />
                  <span>{label}</span>
                </button>
                <button className="repo-tab-close" aria-label={t("tabs.close", { name: label })} onClick={() => p.onClose(tab)}>
                  <X size={14} strokeWidth={2.5} />
                </button>
              </div>
            </Tooltip>
          );
        })}
        {newTab && (
          <div className={newTab.active ? "repo-tab active" : "repo-tab"} onAuxClick={(e) => e.button === 1 && newTab.onClose()}>
            <button role="tab" aria-selected={newTab.active} className="repo-tab-main" onClick={newTab.onSelect}>
              <span>{t("tabs.new")}</span>
            </button>
            <button className="repo-tab-close" aria-label={t("tabs.close", { name: t("tabs.new") })} onClick={newTab.onClose}>
              <X size={14} strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>
      <IconButton icon={Plus} label={t("tabs.new")} shortcut={newKey} onClick={p.onNew} />
      <div className="repo-tabs-drag" data-tauri-drag-region />
      <div className="repo-tabs-end">
        <TabList
          tabs={tabs}
          activePath={activePath}
          recents={recents}
          newTab={newTab}
          open={p.listOpen}
          onOpenChange={p.onListOpen}
          onSelect={p.onSelect}
          onClose={p.onClose}
        />
        {p.end}
      </div>
      {!mac && <WindowControls />}
      {menu && (
        <Menu
          x={menu.x}
          y={menu.y}
          items={items(menu.tab)}
          onClose={() => setMenu(null)}
          onPick={(id) => {
            const tab = menu.tab;
            setMenu(null);
            if (id === "rename") p.onRename(tab);
            else if (id === "favorite") p.onToggleFavorite(tab, !favorite(tab));
            else if (id === "close") p.onClose(tab);
            else if (id === "others") p.onCloseOthers(tab);
          }}
        />
      )}
    </div>
  );
}
