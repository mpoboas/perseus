import { LogIn, Pin, Users } from "lucide-react";
import type { ProfilesSnapshot, RepoInfo } from "./ipc";
import { useT } from "./i18n";
import { Avatar, MenuButton, type MenuItem } from "./ui";
import { Caret } from "./ui/icons";

interface Props {
  repo: RepoInfo | null;
  profiles: ProfilesSnapshot | null;
  busy: boolean;
  onProfiles: () => void;
  /** Signs in to GitHub straight away; null when the active profile already is. */
  onSignIn: (() => void) | null;
  onSwitchProfile: (id: string | null) => void;
  /** Remember the active profile for this repository. */
  onPinProfile: () => void;
}

/** Who commits are made as: the picture and name at the end of the tab row, with the other profiles one click away. */
export function ProfileMenu({ repo, profiles, busy, onProfiles, onSignIn, onSwitchProfile, onPinProfile }: Props) {
  const t = useT();
  const active = profiles?.profiles.find((x) => x.id === profiles.active) ?? null;
  const items: MenuItem[] = [
    { id: "sec", section: t("tb.commitAs") },
    { id: "p:", label: t("tb.systemDefault"), checked: !profiles?.active },
    ...(profiles?.profiles.map((x): MenuItem => ({ id: `p:${x.id}`, label: x.name, hint: x.user_email, checked: x.id === profiles.active })) ?? []),
    { id: "sep", separator: true },
    ...(repo && active ? ([{ id: "pin", label: t("tb.alwaysUse", { profile: active.name, repo: repo.name }), icon: Pin }] as MenuItem[]) : []),
    ...(onSignIn ? ([{ id: "signin", label: t("signin.with"), icon: LogIn }] as MenuItem[]) : []),
    { id: "manage", label: t("tb.manageProfiles"), icon: Users },
  ];
  return (
    <MenuButton
      items={items}
      align="end"
      minWidth={260}
      onPick={(id) => {
        if (id === "manage") onProfiles();
        else if (id === "signin") onSignIn?.();
        else if (id === "pin") onPinProfile();
        else if (id.startsWith("p:")) onSwitchProfile(id.slice(2) || null);
      }}
      render={({ open, ...props }) => (
        <button className={open ? "profile-btn open" : "profile-btn"} disabled={busy} aria-label={t("tb.activeProfile")} {...props}>
          <Avatar name={active?.user_name ?? "Git"} email={active?.user_email ?? profiles?.git_email ?? undefined} size={20} />
          <span className="chip-text">{active ? active.name : t("tb.systemDefault")}</span>
          <Caret />
        </button>
      )}
    />
  );
}
