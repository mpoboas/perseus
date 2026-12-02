import { useEffect, useState } from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** Minimize, maximize/restore and close for the frameless window (Windows and Linux). */
export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    try {
      const win = getCurrentWindow();
      const sync = () => void win.isMaximized().then((m) => !gone && setMaximized(m)).catch(() => undefined);
      sync();
      void win
        .onResized(sync)
        .then((un) => (gone ? un() : (off = un)))
        .catch(() => undefined);
    } catch {
      // Not running inside Tauri (a plain browser): the buttons simply do nothing.
    }
    return () => {
      gone = true;
      off?.();
    };
  }, []);

  const run = (f: (w: ReturnType<typeof getCurrentWindow>) => Promise<void>) => () => {
    try {
      void f(getCurrentWindow()).catch(() => undefined);
    } catch {
      // see above
    }
  };

  return (
    <div className="win-controls">
      <button type="button" className="win-btn" aria-label="Minimize" title="Minimize" onClick={run((w) => w.minimize())}>
        <Minus size={15} />
      </button>
      <button
        type="button"
        className="win-btn"
        aria-label={maximized ? "Restore" : "Maximize"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={run((w) => w.toggleMaximize())}
      >
        {maximized ? <Copy size={13} /> : <Square size={12} />}
      </button>
      <button type="button" className="win-btn win-close" aria-label="Close window" title="Close window" onClick={run((w) => w.close())}>
        <X size={16} />
      </button>
    </div>
  );
}
