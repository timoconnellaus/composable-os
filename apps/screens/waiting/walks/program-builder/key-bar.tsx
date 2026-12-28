// Over a phone's number keypad: the keys it doesn't have, and Next to the number after this one.
import { Button } from "@composable-os/ui/components/button";
import { createPortal } from "react-dom";
import type { Field } from "./model.ts";

/** What is typed: one of a set's numbers, or a plain count. */
export type Typed = Field | "count";

const EXTRAS: Partial<Record<Typed, { key: string; label: string }[]>> = {
  weight: [{ key: "–", label: "Dash, for a range" }],
  percent: [{ key: "–", label: "Dash, for a range" }],
  reps: [
    { key: "–", label: "Dash, for a range" },
    { key: "max", label: "Max" },
  ],
  distance: [{ key: "–", label: "Dash, for a range" }],
  rpe: [{ key: "–", label: "Dash, for a range" }],
  tempo: [{ key: "X", label: "X, as fast as you can" }],
};

export const keypadOf = (typed: Typed) =>
  typed === "weight" || typed === "rpe" ? ("decimal" as const) : ("numeric" as const);

/** A time as its digits are typed: 130 reads 1:30. One or two digits are seconds. */
export function asTime(text: string): string {
  const digits = text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits.length > 2 ? `${digits.slice(0, -2)}:${digits.slice(-2)}` : digits;
}

export function KeyBar({
  typed,
  last,
  onKey,
  onNext,
}: {
  typed: Typed;
  /** There is no number after this one. */
  last: boolean;
  onKey: (key: string) => void;
  onNext: () => void;
}) {
  return createPortal(
    <div
      role="toolbar"
      aria-label="More keys"
      data-keys=""
      className="fixed inset-x-0 z-50 flex items-center gap-2 border-t border-border bg-muted px-3 py-1.5"
      // It stands on the keypad.
      style={{ bottom: "var(--keyboard, 0px)" }}
      // The number keeps the keypad.
      onMouseDown={(e) => e.preventDefault()}
    >
      {EXTRAS[typed]?.map(({ key, label }) => (
        <Button
          key={key}
          variant="outline"
          aria-label={label}
          className="h-11 min-w-14 rounded-lg bg-card text-lg"
          onClick={() => onKey(key)}
        >
          {key}
        </Button>
      ))}
      <Button className="ml-auto h-11 px-6" onClick={onNext}>
        {last ? "Done" : "Next"}
      </Button>
    </div>,
    document.body,
  );
}
