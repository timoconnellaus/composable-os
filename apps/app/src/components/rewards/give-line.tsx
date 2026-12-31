// "The member gets [money off their next payment] [30.00]" (stage 189): what one person gets for a
// friend, as a sentence. An amount is saved as the box is left.
import { FieldError } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingChoice, SettingLine } from "@composable-os/ui/components/setting-sentence";
import { useState } from "react";
import { fromMajorInput, toMajorInput } from "#/lib/money";
import { counted, type Give, withHeld } from "./words";

const WHAT = [
  ["nothing", "nothing"],
  ["off", "money off their next payment"],
  ["credit", "credit"],
  ["free:week", "free weeks"],
  ["free:month", "free months"],
  ["free:payment", "free payments"],
] as const;
const COUNTS = [1, 2, 3, 4, 6, 8, 12];
const FIRST = 3000;

const keyOf = (give: Give) => (give.what === "free" ? `free:${give.unit}` : give.what);

function giveOf(key: string, held: Give): Give {
  const amount = "amount" in held ? held.amount : FIRST;
  if (key === "off" || key === "credit") return { what: key, amount };
  if (key === "nothing") return { what: key };
  const unit = key.slice("free:".length) as "week" | "month" | "payment";
  return { what: "free", unit, count: held.what === "free" ? held.count : 1 };
}

export function GiveLine({
  who,
  give,
  currency,
  locked,
  onChange,
}: {
  /** "The member", "The friend". */
  who: string;
  give: Give;
  currency: string | null;
  locked: boolean;
  onChange: (give: Give) => void;
}) {
  const key = keyOf(give);
  return (
    <SettingLine>
      <span>{`${who} gets`}</span>
      {give.what === "free" ? (
        <SettingChoice
          aria-label={`How many ${who.toLowerCase()} gets`}
          value={String(give.count)}
          disabled={locked}
          onValueChange={(v) => onChange({ ...give, count: Number(v) })}
        >
          {withHeld(COUNTS, give.count).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n}
            </SelectItem>
          ))}
        </SettingChoice>
      ) : null}
      {"amount" in give && currency ? (
        <Amount
          key={give.amount}
          label={`How much ${who.toLowerCase()} gets (${currency})`}
          amount={give.amount}
          currency={currency}
          locked={locked}
          onSave={(amount) => onChange({ ...give, amount })}
        />
      ) : null}
      <SettingChoice
        aria-label={`What ${who.toLowerCase()} gets`}
        value={key}
        disabled={locked}
        shown={
          give.what === "free"
            ? counted(give.count, `free ${give.unit}`).slice(String(give.count).length + 1)
            : undefined
        }
        onValueChange={(v) => onChange(giveOf(v, give))}
      >
        {WHAT.map(([value, words]) => (
          <SelectItem
            key={value}
            value={value}
            disabled={!currency && (value === "off" || value === "credit")}
          >
            {words}
          </SelectItem>
        ))}
      </SettingChoice>
    </SettingLine>
  );
}

/** An amount inside a sentence, in whole money: "30", "12.50". */
export function Amount({
  label,
  amount,
  currency,
  locked,
  onSave,
}: {
  label: string;
  amount: number;
  currency: string;
  locked: boolean;
  onSave: (amount: number) => void;
}) {
  const held = toMajorInput(amount, currency);
  const [text, setText] = useState(held);
  const [problem, setProblem] = useState(false);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Input
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        className="h-8 w-24 tabular-nums max-md:h-11"
        value={text}
        disabled={locked}
        aria-invalid={problem}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(false);
        }}
        onBlur={() => {
          if (text.trim() === held) return;
          const minor = fromMajorInput(text, currency);
          if (!minor) return setProblem(true);
          onSave(minor);
        }}
      />
      {problem ? <FieldError>Write an amount, like 25</FieldError> : null}
    </span>
  );
}
