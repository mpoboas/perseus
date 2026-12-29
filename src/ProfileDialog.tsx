import { useState } from "react";
import { type Profile, type ProfileInput, type ProfilesSnapshot, saveProfile } from "./ipc";
import { useT } from "./i18n";
import { Button, Dialog, ProfilePicture, TextField } from "./ui";
import { PROFILE_COLOURS, PROFILE_SYMBOLS } from "./ui/ProfilePicture";

/** What to send back to change some of a profile: the save replaces all of it. */
export const toInput = (p: Profile): ProfileInput => ({
  id: p.id,
  name: p.name,
  user_name: p.user_name,
  user_email: p.user_email,
  ssh_key: p.ssh_key,
  signing_format: p.signing_format,
  signing_key: p.signing_key,
  icon: p.icon,
});

interface Props {
  /** Null makes a new one. */
  profile: Profile | null;
  snapshot: ProfilesSnapshot;
  onSaved: (saved: Profile, isNew: boolean) => void | Promise<void>;
  onClose: () => void;
}

/** Adds or edits a profile: its picture, its name, and who its commits are by. */
export function ProfileDialog({ profile, snapshot, onSaved, onClose }: Props) {
  const t = useT();
  const [form, setForm] = useState({
    name: profile?.name ?? "",
    user_name: profile?.user_name ?? snapshot.git_name ?? "",
    user_email: profile?.user_email ?? "",
    icon: profile?.icon ?? null,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [symbol, colour = "blue"] = form.icon?.split("/") ?? [];
  const ready = !!form.name.trim() && !!form.user_name.trim() && !!form.user_email.trim();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const base = profile ? toInput(profile) : { id: null, ssh_key: null };
      await onSaved(await saveProfile({ ...base, ...form }), !profile);
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };
  const text = (key: "name" | "user_name" | "user_email") => ({
    value: form[key],
    spellCheck: false,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  return (
    <Dialog
      title={t(profile ? "profile.edit" : "profile.add")}
      width={520}
      onClose={onClose}
      onSubmit={() => ready && !busy && void save()}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("signin.cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={!ready} loading={busy}>
            {t(profile ? "profile.save" : "profile.create")}
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        <div className="icon-pick">
          <ProfilePicture profile={{ ...form }} size={64} />
          <div className="icon-pick-choices">
            <span className="field-label">{t("profile.icon")}</span>
            <div className="icon-grid" role="radiogroup" aria-label={t("profile.icon")}>
              <button type="button" role="radio" aria-checked={!symbol} className="icon-choice wide" onClick={() => setForm((f) => ({ ...f, icon: null }))}>
                {t("profile.ownPicture")}
              </button>
              {Object.entries(PROFILE_SYMBOLS).map(([id, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={id === symbol}
                  aria-label={id}
                  className="icon-choice"
                  onClick={() => setForm((f) => ({ ...f, icon: `${id}/${colour}` }))}
                >
                  <Icon size={16} />
                </button>
              ))}
            </div>
            {symbol && (
              <div className="colour-grid" role="radiogroup" aria-label={t("profile.colour")}>
                {Object.entries(PROFILE_COLOURS).map(([id, value]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={id === colour}
                    aria-label={id}
                    className="colour-choice"
                    style={{ background: value }}
                    onClick={() => setForm((f) => ({ ...f, icon: `${symbol}/${id}` }))}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
        <TextField label={t("profile.name")} data-autofocus placeholder={t("profile.namePlaceholder")} maxLength={64} {...text("name")} />
        <TextField label={t("profile.author")} placeholder="Ada Lovelace" maxLength={100} {...text("user_name")} />
        <TextField label={t("profile.email")} placeholder="ada@example.com" maxLength={254} {...text("user_email")} />
        {!profile && <p className="muted small">{t("profile.copies")}</p>}
        {error && (
          <div className="callout callout-error" role="alert">
            <p className="selectable">{error}</p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
