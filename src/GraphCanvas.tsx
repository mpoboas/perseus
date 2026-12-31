import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Cloud, Filter, GitCommitVertical, Laptop, Settings2, Tag } from "lucide-react";
import type { CommitStore } from "./commitStore";
import {
  type Badge,
  ROW_H,
  type Subject,
  isDrag,
  rowAt,
  sameSubject,
  subjectAt,
} from "./graphLayout";
import type { RefInfo } from "./ipc";
import { absoluteTime, avatarColor, initials, relativeTime } from "./lib/format";
import { ownLine } from "./lib/branchLine";
import { describeCommit, describeWip, mirroredRows } from "./lib/graphA11y";
import { scrollMap } from "./lib/scrollMap";
import { CHIP_FILL, HEAD_FILL, inkOn, mix, rgba } from "./lib/color";
import { avatarImage, ownerImage, subscribeAvatars } from "./lib/avatars";
import { EmptyState, Menu, type MenuItem, Skeleton, Splitter } from "./ui";
import { useT } from "./i18n";
import { usePref } from "./lib/prefs";
import { KEYS } from "./settings/keys";

const LANE_W = 22;
const PAD = 12;
const MAX_GRAPH_LANES = 12;
/** The narrowest the message column gets before the author and date columns give way. */
const MIN_MESSAGE_W = 150;
/** Merge commits are small solid dots; every other commit is an avatar disc. */
const NODE_R = 5.5;
const AVATAR_R = 10;
const CHIP_H = 22;
const AVATAR_D = 18;
/** Gap kept between the ref column's text and its edge. */
const REF_PAD = 8;
const ICON = 14;
/** Space above and below each row's colour band. */
const BAND_GAP = 2;
/** The bright edge that closes a band, just before the message. */
const BAND_EDGE = 3;
/** Radius of the corner where a line turns from its lane towards a commit. */
const CORNER = 8;

// Icon outlines from the lucide set (24x24), painted straight onto the canvas.
const PATH_LAPTOP = new Path2D(
  "M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16",
);
const PATH_CLOUD = new Path2D("M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z");
const PATH_TAG = new Path2D(
  "M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42zM7.5 7.5h.01",
);
const PATH_CHECK = new Path2D("M20 6 9 17l-5-5");
const PATH_PENCIL = new Path2D("M4 20l1-5L16 4l4 4L9 19zM14 6l4 4");
const PATH_PLUS = new Path2D("M12 5v14M5 12h14");
const PATH_MINUS = new Path2D("M5 12h14");

function icon(ctx: CanvasRenderingContext2D, path: Path2D, x: number, y: number, color: string) {
  const k = ICON / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  ctx.stroke(path);
  ctx.restore();
}

const TOOLTIP_DELAY_MS = 450;
/** Resting on a label fades everything outside its branch: after this pause, over this long, and back faster. */
const FADE_DELAY_MS = 1000;
const FADE_OUT_MS = 500;
const FADE_BACK_MS = 200;
/** How much of the text goes away when it is faded. */
const FADE_DEPTH = 0.75;
/** The narrowest each column can be dragged to. */
const MIN_REFS_W = 90;
const MIN_GRAPH_W = 60;
const MIN_AUTHOR_W = 70;
const MIN_DATE_W = 90;
const EDGE_SCROLL_ZONE = 28;
const EDGE_SCROLL_STEP = 14;
const LANE_COUNT = 10;

/** Colors the canvas needs, read from the CSS tokens so the graph follows the theme. */
interface Palette {
  lanes: string[];
  bg: string;
  text: string;
  dim: string;
  faint: string;
  border: string;
  accent: string;
  hover: string;
  selected: string;
  selectedText: string;
  selectedEdge: string;
  add: string;
  mod: string;
  del: string;
  inset: string;
  borderStrong: string;
  font: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    lanes: Array.from({ length: LANE_COUNT }, (_, i) => v(`--lane-${i}`)),
    bg: v("--graph-bg"),
    inset: v("--surface-inset"),
    borderStrong: v("--border-strong"),
    text: v("--text"),
    dim: v("--text-dim"),
    faint: v("--text-faint"),
    border: v("--border"),
    accent: v("--accent"),
    hover: v("--graph-hover"),
    selected: v("--graph-selected"),
    selectedText: v("--graph-selected-text") || "#fff",
    selectedEdge: v("--graph-selected-edge") || v("--accent"),
    add: v("--st-add"),
    mod: v("--st-mod"),
    del: v("--st-del"),
    font: v("--font-ui"),
  };
}

/** `text` cut to fit `maxW` pixels in the current font, ending with an ellipsis when it had to be shortened. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (maxW <= 0) return "";
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(`${text.slice(0, mid).trimEnd()}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo === 0 ? "…" : `${text.slice(0, lo).trimEnd()}…`;
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** A lane's line from the row's edge (`edgeY`) to a commit: straight down the lane, one rounded corner, straight across. */
function elbow(ctx: CanvasRenderingContext2D, laneX: number, edgeY: number, nodeX: number, nodeY: number) {
  if (laneX === nodeX) return line(ctx, laneX, edgeY, nodeX, nodeY);
  ctx.beginPath();
  ctx.moveTo(laneX, edgeY);
  ctx.arcTo(laneX, nodeY, nodeX, nodeY, Math.min(CORNER, Math.abs(nodeX - laneX), Math.abs(nodeY - edgeY)));
  ctx.lineTo(nodeX, nodeY);
  ctx.stroke();
}

export interface WipSummary {
  files: number;
  additions: number;
  deletions: number;
  /** Changed files by kind, for the counters on the working-tree row. */
  added: number;
  modified: number;
  deleted: number;
}

interface Props {
  store: CommitStore;
  /** Row count; changing it tells the canvas that new rows have arrived. */
  count: number;
  loading: boolean;
  selected: number | "wip" | null;
  /** More commit rows selected with Ctrl/Shift+click (empty unless several are picked). */
  picked: ReadonlySet<number>;
  onSelect: (row: number) => void;
  /** Ctrl+click toggles a row; Shift+click selects the range from the selected row to this one. */
  onPick: (row: number, range: boolean) => void;
  onSelectWip: () => void;
  /** Scrolls the given commit row into the middle of the view whenever `nonce` changes. */
  reveal: { row: number; nonce: number } | null;
  /** A chip or commit was dragged onto another. */
  onDrop: (source: Subject, target: Subject) => void;
  /** A branch or tag label was double-clicked. */
  onActivateRef: (name: string) => void;
  /** Right-click (viewport coordinates). */
  onMenu: (subject: Subject, x: number, y: number) => void;
  /** The whole message of a commit (rows only carry the first line). */
  messageOf: (oid: string) => Promise<string>;
  /** Short text for the drag ghost. */
  labelFor: (s: Subject) => string;
  /** Uncommitted changes, drawn as a row above the first commit. */
  wip: WipSummary | null;
  /** Row of the commit HEAD points at, so the working-tree row can connect to it. */
  headRow: number | null;
  headBranch: string | null;
  refKinds: ReadonlyMap<string, RefInfo["kind"]>;
  refsW: number;
  /** 0 makes the graph as wide as its lanes need. */
  graphW: number;
  authorW: number;
  dateW: number;
  /** "absolute" shows 07/10/2026 @ 14:37, "relative" shows 26d ago. */
  dateStyle: "absolute" | "relative";
  /** Which columns are shown, and the two hover/colour touches (Settings → UI Customization). */
  showRefs: boolean;
  showAuthor: boolean;
  showDate: boolean;
  ghost: boolean;
  bands: boolean;
  /** Asks for the name of a new branch, in the branch column of the commit it starts from. */
  naming: { onCreate: (name: string) => void; onCancel: () => void } | null;
  onResizeRefs: (w: number) => void;
  onResizeGraph: (w: number) => void;
  onResizeAuthor: (w: number) => void;
  onResizeDate: (w: number) => void;
}

