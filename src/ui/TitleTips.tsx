import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const DELAY_MS = 300;
const MARGIN = 6;

/**
 * Shows every `title` attribute in the app's own tooltip instead of the system's slow, pale one.
 * The attribute is taken off while the pointer is over its element, so the two never show together.
 */
export function TitleTips() {
  const [tip, setTip] = useState<{ text: string; x: number; top: number; bottom: number } | null>(null);

  useEffect(() => {
    let host: Element | null = null;
    let text = "";
    let timer = 0;

    const release = () => {
      window.clearTimeout(timer);
      // A new title set meanwhile wins over the one that was put aside.
      if (host && !host.hasAttribute("title")) host.setAttribute("title", text);
      host = null;
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest("[title]") : null;
      if (host && e.target instanceof Node && host.contains(e.target) && (!el || el === host || el.contains(host))) return;
      release();
      const found = el?.getAttribute("title");
      if (!el || !found) return;
      host = el;
      text = found;
      el.removeAttribute("title");
      timer = window.setTimeout(() => {
        if (!el.isConnected) return release();
        const r = el.getBoundingClientRect();
        setTip({ text: el.getAttribute("title") ?? text, x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
      }, DELAY_MS);
    };
    const down = () => {
      window.clearTimeout(timer);
      setTip(null);
    };
    document.addEventListener("pointerover", over, true);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("wheel", down, { capture: true, passive: true });
    document.documentElement.addEventListener("pointerleave", release);
    return () => {
      release();
      document.removeEventListener("pointerover", over, true);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("wheel", down, true);
      document.documentElement.removeEventListener("pointerleave", release);
    };
  }, []);

  if (!tip) return null;
  return createPortal(
    <div
      role="tooltip"
      className="tooltip"
      style={{ left: tip.x, top: tip.bottom + 8 }}
      ref={(el) => {
        if (!el) return;
        // Above when there is no room below; never past the sides.
        if (tip.bottom + 8 + el.offsetHeight > window.innerHeight - MARGIN) el.style.top = `${tip.top - 8 - el.offsetHeight}px`;
        const half = el.offsetWidth / 2;
        el.style.left = `${Math.max(MARGIN + half, Math.min(tip.x, window.innerWidth - MARGIN - half))}px`;
      }}
    >
      <span>{tip.text}</span>
    </div>,
    document.body,
  );
}
