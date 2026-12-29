import { useState } from "react";
import { Check, LogIn, Pin, Plus, Users } from "lucide-react";
import type { ProfilesSnapshot, RepoInfo } from "./ipc";
import { useT } from "./i18n";
import { PopoverButton, ProfilePicture } from "./ui";
import { Caret } from "./ui/icons";

interface Props {
  repo: RepoInfo | null;
  profiles: ProfilesSnapshot | null;
  busy: boolean;
  onProfiles: () => void;
  onAdd: () => void;
  onIntegrations: () => void;
  /** Signs in to GitHub straight away; null when the active profile already is. */
  onSignIn: (() => void) | null;
  onSwitchProfile: (id: string | null) => void;
  /** Remember the active profile for this repository. */
  onPinProfile: () => void;
}

/** The profile in use, as a box that opens into the list of the others. */
export function ProfileSelect({
  profiles,
  onSwitch,
  onAdd,
  disabled,
}: {
  profiles: ProfilesSnapshot | null;
  onSwitch: (id: string | null) => void;
  onAdd?: () => void;
  disabled?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const list = profiles?.profiles ?? [];
  const active = list.find((p) => p.id === profiles?.active) ?? null;
  const row = (id: string | null, name: string, email: string | null, picture: React.ReactNode) => (
    <button
      key={id ?? ""}
      data-stop
      role="option"
      aria-selected={id === (active?.id ?? null)}
      className="ps-option"
      onClick={() => {
        setOpen(false);
        if (id !== (active?.id ?? null)) onSwitch(id);
      }}
    >
      {picture}
      <span className="ps-text">
        <strong>{name}</strong>
        {email && <span>{email}</span>}
      </span>
      {id === (active?.id ?? null) && <Check size={14} />}
    </button>
  );
  return (
    <div className="ps">
      <button
        data-stop
        className={open ? "ps-box open" : "ps-box"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("profile.choose", { name: active?.name ?? t("tb.systemDefault") })}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <ProfilePicture profile={active} email={profiles?.git_email} size={22} />
        <strong>{active?.name ?? t("tb.systemDefault")}</strong>
        <Caret />
      </button>
      {open && (
        <div className="ps-list" role="listbox" aria-label={t("profile.list")}>
          {list.map((p) => row(p.id, p.name, p.user_email, <ProfilePicture profile={p} size={22} />))}
          {row(null, t("tb.systemDefault"), profiles?.git_email ?? null, <ProfilePicture profile={null} email={profiles?.git_email} size={22} />)}
          {onAdd && (
            <button data-stop className="ps-option ps-add" onClick={onAdd}>
              <Plus size={14} /> {t("profile.add")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Who commits are made as: the picture and name at the end of the tab row, opening the profile's own panel. */
export function ProfileMenu({ repo, profiles, busy, onProfiles, onAdd, onIntegrations, onSignIn, onSwitchProfile, onPinProfile }: Props) {
  const t = useT();
  const active = profiles?.profiles.find((x) => x.id === profiles.active) ?? null;
  const name = active?.user_name ?? profiles?.git_name;
  const email = active?.user_email ?? profiles?.git_email;
  return (
    <PopoverButton
      align="end"
      width={290}
      label={t("tb.activeProfile")}
      className="profile-panel"
      render={(props) => (
        <button className={props["aria-expanded"] ? "profile-btn open" : "profile-btn"} disabled={busy} aria-label={t("tb.activeProfile")} {...props}>
          <ProfilePicture profile={active} email={profiles?.git_email} size={20} />
          <span className="chip-text">{active ? active.name : t("tb.systemDefault")}</span>
          <Caret />
        </button>
      )}
    >
      {(close) => {
        const then = (run: () => void) => () => {
          close();
          run();
        };
        return (
          <>
            <h3>{t("settings.currentProfile")}</h3>
            <ProfileSelect
              profiles={profiles}
              onSwitch={(id) => {
                close();
                onSwitchProfile(id);
              }}
              onAdd={then(onAdd)}
            />
            <dl className="pp-signature">
              <dt>{t("profile.signature")}</dt>
              <dd>{name ?? t("profile.noName")}</dd>
              <dd className="muted">{email ?? t("profile.noEmail")}</dd>
            </dl>
            {repo && active && (
              <button data-stop className="pp-item" onClick={then(onPinProfile)}>
                <Pin size={14} /> {t("tb.alwaysUse", { profile: active.name, repo: repo.name })}
              </button>
            )}
            <button data-stop className="pp-item" onClick={then(onProfiles)}>
              <Users size={14} /> {t("profile.manage")}
            </button>

            <h3>{t("profile.accounts")}</h3>
            {active?.credentials.map((c) => (
              <button key={c.host} data-stop className="pp-item" onClick={then(onIntegrations)}>
                <span className="pp-host">{c.host}</span>
                <span className="muted">{c.username}</span>
              </button>
            ))}
            {onSignIn && (
              <button data-stop className="pp-item" onClick={then(onSignIn)}>
                <LogIn size={14} /> {t("signin.with")}
              </button>
            )}
          </>
        );
      }}
    </PopoverButton>
  );
}
