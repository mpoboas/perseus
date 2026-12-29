import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Ellipsis, KeyRound, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import {
  type Profile,
  type ProfileInput,
  type ProfilesSnapshot,
  generateSshKey,
  pickSshKey,
  removeCredential,
  saveProfile,
  setCredential,
  setGitconfigSync,
} from "../ipc";
import { useT } from "../i18n";
import { toInput } from "../ProfileDialog";
import { SignIn } from "../SignIn";
import { usePref } from "../lib/prefs";
import { type ProfileRule, RULES_KEY } from "../lib/profileRules";
import { Badge, Button, MenuButton, type MenuItem, ProfilePicture } from "../ui";
import { Row, Section, SelectRow } from "./fields";

export interface ProfileActions {
  onSwitch: (id: string | null) => void;
  onAdd: () => void;
  onEdit: (p: Profile) => void;
  onDelete: (p: Profile) => void;
  /** Reads the profiles again after a change made here. */
  onChanged: () => Promise<void>;
}

type Snapshot = ProfilesSnapshot | null;

const activeOf = (profiles: Snapshot) => profiles?.profiles.find((p) => p.id === profiles.active) ?? null;

/** Runs one change at a time and keeps the message of the one that failed. */
function useChange(onChanged: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (change: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await change();
      await onChanged();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const callout = error && (
    <div className="callout callout-error" role="alert">
      <p className="selectable">{error}</p>
    </div>
  );
  return { busy, run, callout, setError };
}

// ---------------------------------------------------------------- Profiles

type SortKey = "name" | "user_name" | "user_email";

export function ProfilesPage({ profiles, onSwitch, onAdd, onEdit, onDelete, onChanged }: { profiles: Snapshot } & ProfileActions) {
  const t = useT();
  const { busy, run, callout } = useChange(onChanged);
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: "name", down: false });
  const list = [...(profiles?.profiles ?? [])].sort(
    (a, b) => a[sort.key].localeCompare(b[sort.key], undefined, { sensitivity: "base" }) * (sort.down ? -1 : 1),
  );

  const head = (key: SortKey, label: string) => (
    <span role="columnheader" aria-sort={sort.key === key ? (sort.down ? "descending" : "ascending") : "none"}>
      <button className="set-sort" onClick={() => setSort((s) => ({ key, down: s.key === key && !s.down }))}>
        {label}
        {sort.key === key && (sort.down ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
      </button>
    </span>
  );
  const row = (p: Profile | null) => {
    const active = (p?.id ?? null) === (profiles?.active ?? null);
    const name = p?.name ?? t("tb.systemDefault");
    const items: MenuItem[] = [
      { id: "use", label: t("profile.switchTo"), icon: UserCheck, disabled: active },
      ...(p
        ? ([
            { id: "edit", label: t("profile.edit"), icon: Pencil },
            { id: "sep", separator: true },
            { id: "delete", label: t("profile.delete"), icon: Trash2, danger: true, disabled: active },
          ] as MenuItem[])
        : []),
    ];
    return (
      <div key={p?.id ?? ""} className={active ? "set-tr active" : "set-tr"} role="row" aria-current={active || undefined}>
        <span role="cell" className="set-who">
          <span className="set-who-pic">
            <ProfilePicture profile={p} email={profiles?.git_email} size={26} />
            {active && (
              <span className="set-who-check" aria-label={t("profile.inUse")}>
                <Check size={9} strokeWidth={4} />
              </span>
            )}
          </span>
          <strong>{name}</strong>
        </span>
        <span role="cell">{p ? p.user_name : (profiles?.git_name ?? "")}</span>
        <span role="cell" className="muted">
          {p ? p.user_email : (profiles?.git_email ?? "")}
        </span>
        <MenuButton
          align="end"
          items={items}
          onPick={(id) => {
            if (id === "use") onSwitch(p?.id ?? null);
            else if (p && id === "edit") onEdit(p);
            else if (p && id === "delete") onDelete(p);
          }}
          render={({ open: _open, ...props }) => (
            <button className="icon-btn icon-btn-sm" aria-label={t("profile.actionsFor", { name })} {...props}>
              <Ellipsis size={16} />
            </button>
          )}
        />
      </div>
    );
  };

  return (
    <>
      <p className="set-note">{t("profile.intro")}</p>
      <label className="set-check set-block">
        <input
          type="checkbox"
          checked={!!profiles?.sync_gitconfig}
          disabled={busy || !profiles}
          onChange={(e) => {
            const on = e.target.checked;
            void run(() => setGitconfigSync(on));
          }}
        />
        <span>{t("profile.sync")}</span>
      </label>
      <p className="set-hint set-block-hint">{t("profile.syncHint")}</p>
      {callout}
      <div className="set-actions set-actions-start">
        <h3>{t("profile.mine")}</h3>
        <Button variant="primary" icon={Plus} onClick={onAdd}>
          {t("profile.add")}
        </Button>
      </div>
      <div className="set-table set-profiles" role="table" aria-label={t("profile.list")}>
        <div className="set-tr set-th" role="row">
          {head("name", t("profile.name"))}
          {head("user_name", t("profile.author"))}
          {head("user_email", t("profile.email"))}
          <span />
        </div>
        {list.map(row)}
        {row(null)}
      </div>
      <Rules profiles={profiles?.profiles ?? []} />
    </>
  );
}

/** Which profile a repository switches to by its remote. */
function Rules({ profiles }: { profiles: Profile[] }) {
  const t = useT();
  const [rules, setRules] = usePref<ProfileRule[]>(RULES_KEY, []);
  const [next, setNext] = useState({ pattern: "", profileId: "" });
  return (
    <section className="set-section set-rules">
      <h3>{t("profile.rules")}</h3>
      <p className="set-note">{t("profile.rulesHint", { example: "github.com/acme/*" })}</p>
      <ul className="token-list">
        {rules.map((r, i) => (
          <li key={`${r.pattern}-${i}`}>
            <code>{r.pattern}</code>
            <span className="muted">→ {profiles.find((p) => p.id === r.profileId)?.name ?? t("profile.deleted")}</span>
            <span className="grow" />
            <Button size="sm" variant="ghost" onClick={() => setRules(rules.filter((_, k) => k !== i))}>
              {t("profile.remove")}
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="rule-add"
        onSubmit={(e) => {
          e.preventDefault();
          setRules([...rules, { pattern: next.pattern.trim(), profileId: next.profileId }]);
          setNext({ pattern: "", profileId: "" });
        }}
      >
        <input
          className="input"
          aria-label={t("profile.pattern")}
          placeholder="github.com/acme/*"
          spellCheck={false}
          value={next.pattern}
          onChange={(e) => setNext({ ...next, pattern: e.target.value })}
        />
        <select
          className="select"
          aria-label={t("profile.forPattern")}
          value={next.profileId}
          onChange={(e) => setNext({ ...next, profileId: e.target.value })}
        >
          <option value="">{t("profile.chooseOne")}</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={!next.pattern.trim() || !next.profileId}>
          {t("profile.addRule")}
        </Button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------- SSH and commit signing

/** These pages change the profile in use; with none, Git's own configuration decides. */
function NoProfile({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  return (
    <>
      <p className="set-note">{t("profile.noneHere")}</p>
      <Button variant="primary" icon={Plus} onClick={onAdd}>
        {t("profile.add")}
      </Button>
    </>
  );
}

/** A text box that saves when the user leaves it or presses Enter, not at every letter. */
function PathInput({ label, value, placeholder, disabled, onSave }: { label: string; value: string; placeholder: string; disabled: boolean; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      className="input set-text"
      aria-label={label}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== value && onSave(text.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function PublicKey({ text }: { text: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Row label={t("ssh.publicKey")} hint={t("ssh.publicKeyHint")}>
      <div className="set-inline">
        <code className="set-key selectable">{text}</code>
        <Button
          size="sm"
          icon={copied ? Check : Copy}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          {t(copied ? "signin.copied" : "signin.copy")}
        </Button>
      </div>
    </Row>
  );
}

function useProfileEdit(p: Profile | null, onChanged: () => Promise<void>) {
  const change = useChange(onChanged);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  useEffect(() => setPublicKey(null), [p?.id]);
  const patch = (values: Partial<ProfileInput>) => p && void change.run(() => saveProfile({ ...toInput(p), ...values }));
  const generate = (use: (path: string) => Partial<ProfileInput>) =>
    p &&
    void change.run(async () => {
      const key = await generateSshKey(p.name, `${p.user_email} (Perseus)`);
      await saveProfile({ ...toInput(p), ...use(key.path) });
      setPublicKey(key.public_key);
    });
  return { ...change, patch, generate, publicKey };
}

export function SshPage({ profiles, onChanged, onAdd }: { profiles: Snapshot } & Pick<ProfileActions, "onChanged" | "onAdd">) {
  const t = useT();
  const p = activeOf(profiles);
  const { busy, callout, patch, generate, publicKey, setError } = useProfileEdit(p, onChanged);
  if (!p) return <NoProfile onAdd={onAdd} />;
  const browse = () =>
    pickSshKey().then(
      (path) => path && patch({ ssh_key: path }),
      (e) => setError(String(e)),
    );
  return (
    <>
      <p className="set-note">{t("ssh.intro", { profile: p.name })}</p>
      <Section>
        <Row label={t("ssh.agent")} hint={t("ssh.agentHint")}>
          <label className="set-check">
            <input
              type="checkbox"
              aria-label={t("ssh.agent")}
              checked={!p.ssh_key}
              disabled={busy}
              onChange={(e) => (e.target.checked ? patch({ ssh_key: null }) : void browse())}
            />
          </label>
        </Row>
        <Row label={t("ssh.privateKey")} hint={t("ssh.privateKeyHint")}>
          <div className="set-inline">
            <PathInput label={t("ssh.privateKey")} value={p.ssh_key ?? ""} placeholder="~/.ssh/id_ed25519" disabled={busy} onSave={(v) => patch({ ssh_key: v || null })} />
            <Button disabled={busy} onClick={() => void browse()}>
              {t("ssh.browse")}
            </Button>
          </div>
        </Row>
        {publicKey && <PublicKey text={publicKey} />}
        <Row label="">
          <Button icon={KeyRound} disabled={busy} onClick={() => generate((path) => ({ ssh_key: path }))}>
            {t("ssh.generate")}
          </Button>
        </Row>
      </Section>
      {callout}
    </>
  );
}

export function SigningPage({ profiles, onChanged, onAdd }: { profiles: Snapshot } & Pick<ProfileActions, "onChanged" | "onAdd">) {
  const t = useT();
  const p = activeOf(profiles);
  const { busy, callout, patch, generate, publicKey } = useProfileEdit(p, onChanged);
  // The kind can be picked before there is a key; only the two together are worth saving.
  const [kind, setKind] = useState(p?.signing_format ?? "");
  useEffect(() => setKind(p?.signing_format ?? ""), [p?.id, p?.signing_format]);
  if (!p) return <NoProfile onAdd={onAdd} />;
  return (
    <>
      <p className="set-note">{t("signing.intro", { profile: p.name })}</p>
      <Section>
        <SelectRow
          label={t("signing.format")}
          value={kind}
          options={[
            { value: "", label: t("signing.none") },
            { value: "ssh", label: "SSH" },
            { value: "gpg", label: "GPG" },
          ]}
          onChange={(v) => {
            setKind(v);
            if (p.signing_format) patch({ signing_format: null, signing_key: null });
          }}
        />
        {kind && (
          <Row label={t("signing.key")} hint={t(kind === "ssh" ? "signing.sshHint" : "signing.gpgHint")}>
            <PathInput
              label={t("signing.key")}
              value={p.signing_format === kind ? (p.signing_key ?? "") : ""}
              placeholder={kind === "ssh" ? "~/.ssh/id_ed25519.pub" : "3AA5C34371567BD2"}
              disabled={busy}
              onSave={(v) => patch(v ? { signing_format: kind, signing_key: v } : { signing_format: null, signing_key: null })}
            />
          </Row>
        )}
        {publicKey && <PublicKey text={publicKey} />}
        {kind === "ssh" && (
          <Row label="">
            <Button icon={KeyRound} disabled={busy} onClick={() => generate((path) => ({ signing_format: "ssh", signing_key: path }))}>
              {t("ssh.generate")}
            </Button>
          </Row>
        )}
      </Section>
      {callout}
    </>
  );
}

// ---------------------------------------------------------------- Integrations

export function IntegrationsPage({ profiles, onChanged, onAdd }: { profiles: Snapshot } & Pick<ProfileActions, "onChanged" | "onAdd">) {
  const t = useT();
  const p = activeOf(profiles);
  const { busy, run, callout, setError } = useChange(onChanged);
  const [paste, setPaste] = useState({ host: "github.com", username: "", token: "" });
  if (!p) return <NoProfile onAdd={onAdd} />;
  const field = (key: keyof typeof paste) => ({
    className: "input",
    value: paste[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setPaste((v) => ({ ...v, [key]: e.target.value })),
  });
  return (
    <>
      <p className="set-note">{t("integrations.intro", { profile: p.name })}</p>
      {!profiles?.helper_available && p.credentials.length > 0 && (
        <div className="callout callout-warn">
          <p>{t("integrations.noHelper")}</p>
        </div>
      )}
      <Section title={t("integrations.connected")}>
        <ul className="token-list">
          {p.credentials.map((c) => (
            <li key={c.host}>
              <span className="token-host">{c.host}</span>
              <span className="muted">{c.username}</span>
              <Badge tone="success">{t(c.oauth ? "integrations.renews" : "integrations.token")}</Badge>
              <span className="grow" />
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => removeCredential(p.id, c.host))}>
                {t("integrations.disconnect")}
              </Button>
            </li>
          ))}
          {p.credentials.length === 0 && <li className="muted">{t("integrations.none")}</li>}
        </ul>
      </Section>
      <Section title={t("integrations.signIn")}>
        <SignIn profile={p} onSignedIn={onChanged} onError={setError} />
      </Section>
      <Section title={t("integrations.paste")}>
        <form
          className="token-form"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await setCredential(p.id, paste.host, paste.username || p.user_name, paste.token);
              setPaste((v) => ({ ...v, token: "" })); // never keep a secret in the page longer than needed
            });
          }}
        >
          <input {...field("host")} aria-label={t("integrations.host")} placeholder="github.com" spellCheck={false} />
          <input {...field("username")} aria-label={t("integrations.username")} placeholder={p.user_name} spellCheck={false} />
          <input
            {...field("token")}
            type="password"
            aria-label={t("integrations.accessToken")}
            placeholder={t("integrations.accessToken")}
            autoComplete="new-password"
          />
          <Button type="submit" disabled={busy || !paste.token}>
            {t("integrations.save")}
          </Button>
        </form>
      </Section>
      {callout}
    </>
  );
}
