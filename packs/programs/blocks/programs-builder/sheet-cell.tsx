// One cell of the sheet's set grid, typed where it stands (design/apps/gym.figcraft, "Program
// sheet parts": SetGridCell). By hand around the generated look, as the library's SetCell is:
// pressed, the cell is a field holding what it showed; Enter or leaving it keeps what was typed,
// Escape puts the old value back. It reads nothing and holds no rule: what was typed is handed to
// `onValueChange`, and the caller says whether it could be read.
import { SetGridCell } from "../programs-parts/set-grid-cell.tsx";
import { useEditInPlace } from "../ui-hooks/use-edit-in-place.ts";

export interface SheetCellProps {
  /** What the cell shows; a dash when it has no value yet. */
  value: string;
  /** What the field is, to a screen reader: "Reps, set 2". */
  name: string;
  /** The value repeats the set above it, or is worked out: drawn faint. */
  faint?: boolean;
  /** The value is missing or could not be read: the cell says what to do, in the fault colour. */
  fault?: boolean;
  /** A whole number (reps, not kilos): a phone shows the keyboard with no point. */
  whole?: boolean;
  /** The cell's size: a phone's is 44 high. */
  size?: "default" | "touch";
  /** Left out, the cell is only read (a figure worked out for a person). */
  onValueChange?: ((value: string) => void) | undefined;
  className?: string;
}

export function SheetCell({
  value,
  name,
  faint = false,
  fault = false,
  whole = false,
  size = "default",
  onValueChange,
  className,
}: SheetCellProps) {
  const edit = useEditInPlace({ value: fault ? "" : value, onValueChange });
  return (
    <SetGridCell
      className={className}
      kind="value"
      size={size}
      state={edit.editing ? "editing" : fault ? "fault" : faint ? "faint" : "rest"}
      value={value || "–"}
      {...(edit.press
        ? {
            rootPress: {
              "data-slot": "set-cell",
              "aria-label": `${name}, ${fault ? value : value || "–"}`,
              ...edit.press,
            },
          }
        : {})}
      valueEdit={
        edit.editing ? (
          <input
            {...edit.field}
            inputMode={whole ? "numeric" : "decimal"}
            aria-label={name}
            size={Math.max(edit.field.value.length, 2)}
            className="field-sizing-content min-w-[2ch] max-w-full bg-transparent tabular-nums outline-none"
          />
        ) : undefined
      }
    />
  );
}
