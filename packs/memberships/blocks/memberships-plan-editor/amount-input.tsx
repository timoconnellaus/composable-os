// An amount as it is typed in the plan editor (stages 151 and 160): the currency's own sign in
// front, a number in the box. A price and a joining fee use the same one.
import { formatMajor } from "@composable-os/client";
import { Input } from "../ui-input/input.tsx";

/** The currency's own sign, as an amount is written with it: "$". */
const signOf = (currency: string | null) => formatMajor(0, currency).replace(/[\d.,\s]/g, "");

export function AmountInput({
  label,
  currency,
  value,
  errorId,
  onChange,
}: {
  label: string;
  currency: string | null;
  value: string;
  /** The message that says what is wrong with it, when something is. */
  errorId?: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative w-28">
      <span
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
        aria-hidden
      >
        {signOf(currency)}
      </span>
      <Input
        className="pl-7 tabular-nums max-sm:h-11"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
