import { authorAvatar, remoteAvatar } from "../ipc";
import { readPref } from "./prefs";

/** Preference keys. Pictures are on by default; Gravatar (a third party) is opt-in. */
export const AVATAR_PREF = "avatars.enabled";
export const GRAVATAR_PREF = "avatars.gravatar";

const MAX_IN_FLIGHT = 4;

/** e-mail → the picture as a `data:` URL. */
const urls = new Map<string, string>();
const images = new Map<string, HTMLImageElement>();
const queue: { email: string; sha: string | null }[] = [];

/** Somebody without a picture is asked about again with other commits, and then once in a while. */
const RETRY_MS = 20_000;
const TRIES = 3;
const LATER_MS = 10 * 60_000;

interface Asked {
  shas: Set<string>;
  tries: number;
  /** When the next question may go out (infinite while one is on its way). */
  next: number;
}
const asked = new Map<string, Asked>();
const listeners = new Set<() => void>();
let inFlight = 0;
let notifyPending = false;
let repoId: number | null = null;
let owner: HTMLImageElement | null = null;

const key = (email: string) => email.trim().toLowerCase();

export const avatarsEnabled = () => readPref<boolean>(AVATAR_PREF, true);

function notify() {
  if (notifyPending) return;
  notifyPending = true;
  queueMicrotask(() => {
    notifyPending = false;
    listeners.forEach((f) => f());
  });
}

/** Calls `fn` whenever a picture arrives; returns the unsubscribe function. */
export function subscribeAvatars(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function load(url: string, done: (img: HTMLImageElement) => void) {
  const img = new Image();
  img.onload = () => done(img);
  img.src = url;
}

function pump() {
  while (inFlight < MAX_IN_FLIGHT && queue.length > 0) {
    const { email, sha } = queue.shift()!;
    const forRepo = repoId;
    inFlight++;
    authorAvatar(forRepo, email, sha, readPref<boolean>(GRAVATAR_PREF, false))
      .catch(() => ({ url: null, retry: true }))
      .then(({ url, retry }) => {
        // A picture is good for every repository; not finding one only says something about this one.
        if (!url) {
          const a = forRepo === repoId ? asked.get(email) : undefined;
          if (a) a.next = Date.now() + (retry || a.tries < TRIES ? RETRY_MS : LATER_MS);
          return;
        }
        urls.set(email, url);
        load(url, (img) => {
          images.set(email, img);
          notify();
        });
      })
      .finally(() => {
        inFlight--;
        pump();
      });
  }
}

/** Tells the cache which repository to ask about (a commit there names the GitHub account). */
export function setAvatarRepo(id: number | null) {
  if (id === repoId) return;
  repoId = id;
  queue.length = 0;
  // Pictures found stay; people without one are asked about again, since another repository may know them.
  asked.clear();
  owner = null;
  if (id !== null && avatarsEnabled()) {
    remoteAvatar(id)
      .catch(() => null)
      .then((url) => {
        if (url && id === repoId) {
          load(url, (img) => {
            owner = img;
            notify();
          });
        }
      });
  }
  notify();
}

/** Asks again about everybody without a picture: signing in opens places that were closed before. */
export function retryAvatars() {
  asked.clear();
  notify();
}

/** Whether to ask now, given what was asked before. Pure apart from the record it keeps; exported for the tests. */
export function shouldAsk(record: Map<string, Asked>, email: string, sha: string | null, now: number): boolean {
  const a = record.get(email) ?? { shas: new Set<string>(), tries: 0, next: 0 };
  if (now < a.next) return false;
  // A commit that led nowhere will not lead anywhere a moment later: wait for another one.
  if (a.tries > 0 && a.tries < TRIES && sha && a.shas.has(sha)) return false;
  if (sha) a.shas.add(sha);
  a.tries++;
  a.next = Infinity;
  record.set(email, a);
  return true;
}

function request(email: string, sha?: string) {
  if (urls.has(email) || !email.includes("@")) return;
  if (!shouldAsk(asked, email, sha?.length === 40 ? sha : null, Date.now())) return;
  queue.push({ email, sha: sha?.length === 40 ? sha : null });
  pump();
}

/** The picture as a `data:` URL when it is known; asks for it (once) when it is not. */
export function avatarUrl(email: string | undefined, sha?: string): string | null {
  if (!email || !avatarsEnabled()) return null;
  const k = key(email);
  request(k, sha);
  return urls.get(k) ?? null;
}

/** The decoded picture for drawing on a canvas, or null (draw initials instead). */
export function avatarImage(email: string | undefined, sha?: string): HTMLImageElement | null {
  if (!email || !avatarsEnabled()) return null;
  const k = key(email);
  request(k, sha);
  return images.get(k) ?? null;
}

/** The remote account's picture, drawn on branch labels instead of a cloud when it is known. */
export const ownerImage = () => (avatarsEnabled() ? owner : null);
