/** Colour arithmetic for what the canvas paints itself. Colours are `#rrggbb` tokens, or `#rgb`, which the build shortens them to; anything else comes back unchanged. */

type Rgb = [number, number, number];

function parse(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `#rrggbb` plus an alpha as an `rgba()` string. */
export function rgba(hex: string, alpha: number): string {
  const c = parse(hex);
  return c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})` : hex;
}

/** `amount` of `top` laid over `under`, as an opaque colour. */
export function mix(top: string, under: string, amount: number): string {
  const [a, b] = [parse(top), parse(under)];
  if (!a || !b) return top;
  return `#${a.map((v, i) => Math.round(v * amount + b[i] * (1 - amount)).toString(16).padStart(2, "0")).join("")}`;
}

export function luminance(hex: string): number {
  const [r, g, b] = (parse(hex) ?? [0, 0, 0]).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio. */
export function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Black or white, whichever reads better on `fill`. */
export const inkOn = (fill: string): string => (ratio("#ffffff", fill) >= ratio("#000000", fill) ? "#ffffff" : "#000000");

/** How much lane colour a branch label is filled with: the checked-out branch stands out. */
export const CHIP_FILL = 0.3;
export const HEAD_FILL = 0.5;
