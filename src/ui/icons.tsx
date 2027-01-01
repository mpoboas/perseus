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

/** The marks of the two hosts, for the entries that lead to them. */
export const GitHubMark = ({ size = 16, className }: { size?: number; className?: string }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);
export const GitLabMark = ({ size = 16, className }: { size?: number; className?: string }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="m23.6 9.593-.033-.086L20.3.981a.851.851 0 0 0-.336-.405.875.875 0 0 0-1 .054.875.875 0 0 0-.29.44l-2.205 6.748H7.537L5.332 1.07a.857.857 0 0 0-.29-.441.875.875 0 0 0-1-.054.859.859 0 0 0-.336.405L.433 9.502l-.032.086a6.066 6.066 0 0 0 2.012 7.01l.011.009.03.021 4.976 3.727 2.462 1.863 1.5 1.132a1.009 1.009 0 0 0 1.22 0l1.499-1.132 2.462-1.863 5.006-3.749.012-.01A6.068 6.068 0 0 0 23.6 9.593z" />
  </svg>
);

/** The small filled triangle of drop-downs and list headings. */
export function Caret({ open = true, size = 9, className }: { open?: boolean; size?: number; className?: string }) {
  return (
    <svg className={className ? `caret ${className}` : "caret"} width={size} height={size} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
      <path d={open ? "M0.5 2.5h9L5 7.8z" : "M2.5 0.5v9L7.8 5z"} />
    </svg>
  );
}
