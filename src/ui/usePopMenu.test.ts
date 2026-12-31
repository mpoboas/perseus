import { describe, expect, it, vi } from "vitest";
import { popItems } from "./usePopMenu";

describe("popItems", () => {
  it("leaves out what does not apply and never shows a stray divider", () => {
    const { items } = popItems(["-", { label: "One" }, "-", false, "-", { label: "Two" }, null, "-"]);
    expect(items.map((i) => ("label" in i ? i.label : "-"))).toEqual(["One", "-", "Two"]);
  });

  it("runs the entry that was picked, also inside a flyout, and drops empty flyouts", () => {
    const run = vi.fn();
    const { items, runs } = popItems([{ label: "Empty", submenu: [false] }, { label: "More", submenu: [false, { label: "Deep", run }] }]);
    expect(items).toHaveLength(1);
    const more = items[0];
    const deep = "submenu" in more ? more.submenu?.[0] : undefined;
    runs.get(deep?.id ?? "")?.();
    expect(run).toHaveBeenCalledOnce();
  });
});
