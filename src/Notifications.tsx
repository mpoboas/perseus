import { useState } from "react";
import { Bell, Check, CheckCheck, Trash2 } from "lucide-react";
import { useT } from "./i18n";
import { relativeTime } from "./lib/format";
import { EmptyState, IconButton, PopoverButton, Segmented } from "./ui";
import { TOAST_ICONS, useNotifications } from "./ui/Toast";

/** What the app said since it started, for a message that was missed or went by too fast. */
export function Notifications() {
  const t = useT();
  const { list, read, readAll, remove, clear } = useNotifications();
  const [show, setShow] = useState<"all" | "error">("all");
  const unread = list.some((n) => !n.read && n.kind === "error");
  const shown = show === "all" ? list : list.filter((n) => n.kind === "error");
  return (
    <PopoverButton
      align="end"
      width={380}
      label={t("notify.title")}
      render={(props) => (
        <IconButton icon={Bell} label={t("notify.title")} badge={unread && <span className="bell-dot" aria-label={t("notify.unread")} />} {...props} />
      )}
    >
      {() => (
        <>
          <header className="notify-head">
            <Segmented
              label={t("notify.show")}
              value={show}
              options={[
                { value: "all", label: t("notify.all") },
                { value: "error", label: t("notify.errors") },
              ]}
              onChange={setShow}
            />
            <span className="grow" />
            <IconButton icon={CheckCheck} size="sm" label={t("notify.readAll")} disabled={list.every((n) => n.read)} onClick={readAll} />
            <IconButton icon={Trash2} size="sm" label={t("notify.clear")} disabled={list.length === 0} onClick={clear} />
          </header>
          {shown.length === 0 ? (
            <EmptyState icon={Bell} title={t("notify.none")} />
          ) : (
            <ul className="notify-list popover-scroll">
              {shown.map((n) => {
                const Icon = TOAST_ICONS[n.kind];
                return (
                  <li key={n.id} className={n.read ? "notify" : "notify unread"}>
                    <Icon size={15} className={`notify-${n.kind}`} />
                    <div className="notify-text">
                      <strong>{n.title}</strong>
                      {n.detail && <p className="selectable">{n.detail}</p>}
                      <span className="muted">{relativeTime(n.time)}</span>
                    </div>
                    {!n.read && <IconButton icon={Check} size="sm" label={t("notify.read")} onClick={() => read(n.id)} />}
                    <IconButton icon={Trash2} size="sm" label={t("notify.remove")} onClick={() => remove(n.id)} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </PopoverButton>
  );
}
