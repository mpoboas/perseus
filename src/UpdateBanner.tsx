import { useEffect, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import { useT, type TFunction } from "./i18n";
import { usePref } from "./lib/prefs";
import { AUTO_CHECK_KEY, CHECK_INTERVAL_MS, FIRST_CHECK_DELAY_MS, appVersion, updater, useUpdateState } from "./lib/updater";
import { Section, CheckRow, Row } from "./settings/fields";
import { Button, IconButton, Spinner, useToast } from "./ui";

type Toasts = ReturnType<typeof useToast>;

/** "Check for updates" from Settings or the command palette: the banner shows an update, a toast the rest. */
export async function checkForUpdatesNow(t: TFunction, toast: Toasts) {
  try {
    const found = await updater.check(true);
    if (!found && updater.get().phase === "current") toast.success(t("update.upToDate"));
  } catch (e) {
    toast.error(t("update.checkFailed"), String(e));
  }
}

/**
 * The quiet notice that a new version is ready, bottom right above the status bar. It also runs the
 * automatic checks (shortly after start-up, then every few hours) unless they are turned off.
 */
export function UpdateBanner() {
  const t = useT();
  const state = useUpdateState();
  const [auto] = usePref<boolean>(AUTO_CHECK_KEY, true);

  useEffect(() => {
    if (!auto) return;
    const first = window.setTimeout(() => void updater.check(), FIRST_CHECK_DELAY_MS);
    const every = window.setInterval(() => void updater.check(), CHECK_INTERVAL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [auto]);

  const failedInstall = state.phase === "error" && !!state.version;
  if (!(state.phase === "available" && !state.dismissed) && state.phase !== "installing" && !failedInstall) return null;

  return (
    <div className="update-banner" role="status">
      {state.phase === "installing" ? <Spinner size={16} /> : <Download size={16} className="update-banner-icon" />}
      <div className="update-banner-text">
        <strong>
          {state.phase === "installing" ? t("update.installing", { version: state.version ?? "" }) : t("update.available", { version: state.version ?? "" })}
        </strong>
        {failedInstall && <p className="selectable">{t("update.installFailed", { error: state.error ?? "" })}</p>}
      </div>
      {state.phase !== "installing" && (
        <>
          <Button size="sm" variant="primary" icon={failedInstall ? RefreshCw : undefined} onClick={() => void updater.install()}>
            {failedInstall ? t("update.retry") : t("update.restart")}
          </Button>
          <IconButton icon={X} label={t("update.later")} size="sm" onClick={updater.dismiss} />
        </>
      )}
    </div>
  );
}

/** Settings → General → Updates. */
export function UpdatesSection() {
  const t = useT();
  const toast = useToast();
  const state = useUpdateState();
  const [auto, setAuto] = usePref<boolean>(AUTO_CHECK_KEY, true);
  const [version, setVersion] = useState("");

  useEffect(() => {
    appVersion().then(setVersion, () => undefined);
  }, []);

  return (
    <Section title={t("update.section")}>
      <Row label={t("update.version", { version })} hint={state.phase === "available" ? t("update.available", { version: state.version ?? "" }) : undefined}>
        <Button loading={state.phase === "checking"} onClick={() => void checkForUpdatesNow(t, toast)}>
          {t("update.check")}
        </Button>
      </Row>
      <CheckRow label={t("update.auto")} checked={auto} hint={t("update.autoHint")} onChange={setAuto} />
    </Section>
  );
}
