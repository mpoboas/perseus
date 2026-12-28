import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, LogIn } from "lucide-react";
import {
  type OAuthKind,
  type OAuthPreset,
  type Profile,
  type SignInCode,
  type SignInRequest,
  oauthCancel,
  oauthPresets,
  oauthSignIn,
} from "./ipc";
import { useT } from "./i18n";
import { Button, Dialog, Spinner } from "./ui";

/** One sign-in at a time: starting, the code to show, cancelling. Leaving the screen stops the polling. */
function useDeviceFlow(onDone: (profileId: string) => void | Promise<void>, onError: (message: string) => void) {
  const [flow, setFlow] = useState<{ id: number; host: string; code: SignInCode | null } | null>(null);
  const active = useRef<number | null>(null);
  const handlers = useRef({ onDone, onError });
  handlers.current = { onDone, onError };

  const cancel = useCallback(() => {
    if (active.current !== null) void oauthCancel(active.current);
    active.current = null;
    setFlow(null);
  }, []);

  const start = useCallback(async (request: SignInRequest) => {
    const { flowId, done } = oauthSignIn(request, (code) => {
      if (active.current === flowId) setFlow({ id: flowId, host: request.host, code });
    });
    active.current = flowId;
    setFlow({ id: flowId, host: request.host, code: null });
    try {
      const profileId = await done;
      if (active.current === flowId) await handlers.current.onDone(profileId);
    } catch (e) {
      if (active.current === flowId) handlers.current.onError(String(e).replace(/^Error:\s*/, ""));
    } finally {
      if (active.current === flowId) {
        active.current = null;
        setFlow(null);
      }
    }
  }, []);

  useEffect(() => cancel, [cancel]);
  return { flow, start, cancel };
}

/** The code to enter on the provider's page, with what Perseus already did for the user. */
function FlowProgress({ host, code }: { host: string; code: SignInCode | null }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  if (!code) {
    return (
      <p className="muted">
        <Spinner size={12} /> {t("signin.contacting", { host })}
      </p>
    );
  }
  const onClipboard = copied || code.copied;
  const copy = () =>
    void navigator.clipboard.writeText(code.user_code).then(
      () => setCopied(true),
      () => undefined, // the code is on screen anyway
    );
  return (
    <>
      <p>{t(code.opened ? (onClipboard ? "signin.paste" : "signin.enter") : "signin.openPage", { host })}</p>
      <div className="device-code">
        <code className="selectable">{code.user_code}</code>
        <Button size="sm" icon={onClipboard ? Check : Copy} onClick={copy}>
          {t(onClipboard ? "signin.copied" : "signin.copy")}
        </Button>
      </div>
      <p className="muted small selectable">
        <ExternalLink size={12} /> {code.verification_uri}
      </p>
      <p className="muted small">
        <Spinner size={12} /> {t("signin.waiting")}
      </p>
    </>
  );
}

interface DialogProps {
  kind: OAuthKind;
  /** The profile that gets the account; null makes one from the account. */
  profileId: string | null;
  onDone: (profileId: string) => void | Promise<void>;
  /** "Other ways to sign in": tokens, another host. */
  onManage: () => void;
  onClose: () => void;
}

/** Signing in with one click: the browser opens, the code is on the clipboard, and the profile makes itself. */
export function SignInDialog({ kind, profileId, onDone, onManage, onClose }: DialogProps) {
  const t = useT();
  const label = kind === "github" ? "GitHub" : "GitLab";
  const host = kind === "github" ? "github.com" : "gitlab.com";
  const [error, setError] = useState<string | null>(null);
  const { flow, start } = useDeviceFlow(onDone, setError);

  const begin = useCallback(() => {
    setError(null);
    void start({ profile_id: profileId, kind, host });
  }, [start, profileId, kind, host]);
  useEffect(begin, [begin]);

  return (
    <Dialog
      title={t("signin.title", { provider: label })}
      width={460}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onManage}>
            {t("signin.other")}
          </Button>
          <Button onClick={onClose}>{t("signin.cancel")}</Button>
          {error && (
            <Button variant="primary" onClick={begin}>
              {t("signin.retry")}
            </Button>
          )}
        </>
      }
    >
      <div className="dialog-body signin" aria-live="polite">
        {error ? (
          <div className="callout callout-error" role="alert">
            <p>{error}</p>
          </div>
        ) : (
          <FlowProgress host={host} code={flow?.code ?? null} />
        )}
        <p className="muted small">{t(profileId ? "signin.privacy" : "signin.privacyNew", { provider: label })}</p>
      </div>
    </Dialog>
  );
}

interface Props {
  profile: Profile;
  /** Called after a token has been stored, so the caller can reload profiles. */
  onSignedIn: () => Promise<void>;
  onError: (message: string) => void;
}

/** "Sign in with GitHub / GitLab" using the device flow: the user types a short code on the provider's page. */
export function SignIn({ profile, onSignedIn, onError }: Props) {
  const [presets, setPresets] = useState<OAuthPreset[]>([]);
  const [kind, setKind] = useState<OAuthKind>("github");
  const [host, setHost] = useState("github.com");
  const [clientId, setClientId] = useState("");
  const { flow, start, cancel } = useDeviceFlow(onSignedIn, onError);

  useEffect(() => {
    oauthPresets().then(setPresets, (e) => onError(String(e)));
  }, [onError]);

  const preset = presets.find((p) => p.kind === kind);
  // A built-in client ID only covers the provider's main host; anything else needs its own app.
  const builtIn = !!preset?.configured && host.trim().toLowerCase() === preset.host;

  const changeKind = (next: OAuthKind) => {
    setKind(next);
    setHost(presets.find((p) => p.kind === next)?.host ?? "");
    setClientId("");
  };

  if (flow) {
    return (
      <div className="signin waiting" aria-live="polite">
        <FlowProgress host={flow.host} code={flow.code} />
        <Button onClick={cancel}>Cancel</Button>
      </div>
    );
  }

  return (
    <div className="signin">
      <div className="signin-row">
        <select
          className="select"
          value={kind}
          onChange={(e) => changeKind(e.target.value as OAuthKind)}
          aria-label="Provider"
        >
          <option value="github">GitHub</option>
          <option value="gitlab">GitLab</option>
        </select>
        <input
          className="input"
          value={host}
          onChange={(e) => setHost(e.target.value)}
          placeholder={kind === "github" ? "github.com" : "gitlab.com"}
          aria-label="Host"
        />
        <Button
          variant="primary"
          icon={LogIn}
          onClick={() =>
            void start({
              profile_id: profile.id,
              kind,
              host: host.trim(),
              client_id: builtIn ? null : clientId.trim() || null,
            })
          }
          disabled={!host.trim() || (!builtIn && !clientId.trim())}
        >
          Sign in
        </Button>
      </div>
      {!builtIn && (
        <input
          className="input"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          placeholder="OAuth app client ID (from your app's settings on this host)"
          aria-label="Client ID"
        />
      )}
      <p className="muted small">
        You approve on {kind === "github" ? "GitHub" : "GitLab"}&apos;s own page by entering a short code. Perseus
        never sees your password.
      </p>
    </div>
  );
}
