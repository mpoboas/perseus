import { type ReactNode, useCallback, useState } from "react";
import { Menu, type MenuItem } from "./Menu";

type Base = Extract<MenuItem, { label: string }>;

/** A menu entry that carries what it does. "-" is a divider; falsy entries are left out. */
export type PopEntry =
  | (Omit<Base, "id" | "submenu"> & { run?: () => void; submenu?: PopEntry[] })
  | "-"
  | ""
  | false
  | null
  | undefined;

/** Ids follow the position (`2`, `2.0`), and dividers never open, close or repeat. */
export function popItems(entries: readonly PopEntry[], prefix = ""): { items: MenuItem[]; runs: Map<string, () => void> } {
  const items: MenuItem[] = [];
  const runs = new Map<string, () => void>();
  entries.forEach((e, i) => {
    if (!e) return;
    const id = `${prefix}${i}`;
    const last = items[items.length - 1];
    if (e === "-") {
      if (last && !("separator" in last)) items.push({ id, separator: true });
      return;
    }
    const { run, submenu, ...rest } = e;
    if (run) runs.set(id, run);
    if (!submenu) {
      items.push({ ...rest, id });
      return;
    }
    const sub = popItems(submenu, `${id}.`);
    if (sub.items.length === 0) return;
    sub.runs.forEach((fn, key) => runs.set(key, fn));
    items.push({ ...rest, id, submenu: sub.items });
  });
  const end = items[items.length - 1];
  if (end && "separator" in end) items.pop();
  return { items, runs };
}

/** A context menu opened from anywhere with its entries inline. Render `node` once. */
export function usePopMenu(): { open: (x: number, y: number, entries: PopEntry[]) => void; node: ReactNode } {
  const [at, setAt] = useState<{ x: number; y: number; entries: PopEntry[] } | null>(null);
  const open = useCallback((x: number, y: number, entries: PopEntry[]) => setAt({ x, y, entries }), []);
  const close = useCallback(() => setAt(null), []);
  if (!at) return { open, node: null };
  const { items, runs } = popItems(at.entries);
  return {
    open,
    node: (
      <Menu
        x={at.x}
        y={at.y}
        minWidth={230}
        items={items}
        onClose={close}
        onPick={(id) => {
          close();
          runs.get(id)?.();
        }}
      />
    ),
  };
}
