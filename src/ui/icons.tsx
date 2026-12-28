import type { SVGProps } from "react";

type Props = { size?: number } & Omit<SVGProps<SVGSVGElement>, "width" | "height">;

/** Strokes drawn on lucide's 24-unit grid, for the few shapes it has no icon for. */
function Line({ size = 18, children, ...rest }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

const TRAY = "M7 12H4.5L2 16v4a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-4l-2.5-4H17M2 16h5.5l1.5 2h6l1.5-2H22";

/** A tray with an arrow going in: put changes aside. */
export const StashIcon = (p: Props) => (
  <Line {...p}>
    <path d={TRAY} />
    <path d="M12 3v10M8.5 9.5 12 13l3.5-3.5" />
  </Line>
);

/** The same tray with the arrow coming out: bring them back. */
export const PopIcon = (p: Props) => (
  <Line {...p}>
    <path d={TRAY} />
    <path d="M12 13V3M8.5 6.5 12 3l3.5 3.5" />
  </Line>
);

/** A commit on its line. */
export const CommitIcon = (p: Props) => (
  <Line {...p}>
    <path d="M2 12h6M16 12h6" />
    <circle cx="12" cy="12" r="4" />
  </Line>
);

/** The small filled triangle of drop-downs and list headings. */
export function Caret({ open = true, size = 9, className }: { open?: boolean; size?: number; className?: string }) {
  return (
    <svg className={className ? `caret ${className}` : "caret"} width={size} height={size} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
      <path d={open ? "M0.5 2.5h9L5 7.8z" : "M2.5 0.5v9L7.8 5z"} />
    </svg>
  );
}
