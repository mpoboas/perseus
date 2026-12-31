/** Pieces shared by every section of the sidebar: headers, the row with its hover buttons, and which sections show. */
import { type ComponentType, type ReactNode, useState } from "react";
import { ChevronDown, ChevronRight, EllipsisVertical, Eye, EyeOff, Plus } from "lucide-react";
import { usePref } from "./lib/prefs";
import { repoKey } from "./settings/keys";
import { Menu, type MenuItem, Tooltip } from "./ui";

type IconType = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

/** Every section, top to bottom, with the name its context menu gives it. */
export const SIDE_SECTIONS: { id: string; title: string }[] = [
  { id: "local", title: "Local" },
  { id: "remote", title: "Remote" },
  { id: "pulls", title: "Pull requests" },
  { id: "issues", title: "Issues" },
  { id: "stashes", title: "Stashes" },
  { id: "submodules", title: "Submodules" },
  { id: "flow", title: "Gitflow" },
  { id: "worktrees", title: "Worktrees" },
  { id: "lfs", title: "Git LFS" },
  { id: "tags", title: "Tags" },
];

/** Sections that start open; every other one starts collapsed. */
const OPEN_BY_DEFAULT = new Set(["local"]);

export interface HeadMenuExtra {
  id: string;
  label: string;
  run: () => void;
}

/** Which sections are open (remembered per repository) and which are shown at all, plus the header menu. */
export function useSections(repoPath: string) {
  const [openMap, setOpenMap] = usePref<Record<string, boolean>>(repoKey(repoPath, "sidebarOpen"), {});
  const [off, setOff] = usePref<Record<string, boolean>>("sidebar.hiddenSections", {});
  const [at, setAt] = useState<{ id: string; x: number; y: number; extra: HeadMenuExtra[] } | null>(null);

  const isOpen = (id: string) => openMap[id] ?? OPEN_BY_DEFAULT.has(id);
  const open = (id: string) => setOpenMap((o) => ({ ...o, [id]: true }));
  const toggle = (id: string) => setOpenMap((o) => ({ ...o, [id]: !(o[id] ?? OPEN_BY_DEFAULT.has(id)) }));
  const maximize = (id: string) => setOpenMap(Object.fromEntries(SIDE_SECTIONS.map((s) => [s.id, s.id === id])));

  const items = (): MenuItem[] => [
    { id: "maximize", label: "Maximize this section" },
    ...(at && at.extra.length > 0
      ? [{ id: "sep-extra", separator: true as const }, ...at.extra.map((e) => ({ id: e.id, label: e.label }))]
      : []),
    { id: "sep-sections", separator: true },
    { id: "head-sections", section: "Visible sections" },
    ...SIDE_SECTIONS.map((s) => ({ id: `show:${s.id}`, label: s.title, checked: !off[s.id] })),
  ];

  return {
    isOpen,
    open,
    toggle,
    maximize,
    shows: (id: string) => !off[id],
    openMenu: (id: string, x: number, y: number, extra: HeadMenuExtra[] = []) => setAt({ id, x, y, extra }),
    menu: at && (
      <Menu
        x={at.x}
        y={at.y}
        items={items()}
        onClose={() => setAt(null)}
        onPick={(pick) => {
          setAt(null);
          if (pick === "maximize") maximize(at.id);
          else if (pick.startsWith("show:")) {
            const id = pick.slice(5);
            setOff((o) => ({ ...o, [id]: !o[id] }));
          } else at.extra.find((e) => e.id === pick)?.run();
        }}
      />
    ),
  };
}

export type Sections = ReturnType<typeof useSections>;

interface HeadProps {
  sections: Sections;
  id: string;
  title: string;
  icon: IconType;
  count: number;
  /** Shown open whatever the saved state says (while filtering). */
  forceOpen?: boolean;
  /** The green plus that takes the count's place on hover. */
  add?: { label: string; run: () => void; disabled?: boolean };
  menuExtra?: HeadMenuExtra[];
}

/** Click opens or closes the section, double click leaves only this one open, right click chooses what shows. */
export function SideHead({ sections, id, title, icon: Icon, count, forceOpen, add, menuExtra }: HeadProps) {
  const open = forceOpen || sections.isOpen(id);
  return (
    <div className={add ? "side-head-wrap has-add" : "side-head-wrap"}>
      <button
        className="side-head"
        aria-expanded={open}
        onClick={() => sections.toggle(id)}
        onDoubleClick={() => sections.maximize(id)}
        onContextMenu={(e) => {
          e.preventDefault();
          sections.openMenu(id, e.clientX, e.clientY, menuExtra);
        }}
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <Icon size={16} />
        <span>{title}</span>
        <span className="side-count">{count}</span>
      </button>
      {add && (
        <Tooltip label={add.label}>
          <button className="side-add" aria-label={add.label} disabled={add.disabled} onClick={add.run}>
            <Plus size={13} strokeWidth={2.5} />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

interface ItemProps {
  children: ReactNode;
  /** The eye in the left gutter: whether the graph shows this, and what a click changes it to. */
  eye?: { visible: boolean; pinned?: boolean; name: string; onChange: (visible: boolean) => void };
  /** The three dots at the right open the same menu as a right click. */
  menu?: { label: string; open: (x: number, y: number) => void };
  className?: string;
}

/** A sidebar row with the buttons that appear beside it on hover. The row itself is the child. */
export function SideItem({ children, eye, menu, className }: ItemProps) {
  const eyeLabel = eye && `${eye.visible ? "Hide" : "Show"} ${eye.name} in the graph`;
  return (
    <div
      className={`side-item${eye ? " has-eye" : ""}${menu ? " has-more" : ""}${className ? ` ${className}` : ""}`}
      onContextMenu={
        menu &&
        ((e) => {
          e.preventDefault();
          menu.open(e.clientX, e.clientY);
        })
      }
    >
      {children}
      {eye && eyeLabel && (
        <Tooltip label={eyeLabel}>
          <button
            className={`side-eye${eye.pinned || !eye.visible ? " pinned" : ""}`}
            aria-label={eyeLabel}
            onClick={() => eye.onChange(!eye.visible)}
          >
            {eye.visible ? <Eye size={14} /> : <EyeOff size={14} />}
          </button>
        </Tooltip>
      )}
      {menu && (
        <Tooltip label={menu.label}>
          <button
            className="side-more"
            aria-label={menu.label}
            aria-haspopup="menu"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              menu.open(r.left, r.bottom + 2);
            }}
          >
            <EllipsisVertical size={15} />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