interface DragState {
  source: Subject;
  x: number;
  y: number;
  target: Subject | null;
}

interface Tip {
  row: number;
  x: number;
  y: number;
  /** What the pointer rests on: each column explains itself. */
  part: Part;
}

type Part = "refs" | "node" | "message" | "author" | "date";

/** Fading what is outside a branch: `level` is how far it has gone, from 0 (nothing) to 1. */
interface Fade {
  rows: ReadonlySet<number>;
  /** Since when, and from which level, it has been going out or coming back. */
  since: number;
  from: number;
  out: boolean;
}

/** Fading out slows down at the end, and coming back speeds up. */
function fadeLevel(f: Fade, now: number): number {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return f.out ? 1 : 0;
  const t = Math.min(1, (now - f.since) / (f.out ? FADE_OUT_MS : FADE_BACK_MS));
  return f.out ? 1 - (1 - f.from) * (1 - t) ** 2 : f.from * (1 - t * t);
}

export function GraphCanvas({
  store,
  count,
  loading,
  selected,
  picked,
  onSelect,
  onPick,
  onSelectWip,
  reveal,
  onDrop,
  onActivateRef,
  onMenu,
  messageOf,
  labelFor,
  wip,
  headRow,
  headBranch,
  refKinds,
  refsW,
  graphW: graphPref,
  authorW,
  dateW,
  dateStyle,
  showRefs,
  showAuthor,
  showDate,
  ghost: showGhost,
  bands: showBands,
  naming,
  onResizeRefs,
  onResizeGraph,
  onResizeAuthor,
  onResizeDate,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const nameBox = useRef<HTMLFormElement>(null);
  const size = useRef({ w: 800, h: 600 });
  const [viewH, setViewH] = useState(600);
  const [scrollbarW, setScrollbarW] = useState(0);
  const [paneW, setPaneW] = useState(0);
  const [lanesW, setLanesW] = useState(PAD * 2 + LANE_W);
  const graphW = graphPref > 0 ? graphPref : lanesW;
  // The rows on screen, so the same rows can be offered to screen readers as a list (see below).
  const [win, setWin] = useState({ first: 0, last: 0 });
  const raf = useRef(0);
  const palette = useRef<Palette | null>(null);
  const hover = useRef<number | null>(null);

  const t = useT();
  const [showAvatars] = usePref<boolean>(KEYS.graphAvatars, false);
  const [, setShowRefsPref] = usePref<boolean>(KEYS.graphRefs, true);
  const [, setShowAuthorPref] = usePref<boolean>(KEYS.graphAuthor, true);
  const [, setShowDatePref] = usePref<boolean>(KEYS.graphDate, true);
  const [colMenu, setColMenu] = useState<{ x: number; y: number } | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [authorQuery, setAuthorQuery] = useState("");
  const authorNeedle = authorQuery.trim().toLowerCase();
  const filterInput = useRef<HTMLInputElement>(null);

  const offset = wip ? 1 : 0;
  // A very long list outgrows what a browser can scroll: the scroll bar is stretched (see scrollMap),
  // so a real scroll position is `scale` list pixels each. Everything below reads it through `top`.
  const { range: scrollRange, scale } = scrollMap(count + offset, ROW_H, viewH);
  // Everything the draw loop needs, kept in a ref so `draw` stays stable between renders.
  // A hidden column has no width: the others close up around it.
  const refsEff = showRefs ? refsW : 0;
  // The message keeps at least MIN_MESSAGE_W on a narrow pane: the author column gives way first,
  // then the date, and below their minimums the author column is left out.
  let authEff = showAuthor ? authorW : 0;
  let dateEff = showDate ? dateW : 0;
  if (paneW > 0) {
    let over = authEff + dateEff - (paneW - refsEff - graphW - MIN_MESSAGE_W);
    const cutA = over > 0 && authEff ? Math.min(over, Math.max(0, authEff - MIN_AUTHOR_W)) : 0;
    authEff -= cutA;
    over -= cutA;
    const cutD = over > 0 && dateEff ? Math.min(over, Math.max(0, dateEff - MIN_DATE_W)) : 0;
    dateEff -= cutD;
    over -= cutD;
    if (over > 0) authEff = 0;
  }
  const latest = useRef({ authorQuery: authorNeedle, showAvatars, count, selected, picked, wip, headRow, headBranch, refKinds, refsW: refsEff, graphW, authorW: authEff, dateW: dateEff, dateStyle, ghost: showGhost, bands: showBands, offset, scale });
  latest.current = { authorQuery: authorNeedle, showAvatars, count, selected, picked, wip, headRow, headBranch, refKinds, refsW: refsEff, graphW, authorW: authEff, dateW: dateEff, dateStyle, ghost: showGhost, bands: showBands, offset, scale };

  /** The scroll position in list pixels (a real one, times the stretch). */
  const listTop = () => (scroller.current?.scrollTop ?? 0) * latest.current.scale;

  /** Where each visible commit's ref chips were painted, for hit-testing. */
  const badges = useRef(new Map<number, Badge[]>());
  const press = useRef<{ x: number; y: number; subject: Subject; pointerId: number; ctrl: boolean; shift: boolean } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const tipTimer = useRef(0);
  const tipKey = useRef<string | null>(null);
  const [fullText, setFullText] = useState<{ oid: string; text: string } | null>(null);
  /** Rows whose labels do not all fit: hovering them opens the whole list. */
  const cramped = useRef(new Set<number>());
  /** While a label is hovered, the text of the commits outside its branch is faded. */
  const fade = useRef<Fade | null>(null);
  const fadeTimer = useRef(0);

  const drawAgain = useRef<() => void>(() => undefined);
  const draw = useCallback(() => {
    raf.current = 0;
    const cv = canvas.current;
    const sc = scroller.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !sc || !ctx) return;
    const pal = (palette.current ??= readPalette());
    const lane = (c: number) => pal.lanes[c % LANE_COUNT];

    const { w, h } = size.current;
    const dpr = window.devicePixelRatio || 1;
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw;
      cv.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    badges.current.clear();
    cramped.current.clear();

    const { count: n, selected: sel, wip: wipInfo, headRow: headIdx, headBranch: headName, refKinds: kinds, offset: off } =
      latest.current;
    const authW = latest.current.authorW;
    const datW = latest.current.dateW;
    const base = latest.current.refsW;
    const needle = latest.current.authorQuery;
    const absolute = latest.current.dateStyle === "absolute";
    const laneX = (ln: number) => base + PAD + ln * LANE_W + LANE_W / 2;
    const top = sc.scrollTop * latest.current.scale;
    const total = n + off;
    const firstDisplay = Math.max(0, Math.floor(top / ROW_H));
    const lastDisplay = Math.min(total - 1, Math.ceil((top + h) / ROW_H));
    setWin((w) => (w.first === firstDisplay && w.last === lastDisplay ? w : { first: firstDisplay, last: lastDisplay }));
    const gW = latest.current.graphW;
    const now = Date.now();
    const yOf = (display: number) => display * ROW_H - top;
    const fading = fade.current;
    const faded = fading ? fadeLevel(fading, performance.now()) : 0;
    const veil = (d: number, from: number) => {
      if (faded <= 0) return;
      ctx.fillStyle = rgba(pal.bg, FADE_DEPTH * faded);
      ctx.fillRect(from, yOf(d), w - from, ROW_H);
    };
    if (nameBox.current && latest.current.headRow !== null) {
      nameBox.current.style.transform = `translateY(${yOf(latest.current.headRow + off)}px)`;
    }

    // The working-tree row belongs to HEAD's lane.
    const headLane = headIdx !== null ? (store.rows[headIdx]?.graph.lane ?? 0) : 0;
    const headColor = headIdx !== null ? (store.rows[headIdx]?.graph.color ?? 0) : 0;

    // Pass 0: each commit gets a band in its branch colour that starts at its avatar and ends where
    // the message begins, with a small gap above and below so neighbouring rows stay separate.
    for (let d = Math.max(firstDisplay, off); latest.current.bands && d <= lastDisplay; d++) {
      const row = store.rows[d - off];
      if (!row) break;
      const x0 = laneX(row.graph.lane);
      const x1 = base + gW;
      if (x1 <= x0) continue;
      ctx.fillStyle = rgba(lane(row.graph.color), 0.13);
      ctx.fillRect(x0, yOf(d) + BAND_GAP, x1 - x0, ROW_H - BAND_GAP * 2);
    }

    // Pass 1: row backgrounds (hover and selection). With bands on, the selection fills the text
    // columns and brightens the row's band, which already reaches back to the commit.
    const selDisplay = sel === "wip" ? 0 : sel === null ? null : sel + off;
    const isSel = (d: number) => d === selDisplay || (d >= off && latest.current.picked.has(d - off));
    for (let d = firstDisplay; d <= lastDisplay; d++) {
      if (d === selDisplay || (d >= off && latest.current.picked.has(d - off))) {
        const x1 = base + gW;
        const color = d < off ? headColor : store.rows[d - off]?.graph.color;
        const ln = d < off ? headLane : store.rows[d - off]?.graph.lane;
        if (latest.current.bands && color !== undefined && ln !== undefined) {
          ctx.fillStyle = rgba(lane(color), 0.45);
          ctx.fillRect(laneX(ln), yOf(d) + BAND_GAP, x1 - laneX(ln), ROW_H - BAND_GAP * 2);
          ctx.fillStyle = pal.selected;
          ctx.fillRect(x1, yOf(d) + BAND_GAP, w - x1, ROW_H - BAND_GAP * 2);
        } else {
          ctx.fillStyle = pal.selected;
          ctx.fillRect(0, yOf(d), w, ROW_H);
          ctx.fillStyle = pal.selectedEdge;
          ctx.fillRect(0, yOf(d), 2, ROW_H);
        }
      } else if (d === hover.current) {
        ctx.fillStyle = pal.hover;
        ctx.fillRect(0, yOf(d), w, ROW_H);
      }
    }

    // Every band ends in a bright edge in its own colour, on selected rows too.
    for (let d = Math.max(firstDisplay, off); latest.current.bands && d <= lastDisplay; d++) {
      const row = store.rows[d - off];
      if (!row) break;
      ctx.fillStyle = lane(row.graph.color);
      ctx.fillRect(base + gW - BAND_EDGE, yOf(d) + BAND_GAP, BAND_EDGE, ROW_H - BAND_GAP * 2);
    }

    // Column dividers.
    const authorX = w - datW - authW;
    ctx.fillStyle = pal.border;
    if (base > 0) ctx.fillRect(Math.round(base) - 0.5, 0, 1, h);
    if (authW > 0) ctx.fillRect(Math.round(authorX) - 0.5, 0, 1, h);
    if (datW > 0) ctx.fillRect(Math.round(w - datW) - 0.5, 0, 1, h);

    // Where each visible row's ref chips sit in the left column; drawn in pass 3, but the
    // connector from the last chip to the node is part of the graph and is drawn here.
    ctx.font = `12.5px ${pal.font}`;
    const chipLayouts = new Map<number, ChipLayout>();
    for (let d = Math.max(firstDisplay, off); d <= lastDisplay; d++) {
      const row = store.rows[d - off];
      if (base <= 0 || !row || row.refs.length === 0) continue;
      chipLayouts.set(d, layoutChips(ctx, chipsFor(row.refs, headName, kinds), base - REF_PAD * 2));
    }

    // Hovering a commit that carries no label shows (faded) the branch it belongs to.
    const hoverDisplay = hover.current;
    if (base > 0 && latest.current.ghost && hoverDisplay !== null && hoverDisplay >= off && !chipLayouts.has(hoverDisplay)) {
      const ghost = ghostChip(store, hoverDisplay - off, headName, kinds);
      if (ghost) chipLayouts.set(hoverDisplay, { ...layoutChips(ctx, [ghost], base - REF_PAD * 2), ghost: true });
    }

    // Pass 2: edges and nodes, clipped to the refs and graph columns.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, base + gW, h);
    ctx.clip();
    ctx.lineWidth = 2;
    ctx.lineCap = "round";

    // The working-tree row hangs off HEAD's lane with a dashed connector.
    if (wipInfo && firstDisplay === 0) {
      const x = laneX(headLane);
      const cy = yOf(0) + ROW_H / 2;
      const toY = headIdx !== null ? yOf(headIdx + off) + ROW_H / 2 : cy + ROW_H;
      ctx.strokeStyle = lane(headColor);
      ctx.setLineDash([3, 4]);
      ctx.lineCap = "butt";
      line(ctx, x, cy, x, Math.min(toY, h + ROW_H));
      ctx.setLineDash([]);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(x, cy, AVATAR_R - 1, 0, Math.PI * 2);
      ctx.fillStyle = pal.bg;
      ctx.fill();
      ctx.setLineDash([3, 2.5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
    }

    for (let d = Math.max(firstDisplay, off); d <= lastDisplay; d++) {
      const r = d - off;
      const row = store.rows[r];
      if (!row) break;
      const g = row.graph;
      const y = yOf(d);
      const cy = y + ROW_H / 2;
      const nx = laneX(g.lane);

      for (const [ln, c] of g.through) {
        ctx.strokeStyle = lane(c);
        line(ctx, laneX(ln), y, laneX(ln), y + ROW_H);
      }
      for (const [ln, c] of g.incoming) {
        ctx.strokeStyle = lane(c);
        elbow(ctx, laneX(ln), y, nx, cy);
      }
      for (const [ln, c] of g.outgoing) {
        ctx.strokeStyle = lane(c);
        elbow(ctx, laneX(ln), y + ROW_H, nx, cy);
      }

      // A line from the ref chips to the node ties the label to its commit.
      const layout = chipLayouts.get(d);
      if (layout && layout.items.length > 0) {
        ctx.strokeStyle = lane(g.color);
        const current = layout.items[0].chip.kind === "head";
        ctx.globalAlpha = current ? 1 : 0.45;
        ctx.lineWidth = current ? 2 : 1;
        line(ctx, REF_PAD + layout.end, cy, nx, cy);
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2;
      }

      const merge = row.parents.length > 1;
      const radius = merge ? NODE_R : AVATAR_R;
      // A background-colored halo separates the node from the lines running through it.
      ctx.beginPath();
      ctx.arc(nx, cy, radius + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.bg;
      ctx.fill();
      if (merge) {
        ctx.beginPath();
        ctx.arc(nx, cy, NODE_R + 0.5, 0, Math.PI * 2);
        ctx.fillStyle = lane(g.color);
        ctx.fill();
      } else {
        const picture = avatarImage(row.author_email, row.oid);
        ctx.beginPath();
        ctx.arc(nx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = avatarColor(row.author);
        ctx.fill();
        if (picture) {
          ctx.save();
          ctx.clip();
          ctx.drawImage(picture, nx - radius, cy - radius, radius * 2, radius * 2);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(nx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = lane(g.color);
        ctx.lineWidth = 2;
        ctx.stroke();
        if (!picture) {
          ctx.font = `700 8px ${pal.font}`;
          ctx.fillStyle = "#fff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(initials(row.author), nx, cy + 0.5);
        }
      }
    }
    ctx.restore();

    // Pass 3: text columns. Right-aligned ones first so the message can fill what remains.
    ctx.textBaseline = "middle";
    const messageRight = authorX - 10;
    const messageLeft = base + gW + 6;
    const clipped = (x: number, width: number, d: number, fn: () => void) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, yOf(d), Math.max(0, width), ROW_H);
      ctx.clip();
      fn();
      ctx.restore();
    };

    for (let d = firstDisplay; d <= lastDisplay; d++) {
      const cy = yOf(d) + ROW_H / 2;

      if (d < off && wipInfo) {
        // Looks like the message box it stands for: the commit message is written by selecting the row.
        const boxW = Math.max(60, Math.min(260, messageRight - messageLeft - 90));
        ctx.beginPath();
        ctx.roundRect(messageLeft, cy - 10, boxW, 20, 3);
        ctx.fillStyle = pal.inset;
        ctx.fill();
        ctx.strokeStyle = pal.borderStrong;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = `13px ${pal.font}`;
        ctx.textAlign = "left";
        ctx.fillStyle = pal.dim;
        ctx.fillText("// WIP", messageLeft + 8, cy + 0.5);
        let x = messageLeft + boxW + 12;
        for (const [n, shape, color] of [
          [wipInfo.modified, PATH_PENCIL, pal.mod],
          [wipInfo.added, PATH_PLUS, pal.add],
          [wipInfo.deleted, PATH_MINUS, pal.del],
        ] as const) {
          if (n <= 0) continue;
          icon(ctx, shape, x, cy - ICON / 2, d === selDisplay ? pal.selectedText : color);
          x += ICON + 4;
          ctx.fillStyle = d === selDisplay ? pal.selectedText : pal.text;
          ctx.fillText(String(n), x, cy + 0.5);
          x += ctx.measureText(String(n)).width + 9;
        }
        if (d !== selDisplay && !(headIdx !== null && fading?.rows.has(headIdx))) veil(d, messageLeft);
        continue;
      }

      const r = d - off;
      const row = store.rows[r];
      if (!row) break;

      // Date
      if (datW > 0) {
        ctx.font = `12px ${pal.font}`;
        ctx.fillStyle = isSel(d) ? pal.selectedText : pal.faint;
        ctx.textAlign = "left";
        const stamp = absolute ? absoluteTime(row.time) : relativeTime(row.time, now);
        clipped(w - datW, datW, d, () => ctx.fillText(stamp, w - datW + 12, cy));
      }

      // Author: the name in muted text; the picture only when the preference asks for it.
      if (authW > 0) {
        ctx.textAlign = "left";
        let nameX = authorX + 12;
        if (latest.current.showAvatars) {
          const authorPicture = avatarImage(row.author_email, row.oid);
          ctx.beginPath();
          ctx.arc(nameX + AVATAR_D / 2, cy, AVATAR_D / 2, 0, Math.PI * 2);
          ctx.fillStyle = avatarColor(row.author);
          ctx.fill();
          if (authorPicture) {
            ctx.save();
            ctx.clip();
            ctx.drawImage(authorPicture, nameX, cy - AVATAR_D / 2, AVATAR_D, AVATAR_D);
            ctx.restore();
          } else {
            ctx.font = `700 9px ${pal.font}`;
            ctx.fillStyle = "#fff";
            ctx.textAlign = "center";
            ctx.fillText(initials(row.author), nameX + AVATAR_D / 2, cy + 0.5);
          }
          ctx.textAlign = "left";
          nameX += AVATAR_D + 7;
        }
        ctx.font = `12px ${pal.font}`;
        ctx.fillStyle = isSel(d) ? pal.selectedText : pal.faint;
        ctx.fillText(fit(ctx, row.author, w - datW - nameX - 8), nameX, cy);
      }

      // Ref chips live in their own column on the left.
      const layout = chipLayouts.get(d);
      const rowBadges: Badge[] = [];
      if (layout) {
        ctx.font = `12.5px ${pal.font}`;
        const laneColor = lane(row.graph.color);
        if (layout.ghost) ctx.globalAlpha = 0.5;
        for (const it of layout.items) {
          const x = REF_PAD + it.x;
          const head = it.chip.kind === "head";
          const fill = mix(laneColor, pal.bg, head ? HEAD_FILL : CHIP_FILL);
          const ink = inkOn(fill);
          ctx.beginPath();
          ctx.roundRect(x, cy - CHIP_H / 2, it.w, CHIP_H, 2);
          ctx.fillStyle = fill;
          ctx.fill();
          let tx = x + 6;
          if (head) {
            icon(ctx, PATH_CHECK, tx, cy - ICON / 2, ink);
            tx += ICON + 3;
          }
          ctx.fillStyle = ink;
          ctx.textAlign = "left";
          ctx.fillText(it.label, tx, cy + 0.5);
          // At the right end, where it lives: a cloud (or the owner's picture) for a remote, a laptop for this computer.
          let ix = x + it.w - 5 - ICON;
          if (it.chip.remotes.length > 0) {
            const owner = ownerImage();
            if (owner) {
              ctx.save();
              ctx.beginPath();
              ctx.roundRect(ix, cy - ICON / 2, ICON, ICON, 1);
              ctx.clip();
              ctx.drawImage(owner, ix, cy - ICON / 2, ICON, ICON);
              ctx.restore();
            } else {
              icon(ctx, PATH_CLOUD, ix, cy - ICON / 2, ink);
            }
            ix -= ICON + 3;
          }
          if (it.chip.local) icon(ctx, PATH_LAPTOP, ix, cy - ICON / 2, ink);
          else if (it.chip.kind === "tag") icon(ctx, PATH_TAG, ix, cy - ICON / 2, ink);
          if (!layout.ghost) rowBadges.push({ ref: it.chip.ref, x, w: it.w });
        }
        ctx.globalAlpha = 1;
        if (layout.more > 0) {
          const fill = mix(laneColor, pal.bg, CHIP_FILL);
          ctx.beginPath();
          ctx.roundRect(base - REF_PAD - MORE_W, cy - CHIP_H / 2, MORE_W, CHIP_H, 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.fillStyle = inkOn(fill);
          ctx.textAlign = "center";
          ctx.fillText(`+${layout.more}`, base - REF_PAD - MORE_W / 2, cy + 0.5);
        }
      }
      if (rowBadges.length) {
        badges.current.set(r, rowBadges);
        if (layout && (layout.more > 0 || layout.items.some((it) => it.label !== it.chip.label))) cramped.current.add(r);
      }

      ctx.font = `13px ${pal.font}`;
      ctx.fillStyle = isSel(d) ? pal.selectedText : pal.text;
      ctx.textAlign = "left";
      ctx.fillText(fit(ctx, row.summary, messageRight - messageLeft), messageLeft, cy);

      // An author filter dims every commit by somebody else.
      if (needle && !isSel(d) && !row.author.toLowerCase().includes(needle) && !row.author_email.toLowerCase().includes(needle)) {
        ctx.fillStyle = rgba(pal.bg, 0.62);
        ctx.fillRect(0, yOf(d), w, ROW_H);
      }
      if (!isSel(d) && !fading?.rows.has(r)) veil(d, messageLeft);
    }

    // The next frame of a fade that is still going; one that has come back completely is over.
    if (fading && !fading.out && faded <= 0) fade.current = null;
    else if (fading && faded < 1) raf.current = requestAnimationFrame(() => drawAgain.current());
  }, [store]);
  drawAgain.current = draw;

  const schedule = useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(draw);
  }, [draw]);

  useLayoutEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const measure = () => {
      size.current = { w: sc.clientWidth, h: sc.clientHeight };
      setViewH(sc.clientHeight);
      setPaneW(sc.clientWidth);
      setScrollbarW(sc.offsetWidth - sc.clientWidth);
      if (canvas.current) {
        canvas.current.style.width = `${sc.clientWidth}px`;
        canvas.current.style.height = `${sc.clientHeight}px`;
      }
      schedule();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sc);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [schedule]);

  // The canvas paints its own colors, so a theme change must re-read the tokens.
  useEffect(() => {
    const onTheme = () => {
      palette.current = null;
      schedule();
    };
    window.addEventListener("perseus-theme", onTheme);
    return () => window.removeEventListener("perseus-theme", onTheme);
  }, [schedule]);

  useEffect(() => {
    setLanesW(PAD * 2 + Math.min(store.maxLanes, MAX_GRAPH_LANES) * LANE_W);
  }, [count, store]);

  useEffect(schedule, [count, selected, picked, wip, headRow, headBranch, refKinds, refsEff, authEff, dateEff, dateStyle, showGhost, showBands, showAvatars, authorNeedle, schedule]);

  // Keep the selected row visible (keyboard navigation).
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || selected === null) return;
    const display = selected === "wip" ? 0 : selected + offset;
    const y = display * ROW_H;
    const k = latest.current.scale;
    const top = sc.scrollTop * k;
    if (y < top) sc.scrollTop = y / k;
    else if (y + ROW_H > top + sc.clientHeight) sc.scrollTop = (y + ROW_H - sc.clientHeight) / k;
  }, [selected, offset]);

  useEffect(() => {
    const sc = scroller.current;
    if (!sc || !reveal) return;
    sc.scrollTop = Math.max(0, (reveal.row + offset) * ROW_H - sc.clientHeight / 2) / latest.current.scale;
    // Only a new reveal request should scroll, not a change in the WIP offset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal]);

  // With a stretched scroll bar the wheel moves a fixed number of rows, not a fixed number of real pixels
  // (which would be many rows each); a list that fits scrolls natively.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const onWheel = (e: WheelEvent) => {
      const k = latest.current.scale;
      if (k <= 1 || e.ctrlKey) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * ROW_H : e.deltaMode === 2 ? e.deltaY * sc.clientHeight : e.deltaY;
      sc.scrollTop = Math.max(0, sc.scrollTop * k + dy) / k;
    };
    sc.addEventListener("wheel", onWheel, { passive: false });
    return () => sc.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(tipTimer.current);
      window.clearTimeout(fadeTimer.current);
    },
    [],
  );
  useEffect(() => subscribeAvatars(schedule), [schedule]);

  /** Pointer position relative to the scroller's visible area. */
  const local = (e: { clientX: number; clientY: number }) => {
    const r = scroller.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const subjectUnder = (x: number, y: number) =>
    subjectAt(x, y, listTop(), latest.current.count, badges.current, latest.current.offset);

  const hideTip = () => {
    window.clearTimeout(tipTimer.current);
    tipKey.current = null;
    setTip(null);
    setFocus(null);
  };

  /** Fades what is outside the branch of `row` after a pause; null brings it back. */
  const setFocus = (row: number | null) => {
    window.clearTimeout(fadeTimer.current);
    const start = (rows: ReadonlySet<number>, out: boolean) => {
      const now = performance.now();
      fade.current = { rows, since: now, from: fade.current ? fadeLevel(fade.current, now) : 0, out };
      schedule();
    };
    if (row === null) {
      if (fade.current?.out) start(fade.current.rows, false);
      return;
    }
    fadeTimer.current = window.setTimeout(() => start(ownLine(store, row), true), FADE_DELAY_MS);
  };

  /** The column under `x`, or the commit's own dot; null between them. */
  const partAt = (x: number, row: number): Part | null => {
    const l = latest.current;
    if (x < l.refsW) return badges.current.has(row) ? "refs" : null;
    const right = size.current.w;
    if (x > right - l.dateW) return "date";
    if (x > right - l.dateW - l.authorW) return "author";
    const g = store.rows[row]?.graph;
    if (!g) return null;
    if (Math.abs(x - (l.refsW + PAD + g.lane * LANE_W + LANE_W / 2)) <= AVATAR_R + 1) return "node";
    return x > l.refsW + l.graphW ? "message" : null;
  };

  const showTip = (at: Tip) => {
    setTip(at);
    const commit = store.rows[at.row];
    if (at.part !== "message" || !commit) return;
    messageOf(commit.oid).then(
      (text) => setFullText({ oid: commit.oid, text }),
      () => undefined, // the first line, already shown, is what there is
    );
  };

  const endDrag = () => {
    press.current = null;
    dragRef.current = null;
    setDrag(null);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const { x, y } = local(e);
    if (x > size.current.w) return; // the scrollbar
    const subject = subjectUnder(x, y);
    if (!subject) return;
    hideTip();
    press.current = { x, y, subject, pointerId: e.pointerId, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey };
  };

  const setHover = (display: number | null) => {
    if (hover.current === display) return;
    hover.current = display;
    schedule();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { x, y } = local(e);
    const p = press.current;
    const top = listTop();

    if (p && !dragRef.current && p.subject.kind !== "wip" && isDrag(x - p.x, y - p.y)) {
      scroller.current?.setPointerCapture(p.pointerId);
      dragRef.current = { source: p.subject, x, y, target: null };
      if (scroller.current) scroller.current.style.cursor = "";
    }

    if (dragRef.current) {
      const sc = scroller.current!;
      // Scroll while hovering near the top or bottom edge, so far-away targets are reachable.
      // The same speed in rows however stretched the scroll bar is.
      const step = EDGE_SCROLL_STEP / latest.current.scale;
      if (y < EDGE_SCROLL_ZONE) sc.scrollTop -= step;
      else if (y > size.current.h - EDGE_SCROLL_ZONE) sc.scrollTop += step;

      const found = subjectUnder(x, y);
      const target = sameSubject(found, dragRef.current.source) ? null : found;
      dragRef.current = { ...dragRef.current, x, y, target };
      setDrag(dragRef.current);
      return;
    }

    const display = rowAt(y, top, latest.current.count + latest.current.offset);
    // Plain hover: what the pointer rests on explains itself after a moment.
    const inside = x <= size.current.w && !p;
    const row = display === null || display < latest.current.offset ? null : display - latest.current.offset;
    const part = row === null || !inside ? null : partAt(x, row);
    // The label column only answers where there is a label; everywhere else the whole row does.
    const live = inside && display !== null && (x >= latest.current.refsW || (row !== null && badges.current.has(row)));
    setHover(live ? display : null);
    if (scroller.current) scroller.current.style.cursor = live ? "pointer" : "";
    const key = part === null ? null : `${row}:${part}`;
    if (key !== tipKey.current) {
      hideTip();
      tipKey.current = key;
      if (row !== null && part !== null) {
        if (part === "refs") setFocus(row);
        if (part !== "refs" || cramped.current.has(row)) {
          if (part === "refs") showTip({ row, x, y, part });
          else tipTimer.current = window.setTimeout(() => showTip({ row, x, y, part }), TOOLTIP_DELAY_MS);
        }
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    const d = dragRef.current;
    if (d) {
      if (scroller.current?.hasPointerCapture(e.pointerId)) {
        scroller.current.releasePointerCapture(e.pointerId);
      }
      endDrag();
      if (d.target) onDrop(d.source, d.target);
      return;
    }
    press.current = null;
    if (!p) return;
    if (p.subject.kind === "wip") onSelectWip();
    else if (p.ctrl) onPick(p.subject.row, false);
    else if (p.shift) onPick(p.subject.row, true);
    else onSelect(p.subject.row); // a press without movement is a click
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const { x, y } = local(e);
    if (x > size.current.w) return;
    const subject = subjectUnder(x, y);
    if (subject?.kind === "ref") onActivateRef(subject.name);
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const { x, y } = local(e);
    const subject = subjectUnder(x, y);
    if (!subject) return;
    hideTip();
    if (subject.kind === "wip") onSelectWip();
    else if (!latest.current.picked.has(subject.row)) onSelect(subject.row);
    onMenu(subject, e.clientX, e.clientY);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && dragRef.current) {
      endDrag();
      return;
    }
    if (count === 0) return;
    // The keyboard's own way to the context menu (the menu key, or Shift+F10), next to the selected row.
    if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
      const sc = scroller.current;
      if (!sc || selected === null) return;
      e.preventDefault();
      const display = selected === "wip" ? 0 : selected + offset;
      const box = sc.getBoundingClientRect();
      const y = box.top + Math.min(Math.max(display * ROW_H - listTop(), 0), box.height - ROW_H) + ROW_H / 2;
      onMenu(selected === "wip" ? { kind: "wip" } : { kind: "commit", row: selected }, box.left + 120, y);
      return;
    }
    const page = Math.max(1, Math.floor(size.current.h / ROW_H) - 1);
    // Navigate in display rows so the working-tree row takes part like any other.
    const cur = selected === "wip" ? 0 : selected === null ? -1 : selected + offset;
    const last = count + offset - 1;
    const next =
      e.key === "ArrowDown" ? cur + 1
      : e.key === "ArrowUp" ? cur - 1
      : e.key === "PageDown" ? cur + page
      : e.key === "PageUp" ? cur - page
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    const display = Math.min(last, Math.max(0, next));
    if (display < offset) onSelectWip();
    else onSelect(display - offset);
  };

  const top = listTop();
  const targetBox = (() => {
    const t = drag?.target;
    if (!t || t.kind === "wip") return null;
    const y = (t.row + offset) * ROW_H - top;
    if (t.kind === "ref") {
      const b = badges.current.get(t.row)?.find((x) => x.ref === t.name);
      if (b) return { left: b.x - 2, top: y + 4, width: b.w + 4, height: ROW_H - 8 };
    }
    return { left: 0, top: y, width: size.current.w, height: ROW_H };
  })();
  const tipRowData = tip ? store.rows[tip.row] : undefined;
  const tipChips = tip?.part === "refs" && tipRowData ? chipsFor(tipRowData.refs, headBranch, refKinds) : [];
  const tipLane = (tipRowData?.graph.color ?? 0) % LANE_COUNT;
  const tipText = (() => {
    if (!tip || !tipRowData) return null;
    const who = tipRowData.author_email ? `${tipRowData.author} <${tipRowData.author_email}>` : tipRowData.author;
    switch (tip.part) {
      case "node":
        return tipRowData.parents.length > 1 ? `Merge commit by ${who}` : who;
      case "author":
        return who;
      case "date":
        return new Date(tipRowData.time * 1000).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });
      case "message":
        return fullText?.oid === tipRowData.oid ? fullText.text : tipRowData.summary;
      default:
        return null;
    }
  })();
  // The dividers between the columns, like a spreadsheet's: each follows the pointer and only the message column,
  // or the neighbour when there is none in between, gives way.
  const spare = Math.max(0, paneW - refsEff - graphW - authEff - dateEff - MIN_MESSAGE_W);
  // The left columns can also push the author and the date down to their minimums.
  const push = spare + Math.max(0, authEff - MIN_AUTHOR_W) + Math.max(0, dateEff - MIN_DATE_W);
  const handles = [
    refsEff > 0 && { label: "Resize branch and tag column", at: refsEff, value: refsEff, min: MIN_REFS_W, max: refsEff + push, reset: 190, onChange: onResizeRefs },
    { label: "Resize graph column", at: refsEff + graphW, value: graphW, min: MIN_GRAPH_W, max: graphW + push, reset: 0, onChange: onResizeGraph },
    authEff > 0 && { label: "Resize author column", at: paneW - dateEff - authEff, value: authEff, min: MIN_AUTHOR_W, max: authEff + spare, reset: 170, invert: true, onChange: onResizeAuthor },
    dateEff > 0 && {
      label: "Resize date column",
      at: paneW - dateEff,
      value: dateEff,
      min: MIN_DATE_W,
      max: authEff > 0 ? dateEff + authEff - MIN_AUTHOR_W : dateEff + spare,
      reset: 180,
      invert: true,
      onChange: (w: number) => {
        if (authEff > 0) onResizeAuthor(Math.max(MIN_AUTHOR_W, authEff + dateEff - w));
        onResizeDate(w);
      },
    },
  ].filter((h) => h !== false);
  const showSkeleton = loading && count === 0;

  return (
    <div className="graph-wrap">
      <div className="graph-header" style={{ paddingRight: scrollbarW }}>
        {showRefs && (
          <div className="gh-cell gh-refs" style={{ width: refsW }}>
            {t("graph.colRefs")}
          </div>
        )}
        <div className="gh-cell" style={{ width: graphW }}>
          {t("graph.colGraph")}
        </div>
        <div className="gh-cell gh-grow">{t("graph.colMessage")}</div>
        {authEff > 0 && (
          <div className="gh-cell gh-resizable" style={{ width: authEff }}>
            <span className="gh-label">{t("graph.colAuthor")}</span>
            <button
              type="button"
              className={authorNeedle ? "gh-btn active" : "gh-btn"}
              aria-label={t("graph.filterAuthor")}
              aria-expanded={filterOpen}
              title={t("graph.filterAuthor")}
              onClick={() => {
                setFilterOpen((o) => !o);
                window.setTimeout(() => filterInput.current?.focus(), 0);
              }}
            >
              <Filter size={11} strokeWidth={2.2} />
            </button>
          </div>
        )}
        {dateEff > 0 && (
          <div className="gh-cell gh-resizable" style={{ width: dateEff, paddingRight: 30 }}>
            <span className="gh-label">{t("graph.colDate")}</span>
          </div>
        )}
        <button
          type="button"
          className="gh-btn gh-gear"
          style={{ right: scrollbarW + 4 }}
          aria-label={t("graph.columns")}
          aria-haspopup="menu"
          title={t("graph.columns")}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setColMenu({ x: r.right, y: r.bottom + 4 });
          }}
        >
          <Settings2 size={13} strokeWidth={2} />
        </button>
      </div>
      {handles.map(({ at, ...h }) => (
        // As tall as the column. The wheel still belongs to the list underneath.
        <div
          key={h.label}
          className="gh-handle"
          style={{ left: at }}
          onWheel={(e) => {
            const sc = scroller.current;
            const dy = e.deltaMode === 1 ? e.deltaY * ROW_H : e.deltaY;
            if (sc) sc.scrollTop += dy / latest.current.scale;
          }}
        >
          <Splitter orientation="vertical" {...h} max={Math.max(h.min, h.max)} />
        </div>
      ))}
      {colMenu && (
        <Menu
          x={colMenu.x}
          y={colMenu.y}
          alignRight
          items={
            [
              { id: "refs", label: t("graph.colRefsOption"), checked: showRefs },
              { id: "author", label: t("graph.colAuthorOption"), checked: showAuthor },
              { id: "date", label: t("graph.colDateOption"), checked: showDate },
            ] satisfies MenuItem[]
          }
          onPick={(id) => {
            if (id === "refs") setShowRefsPref(!showRefs);
            else if (id === "author") setShowAuthorPref(!showAuthor);
            else if (id === "date") setShowDatePref(!showDate);
          }}
          onClose={() => setColMenu(null)}
        />
      )}
      {filterOpen && authEff > 0 && (
        <div className="gh-filter" style={{ right: scrollbarW + dateEff + 6 }}>
          <input
            ref={filterInput}
            type="text"
            value={authorQuery}
            placeholder={t("graph.filterPlaceholder")}
            aria-label={t("graph.filterAuthor")}
            onChange={(e) => setAuthorQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setFilterOpen(false);
              }
            }}
          />
          {authorQuery && (
            <button type="button" className="gh-btn" aria-label={t("graph.filterClear")} onClick={() => setAuthorQuery("")}>
              ×
            </button>
          )}
        </div>
      )}

      <div className="graph-body">
        <div
          ref={scroller}
          className={drag ? "graph-scroller dragging" : "graph-scroller"}
          tabIndex={0}
          role="listbox"
          aria-label="Commit history"
          aria-multiselectable={picked.size > 0 || undefined}
          aria-activedescendant={selected === "wip" ? "gc-wip" : selected !== null ? `gc-row-${selected}` : undefined}
          onScroll={() => {
            hideTip();
            schedule();
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={endDrag}
          onPointerLeave={(e) => {
            // The opened label list lies over the graph: moving onto it is not leaving.
            if (e.relatedTarget instanceof Element && e.relatedTarget.closest(".refs-open")) return;
            hideTip();
            setHover(null);
          }}
          onContextMenu={onContextMenu}
          onDoubleClick={onDoubleClick}
          onKeyDown={onKeyDown}
        >
          <canvas ref={canvas} className="graph-canvas" aria-hidden="true" />
          {/* The canvas cannot be read by assistive technology, so the rows on screen are repeated here as options. */}
          {mirroredRows(win.first, win.last, selected === "wip" ? 0 : selected === null ? null : selected + offset, count + offset).map((d) => {
            if (d < offset) {
              return (
                <div key="wip" id="gc-wip" role="option" aria-selected={selected === "wip"} aria-posinset={1} aria-setsize={count + offset} aria-label={describeWip(wip?.files ?? 0)} className="sr-only">
                  {describeWip(wip?.files ?? 0)}
                </div>
              );
            }
            const r = store.rows[d - offset];
            if (!r) return null;
            return (
              <div
                key={r.oid}
                id={`gc-row-${d - offset}`}
                role="option"
                aria-selected={selected === d - offset || picked.has(d - offset)}
                aria-posinset={d + 1}
                aria-setsize={count + offset}
                className="sr-only"
              >
                {describeCommit(r, refKinds)}
              </div>
            );
          })}
          {/* Total scroll height = canvas height (sticky) + this spacer. */}
          <div style={{ height: scrollRange }} />
        </div>

        {showSkeleton && (
          <div className="graph-skeleton" aria-label="Loading commits">
            {Array.from({ length: 14 }, (_, i) => (
              <div key={i} className="gs-row">
                <Skeleton width={10} height={10} />
                <Skeleton width={`${30 + ((i * 37) % 45)}%`} height={10} />
              </div>
            ))}
          </div>
        )}
        {!loading && count === 0 && (
          <EmptyState icon={GitCommitVertical} title="No commits yet" hint="Make your first commit from the working-tree row." />
        )}

        {naming && headRow !== null && (
          <form
            className="branch-name"
            // The first position comes from the next drawing, which knows how far the list is scrolled.
            ref={(el) => {
              nameBox.current = el;
              if (el) schedule();
            }}
            style={{ width: Math.max(refsW, 180) }}
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
              if (name) naming.onCreate(name);
            }}
          >
            <input
              name="name"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              aria-label={t("graph.branchName")}
              placeholder={t("graph.branchNamePlaceholder")}
              onBlur={naming.onCancel}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") naming.onCancel();
              }}
            />
          </form>
        )}

        {/* Interactive feedback lives in the DOM, above the canvas, and never takes pointer events. */}
        <div className="graph-overlay" aria-hidden="true">
          {targetBox && <div className="drop-target" style={targetBox} />}
          {drag && (
            <div className="drag-ghost" style={{ left: drag.x + 14, top: drag.y + 14 }}>
              {labelFor(drag.source)}
            </div>
          )}
          {tip && tipText && !drag && (
            <div
              className={tip.part === "message" ? "graph-tip wide" : "graph-tip"}
              ref={(el) => {
                if (!el) return;
                // Under the row, or above it when there is no room; never past the right edge.
                const rowTop = (tip.row + offset) * ROW_H - listTop();
                const below = rowTop + ROW_H + 2;
                const fits = below + el.offsetHeight <= size.current.h;
                el.style.top = `${fits ? below : Math.max(2, rowTop - el.offsetHeight - 2)}px`;
                el.style.left = `${Math.max(4, Math.min(tip.x - 12, size.current.w - el.offsetWidth - 6))}px`;
              }}
            >
              {tipText}
            </div>
          )}
        </div>
        {tip && !drag && tipChips.length > 0 && (
          <div
            className="refs-open"
            style={{ left: REF_PAD, top: (tip.row + offset) * ROW_H - top + (ROW_H - CHIP_H) / 2, minWidth: refsEff - REF_PAD * 2 }}
            onPointerLeave={hideTip}
          >
            {tipChips.map((c, i) => (
              // The first label only covers its own drawing: presses go through, so it can still be dragged.
              <button
                key={c.ref}
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                className={`ref-chip${c.kind === "head" ? " head" : ""}${i === 0 ? " through" : ""}`}
                style={{ "--lane": `var(--lane-${tipLane})` } as React.CSSProperties}
                onClick={() => onSelect(tip.row)}
                onDoubleClick={() => {
                  hideTip();
                  onActivateRef(c.ref);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  hideTip();
                  onSelect(tip.row);
                  onMenu({ kind: "ref", name: c.ref, row: tip.row }, e.clientX, e.clientY);
                }}
              >
                {c.kind === "head" && <Check size={13} strokeWidth={3} />}
                <span>{c.label}</span>
                {c.local && <Laptop size={13} />}
                {c.kind === "tag" && <Tag size={13} />}
                {c.remotes.length > 0 && <Cloud size={13} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface Chip {
  /** The ref name this chip stands for (what drag and drop acts on): the local branch if there is one. */
  ref: string;
  label: string;
  kind: "head" | "branch" | "remote" | "tag";
  /** The branch exists on this computer. */
  local: boolean;
  /** Remotes that have a branch of this name (`origin`). */
  remotes: string[];
}

/**
 * One chip per branch name: a local branch and its remote copies (`main`, `origin/main`) share a
 * chip that shows a laptop and/or a cloud. The checked-out branch absorbs the separate "HEAD"
 * token and is drawn brighter; a detached HEAD keeps its own chip. `origin/HEAD` is noise and is
 * dropped. Order: checked out, local, remote-only, tags.
 */
function chipsFor(
  refs: readonly string[],
  headBranch: string | null,
  kinds: ReadonlyMap<string, RefInfo["kind"]>,
): Chip[] {
  const byName = new Map<string, Chip>();
  const out: Chip[] = [];
  const hasHeadBranch = headBranch !== null && refs.includes(headBranch);
  for (const ref of refs) {
    if (ref === "HEAD") {
      if (!hasHeadBranch) out.push({ ref, label: "HEAD", kind: "head", local: false, remotes: [] });
      continue;
    }
    const kind = kinds.get(ref) ?? "branch";
    if (kind === "tag") {
      out.push({ ref, label: ref, kind: "tag", local: false, remotes: [] });
      continue;
    }
    const slash = ref.indexOf("/");
    const isRemote = kind === "remote" && slash > 0;
    const name = isRemote ? ref.slice(slash + 1) : ref;
    if (isRemote && name === "HEAD") continue;
    let chip = byName.get(name);
    if (!chip) {
      chip = { ref, label: name, kind: "remote", local: false, remotes: [] };
      byName.set(name, chip);
      out.push(chip);
    }
    if (isRemote) {
      chip.remotes.push(ref.slice(0, slash));
    } else {
      chip.local = true;
      chip.ref = ref;
      chip.kind = ref === headBranch ? "head" : "branch";
    }
  }
  const rank = { head: 0, branch: 1, remote: 2, tag: 3 } as const;
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/**
 * The branch a commit without a label of its own belongs to: the nearest labelled commit above it
 * (newer) drawn in the same branch colour. Only a guess for display, shown faded.
 */
function ghostChip(
  store: CommitStore,
  r: number,
  headBranch: string | null,
  kinds: ReadonlyMap<string, RefInfo["kind"]>,
): Chip | null {
  const row = store.rows[r];
  if (!row || row.refs.length > 0) return null;
  const color = row.graph.color;
  for (let i = r - 1; i >= Math.max(0, r - 4000); i--) {
    const above = store.rows[i];
    if (!above || above.graph.color !== color || above.refs.length === 0) continue;
    const chip = chipsFor(above.refs, headBranch, kinds).find((c) => c.kind !== "tag" && c.label !== "HEAD");
    if (chip) return { ...chip, kind: "branch" };
  }
  return null;
}

interface ChipLayout {
  items: { chip: Chip; x: number; w: number; label: string }[];
  /** Hidden chips that did not fit. */
  more: number;
  /** Right edge of the last chip (relative to the column's padding). */
  end: number;
  /** A guess shown while hovering an unlabelled commit. */
  ghost?: boolean;
}

/** Width a chip needs besides its label: padding, the check mark, and one icon per place it lives. */
const chipExtras = (c: Chip) => {
  const icons = (c.local || c.kind === "tag" ? 1 : 0) + (c.remotes.length > 0 ? 1 : 0);
  return 12 + (c.kind === "head" ? ICON + 3 : 0) + icons * (ICON + 3) + (icons ? 4 : 0);
};

/** The "+N" chip that stands for the labels without room. */
const MORE_W = 28;
const CHIP_GAP = 3;

/**
 * Lays chips out left to right inside `maxW`. The first chip is always shown, shortened with an
 * ellipsis if it alone is too wide; the rest are dropped into a "+N" chip. The last one is stretched,
 * so that the labels of all rows end at the same place.
 */
function layoutChips(ctx: CanvasRenderingContext2D, chips: Chip[], maxW: number): ChipLayout {
  const items: ChipLayout["items"] = [];
  let x = 0;
  for (const chip of chips) {
    const more = chips.length - items.length - 1;
    const room = maxW - x - (more > 0 ? MORE_W + CHIP_GAP : 0);
    const extras = chipExtras(chip);
    const w = ctx.measureText(chip.label).width + extras;
    if (items.length > 0 && w > room) break;
    items.push({ chip, x, w: Math.min(w, room), label: fit(ctx, chip.label, room - extras) });
    x += w + CHIP_GAP;
  }
  const more = chips.length - items.length;
  const last = items[items.length - 1];
  if (last) last.w = Math.max(24, maxW - last.x - (more > 0 ? MORE_W + CHIP_GAP : 0));
  return { items, more, end: last ? maxW : 0 };
}
