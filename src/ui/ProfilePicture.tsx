import {
  Bird,
  Briefcase,
  Bug,
  Cat,
  CodeXml,
  Coffee,
  Dog,
  Flame,
  FlaskConical,
  Gamepad2,
  Globe,
  GraduationCap,
  Heart,
  House,
  Leaf,
  type LucideIcon,
  Moon,
  Music,
  Rocket,
  Star,
  Sun,
} from "lucide-react";
import { Avatar } from "./bits";

export const PROFILE_SYMBOLS: Record<string, LucideIcon> = {
  briefcase: Briefcase,
  house: House,
  "graduation-cap": GraduationCap,
  code: CodeXml,
  rocket: Rocket,
  flask: FlaskConical,
  bug: Bug,
  globe: Globe,
  gamepad: Gamepad2,
  music: Music,
  coffee: Coffee,
  heart: Heart,
  star: Star,
  flame: Flame,
  leaf: Leaf,
  sun: Sun,
  moon: Moon,
  cat: Cat,
  dog: Dog,
  bird: Bird,
};

/** Each is dark enough for the white symbol on it. */
export const PROFILE_COLOURS: Record<string, string> = {
  blue: "#2f62d9",
  teal: "#0b7a75",
  green: "#2b7d3c",
  olive: "#6d6a12",
  orange: "#b1500f",
  red: "#c0343f",
  pink: "#b8327f",
  purple: "#7a45c9",
  grey: "#5a6474",
};

export interface Pictured {
  user_name: string;
  user_email: string;
  icon: string | null;
}

/** A profile's picture: the symbol the user chose, else the account's photo, else initials. */
export function ProfilePicture({ profile, email, size = 22 }: { profile: Pictured | null; email?: string | null; size?: number }) {
  const [symbol, colour] = profile?.icon?.split("/") ?? [];
  const Icon = symbol ? PROFILE_SYMBOLS[symbol] : undefined;
  if (!Icon) return <Avatar name={profile?.user_name ?? "Git"} email={profile?.user_email ?? email ?? undefined} size={size} />;
  return (
    <span
      className="avatar profile-icon"
      aria-hidden="true"
      style={{ width: size, height: size, background: PROFILE_COLOURS[colour] ?? PROFILE_COLOURS.blue }}
    >
      <Icon size={Math.round(size * 0.6)} />
    </span>
  );
}
