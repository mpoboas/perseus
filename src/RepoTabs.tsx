import { type ReactNode, useEffect, useRef, useState } from "react";
import { ChevronDown, FolderOpen, GitBranch, Pencil, Plus, Star, X } from "lucide-react";
import type { RecentRepo } from "./ipc";
import { useT } from "./i18n";
import { tabLabel } from "./lib/repos";
import { isMac } from "./lib/shortcuts";
import { IconButton, Menu, MenuButton, type MenuItem } from "./ui";
import { WindowControls } from "./WindowControls";

export interface Tab {
  path: string;
  name: string;
}

interface Props {
  tabs: Tab[];
  activePath: string | null;
  /** The recent list, which knows each repository's alias and whether it is a favorite. */
  recents: RecentRepo[];
  onSelect: (tab: Tab) => void;
  onClose: (tab: Tab) => void;
  onCloseOthers: (tab: Tab) => void;
  onRename: (tab: Tab) => void;
  onToggleFavorite: (tab: Tab, favorite: boolean) => void;
  onNew: () => void;
  /** What sits at the right end of the row (settings, the active profile). */
  end?: ReactNode;
}

/** One tab per repository the user keeps open. Switching reopens it; sizes and picks are remembered. */
export function RepoTabs({ tabs, activePath, recents, onSelect, onClose, onCloseOthers, onRename, onToggleFavorite, onNew, end }: Props) {
  const t = useT();
  const [menu, setMenu] = useState<{ x: number; y: number; tab: Tab } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const mac = isMac();
  const favorite = (tab: Tab) => recents.some((r) => r.path === tab.path && r.favorite);

  // With more tabs than fit, the active one must not stay out of sight.
  useEffect(() => {
    list.current?.querySelector(".repo-tab.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activePath, tabs.length]);

  const items = (tab: Tab): MenuItem[] => [
    { id: "rename", label: "Rename…", icon: Pencil },
    { id: "favorite", label: favorite(tab) ? "Remove from favorites" : "Add to favorites", icon: Star },
    { id: "sep", separator: true },
    { id: "close", label: "Close", icon: X },
    { id: "others", label: "Close other tabs", disabled: tabs.length < 2 },
  ];

  return (
    <div className={mac ? "repo-tabs mac" : "repo-tabs"} data-tauri-drag-region>
      <IconButton icon={FolderOpen} label={t("tb.open")} className="tabs-open" onClick={onNew} />
      <div className="repo-tab-list" role="tablist" aria-label="Open repositories" ref={list}>
        {tabs.map((tab) => {
          const label = tabLabel(tab, recents);
          return (
            <div
              key={tab.path}
              className={tab.path === activePath ? "repo-tab active" : "repo-tab"}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ x: e.clientX, y: e.clientY, tab });
              }}
              onAuxClick={(e) => e.button === 1 && onClose(tab)}
            >
              <button
                role="tab"
                aria-selected={tab.path === activePath}
                className="repo-tab-main"
                title={label === tab.name ? tab.path : `${tab.name} (${tab.path})`}
                onClick={() => onSelect(tab)}
                onDoubleClick={() => onRename(tab)}
              >
                {favorite(tab) ? <Star size={13} className="tab-star" /> : <GitBranch size={13} />}
                <span>{label}</span>
              </button>
              <button className="repo-tab-close" aria-label={`Close ${label}`} onClick={() => onClose(tab)}>
                <X size={14} strokeWidth={2.5} />
              </button>
            </div>
          );
        })}
      </div>
      <IconButton icon={Plus} label="Open another repository" onClick={onNew} />
      <div className="repo-tabs-drag" data-tauri-drag-region />
      <div className="repo-tabs-end">
        {tabs.length > 1 && (
          <MenuButton
            align="end"
            minWidth={220}
            items={tabs.map((tab) => ({ id: tab.path, label: tabLabel(tab, recents), checked: tab.path === activePath }))}
            onPick={(path) => {
              const tab = tabs.find((x) => x.path === path);
              if (tab) onSelect(tab);
            }}
            render={({ open: _open, ...props }) => <IconButton icon={ChevronDown} label={t("tabs.all")} {...props} />}
          />
        )}
        {end}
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
            if (id === "rename") onRename(tab);
            else if (id === "favorite") onToggleFavorite(tab, !favorite(tab));
            else if (id === "close") onClose(tab);
            else if (id === "others") onCloseOthers(tab);
          }}
        />
      )}
    </div>
  );
}
