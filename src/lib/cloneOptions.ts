import type { CloneOptions } from "../ipc";

/** What the clone dialog's options hold while they are being typed. */
export interface CloneForm {
  shallow: boolean;
  branch: string;
  limit: "depth" | "since";
  depth: string;
  since: string;
  sparse: boolean;
  /** One path per line. */
  paths: string;
}

export const EMPTY_CLONE_FORM: CloneForm = { shallow: false, branch: "", limit: "depth", depth: "50", since: "", sparse: false, paths: "" };

export function validDepth(text: string): boolean {
  return /^\d{1,9}$/.test(text.trim()) && Number(text) >= 1;
}

/** `YYYY-MM-DD`, for a day that exists. */
export function validDay(text: string): boolean {
  const day = text.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < "1970") return false;
  const date = new Date(`${day}T00:00:00Z`);
  // February 30 would roll over to March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
}

/** The options to clone with, or `null` while something shown is not valid. */
export function cloneOptions(form: CloneForm): CloneOptions | null {
  const out: CloneOptions = {};
  if (form.shallow) {
    if (form.limit === "depth" ? !validDepth(form.depth) : !validDay(form.since)) return null;
    if (form.limit === "depth") out.depth = Number(form.depth);
    else out.since = form.since.trim();
    if (form.branch.trim()) out.branch = form.branch.trim();
  }
  if (form.sparse) out.paths = form.paths.split("\n").map((p) => p.trim()).filter(Boolean);
  return out;
}

/** The folder a clone of this address gets by default (mirrors the backend's `folder_name`). */
export function folderNameOf(url: string): string {
  const last = url.trim().replace(/[/\\]+$/, "").split(/[/\\:]/).pop() ?? "";
  return last.replace(/(\.git)+$/, "").replace(/[^A-Za-z0-9._-]/g, "").replace(/^\.+/, "") || "repository";
}

/** A name the backend accepts for the folder (it checks again, reserved Windows names included). */
export function validFolderName(name: string): boolean {
  const n = name.trim();
  // eslint-disable-next-line no-control-regex
  return n.length > 0 && n.length <= 100 && !/[\\/:*?"<>|\u0000-\u001f]/.test(n) && !n.startsWith("-") && !n.endsWith(".");
}
