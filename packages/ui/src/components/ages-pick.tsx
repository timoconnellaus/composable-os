// The ages something is for, as staff set them (stage 144; agreed mock-up:
// .kim/mockups/gym/ages/gym.html, "Class types"): nothing until "Ages" is pressed, then
// "For ages 6 to 12" with its choices in the sentence. The youngest are in months, "6 months to 24
// months", and then both ends are. It keeps no rule: who is let in by them is the host's.
import { Button } from "@composable-os/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";

/** Ages: from, to (none: and over), in years or months. Null is for everyone. */
export type PickedAges = { from: number | null; to: number | null; in: "years" | "months" } | null;

const YEARS = [...Array.from({ length: 21 }, (_, i) => i + 1), 25, 30, 40, 50, 55, 60, 65, 70];
/** Months to start at, listed before the years; and the months to end at. */
const FROM_MONTHS = [1, 3, 6, 9, 12, 18, 24, 30];
const TO_MONTHS = [3, 6, 9, 12, 18, 24, 30, 36, 42, 48];
const NONE = "none";

/** The list's numbers, with the one it has though the list leaves it out. */
const withOne = (list: readonly number[], one: number | null) =>
  one === null || list.includes(one) ? list : [...list, one].sort((a, b) => a - b);

export interface AgesPickProps {
  value: PickedAges;
  onChange: (value: PickedAges) => void;
  /** What "Ages" sets first. */
  start?: NonNullable<PickedAges>;
  disabled?: boolean;
  className?: string;
}

export function AgesPick({
  value,
  onChange,
  start = { from: 16, to: null, in: "years" },
  disabled,
  className,
}: AgesPickProps) {
  if (!value) {
    return (
      <Button
        type="button"
        variant="ghost"
        className={cn("w-fit max-md:h-11", className)}
        disabled={disabled}
        onClick={() => onChange(start)}
      >
        <PlusIcon />
        Ages
      </Button>
    );
  }
  const inMonths = value.in === "months";
  const pick = (
    label: string,
    chosen: string,
    options: { value: string; label: string }[],
    onPick: (value: string) => void,
  ) => (
    <Select value={chosen} onValueChange={onPick} disabled={disabled}>
      <SelectTrigger className="w-auto max-md:h-11" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;
  return (
    <div
      role="group"
      aria-label="Ages"
      className={cn("flex flex-wrap items-center gap-2 text-sm", className)}
    >
      <span>For ages</span>
      {pick(
        "From age",
        value.from === null ? NONE : `${value.in}:${value.from}`,
        [
          ...(value.from === null ? [{ value: NONE, label: "any" }] : []),
          ...withOne(FROM_MONTHS, inMonths ? value.from : null).map((n) => ({
            value: `months:${n}`,
            label: months(n),
          })),
          ...withOne(YEARS, inMonths ? null : value.from).map((n) => ({
            value: `years:${n}`,
            label: String(n),
          })),
        ],
        (picked) => {
          const unit = picked.startsWith("months") ? "months" : "years";
          const from = Number(picked.split(":")[1]);
          // Six months is not six years: the other end goes with a change of unit.
          const to = unit === value.in && value.to !== null && value.to >= from ? value.to : null;
          onChange({ from, to, in: unit });
        },
      )}
      {pick(
        "To age",
        value.to === null ? NONE : String(value.to),
        [
          { value: NONE, label: "and over" },
          ...withOne(inMonths ? TO_MONTHS : YEARS, value.to)
            .filter((n) => value.from === null || n >= value.from)
            .map((n) => ({ value: String(n), label: `to ${inMonths ? months(n) : n}` })),
        ],
        (picked) => {
          const to = picked === NONE ? null : Number(picked);
          // Neither end is no ages at all.
          onChange(to === null && value.from === null ? null : { ...value, to });
        },
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="max-md:size-11"
        aria-label="Remove the ages"
        disabled={disabled}
        onClick={() => onChange(null)}
      >
        <XIcon />
      </Button>
    </div>
  );
}
