import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Copy, Info, X } from "lucide-react";
import { IconButton } from "./Button";

type Kind = "info" | "success" | "error";

interface ToastItem {
  id: number;
  kind: Kind;
  title: string;
  detail?: string;
}

/** A message kept for the notifications panel after its toast has gone. */
export interface Notification extends ToastItem {
  /** Unix seconds. */
  time: number;
  read: boolean;
}

interface NotificationsApi {
  /** Newest first. */
  list: Notification[];
  read: (id: number) => void;
  readAll: () => void;
  remove: (id: number) => void;
  clear: () => void;
}

interface ToastApi {
  info: (title: string, detail?: string) => void;
  success: (title: string, detail?: string) => void;
  /** Errors stay until dismissed; they carry the raw message so it can be copied. */
  error: (title: string, detail?: string) => void;
}

const Ctx = createContext<ToastApi | null>(null);

const NotificationsCtx = createContext<NotificationsApi | null>(null);

const ICONS = { info: Info, success: CheckCircle2, error: AlertTriangle } as const;
const LIFETIME_MS: Record<Kind, number> = { info: 3500, success: 3500, error: 0 };
const MAX_VISIBLE = 4;
const MAX_KEPT = 100;

export { ICONS as TOAST_ICONS };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [kept, setKept] = useState<Notification[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);

  const push = useCallback((kind: Kind, title: string, detail?: string) => {
    const id = next.current++;
    setKept((l) => [{ id, kind, title, detail, time: Date.now() / 1000, read: false }, ...l].slice(0, MAX_KEPT));
    setItems((l) => {
      // A repeat of the toast already showing just stays; it does not stack up.
      if (l.some((t) => t.kind === kind && t.title === title && t.detail === detail)) return l;
      return [...l, { id, kind, title, detail }].slice(-MAX_VISIBLE);
    });
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      info: (t, d) => push("info", t, d),
      success: (t, d) => push("success", t, d),
      error: (t, d) => push("error", t, d),
    }),
    [push],
  );

  const notifications = useMemo<NotificationsApi>(
    () => ({
      list: kept,
      read: (id) => setKept((l) => l.map((n) => (n.id === id ? { ...n, read: true } : n))),
      readAll: () => setKept((l) => l.map((n) => ({ ...n, read: true }))),
      remove: (id) => setKept((l) => l.filter((n) => n.id !== id)),
      clear: () => setKept([]),
    }),
    [kept],
  );

  return (
    <Ctx.Provider value={api}>
      <NotificationsCtx.Provider value={notifications}>{children}</NotificationsCtx.Provider>
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <Toast key={t.id} item={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const Icon = ICONS[item.kind];
  const life = LIFETIME_MS[item.kind];
  useEffect(() => {
    if (!life) return;
    const t = window.setTimeout(onDismiss, life);
    return () => window.clearTimeout(t);
  }, [life, onDismiss]);

  const copy = () => void navigator.clipboard?.writeText(item.detail ?? item.title).catch(() => undefined);

  return (
    <div className={`toast toast-${item.kind}`} role={item.kind === "error" ? "alert" : "status"}>
      <Icon size={16} className="toast-icon" />
      <div className="toast-text">
        <strong>{item.title}</strong>
        {item.detail && <p className="selectable">{item.detail}</p>}
      </div>
      {item.kind === "error" && <IconButton icon={Copy} label="Copy error" size="sm" onClick={copy} />}
      <IconButton icon={X} label="Dismiss" size="sm" onClick={onDismiss} />
    </div>
  );
}

export function useToast(): ToastApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>");
  return api;
}

export function useNotifications(): NotificationsApi {
  const api = useContext(NotificationsCtx);
  if (!api) throw new Error("useNotifications must be used inside <ToastProvider>");
  return api;
}
