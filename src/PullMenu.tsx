import { useT, type Key } from "./i18n";
import type { PullMode } from "./ipc";
import { PopoverButton } from "./ui";
import { Caret } from "./ui/icons";

/** What the Pull button does: fetch only, or one of Git's ways to pull. */
export type PullDefault = "fetch" | PullMode;

const CHOICES: { id: PullDefault; label: Key }[] = [
  { id: "fetch", label: "tb.fetchAll" },
  { id: "merge", label: "tb.pullMerge" },
  { id: "ff_only", label: "tb.pullFf" },
  { id: "rebase", label: "tb.pullRebase" },
];

export const pullLabel = (d: PullDefault): Key => CHOICES.find((c) => c.id === d)?.label ?? "tb.pullFf";

interface Props {
  value: PullDefault;
  disabled: boolean;
  /** False with no upstream branch: only fetching is possible then. */
  canPull: boolean;
  onDefault: (d: PullDefault) => void;
  onRun: (d: PullDefault) => void;
}

/** The arrow beside Pull. The circle of a row makes it the button's default; its name does it now. */
export function PullMenu({ value, disabled, canPull, onDefault, onRun }: Props) {
  const t = useT();
  return (
    <PopoverButton
      role="menu"
      align="center"
      width={300}
      label={t("tb.pullOptions")}
      className="pull-menu"
      render={(props) => (
        <button className="split-arrow" aria-label={t("tb.pullOptions")} disabled={disabled} {...props}>
          <Caret />
        </button>
      )}
    >
      {(close) => (
        <>
          <p>{t("tb.pullPick")}</p>
          {CHOICES.map((c) => (
            <div key={c.id} className="pull-row">
              <button
                role="menuitemradio"
                aria-checked={c.id === value}
                aria-label={t("tb.pullMakeDefault", { what: t(c.label) })}
                className="pull-radio"
                onClick={() => onDefault(c.id)}
              />
              <button
                data-stop
                role="menuitem"
                className="menu-item"
                disabled={c.id !== "fetch" && !canPull}
                onClick={() => {
                  close();
                  onRun(c.id);
                }}
              >
                {t(c.label)}
              </button>
            </div>
          ))}
        </>
      )}
    </PopoverButton>
  );
}
