import { type ReactElement, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface PopoverProps {
  /** The element it hangs from. Clicking it is left to that element, which toggles. */
  anchor: HTMLElement;
  align?: "start" | "center" | "end";
  width: number;
  label: string;
  className?: string;
  role?: "dialog" | "menu";
  onClose: () => void;
  children: ReactNode;
}

const MARGIN = 6;

/** A panel under a button for more than a plain list of commands. Closes on Escape and on a click elsewhere. */
export function Popover({ anchor, align = "start", width, label, className, role = "dialog", onClose, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0, maxHeight: 400 });
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const left = align === "start" ? r.left : align === "end" ? r.right - width : r.left + r.width / 2 - width / 2;
      setPos({
        left: Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN)),
        top: r.bottom + MARGIN,
        maxHeight: window.innerHeight - r.bottom - MARGIN * 2,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor, align, width]);

  useEffect(() => {
    const el = ref.current;
    (el?.querySelector<HTMLElement>("[data-autofocus]") ?? el)?.focus();
    const away = (e: PointerEvent) => {
      const t = e.target as Element;
      // A menu opened from inside the panel lives next to it in the document, not in it.
      if (!el?.contains(t) && !anchor.contains(t) && !t.closest?.(".menu")) close.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".menu")) return;
      e.stopPropagation();
      close.current();
      anchor.focus();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [anchor]);

  /** Up and down walk the panel's own list of choices. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const stops = [...(ref.current?.querySelectorAll<HTMLElement>("[data-stop]:not(:disabled)") ?? [])];
    if (stops.length === 0) return;
    e.preventDefault();
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[Math.max(0, Math.min(stops.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))].focus();
  };

  return createPortal(
    <div
      ref={ref}
      className={className ? `popover ${className}` : "popover"}
      role={role}
      aria-label={label}
      tabIndex={-1}
      style={{ ...pos, width }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body,
  );
}

interface PopoverButtonProps extends Omit<PopoverProps, "anchor" | "onClose" | "children"> {
  /** Lets the owner open it too (a keyboard shortcut); leave both out to let the button decide alone. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  render: (props: {
    ref: (el: HTMLButtonElement | null) => void;
    onClick: () => void;
    "aria-haspopup": "dialog" | "menu";
    "aria-expanded": boolean;
  }) => ReactElement;
  children: (close: () => void) => ReactNode;
}

/** A trigger that opens a `Popover` under itself. */
export function PopoverButton({ open, onOpenChange, render, children, ...rest }: PopoverButtonProps) {
  const [own, setOwn] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const shown = open ?? own;
  const change = (next: boolean) => {
    setOwn(next);
    onOpenChange?.(next);
  };
  return (
    <>
      {render({ ref: setAnchor, onClick: () => change(!shown), "aria-haspopup": rest.role ?? "dialog", "aria-expanded": shown })}
      {shown && anchor && (
        <Popover anchor={anchor} onClose={() => change(false)} {...rest}>
          {children(() => change(false))}
        </Popover>
      )}
    </>
  );
}
