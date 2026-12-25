// How long something about a person lasts, as part of a sentence: "until [we say so]" or
// "until [a day] [16 Feb]". The day is the day it is over: it ends as that day begins.
import { Input } from "@composable-os/ui/components/input";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import type { Ref } from "react";

const FOREVER = "we say so";
const DAY = "a day";

export function UntilSentence({
  before,
  day,
  onDayChange,
  first,
  label,
  inputRef,
  invalid = false,
}: {
  before: string;
  /** Null: until staff say so. Empty: a day, not chosen yet. */
  day: string | null;
  onDayChange: (day: string | null) => void;
  /** The first day that may be picked (tomorrow), YYYY-MM-DD. */
  first: string;
  /** The date's name for a screen reader. */
  label: string;
  inputRef?: Ref<HTMLInputElement>;
  invalid?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <SettingSentence
        before={before}
        value={day === null ? FOREVER : DAY}
        hasAfter={false}
        selectTriggerProps={{
          value: day === null ? "open" : "day",
          onValueChange: (next) => onDayChange(next === "day" ? (day ?? "") : null),
        }}
        selectTriggerChildren={
          <>
            <SelectItem value="open">{FOREVER}</SelectItem>
            <SelectItem value="day">{DAY}</SelectItem>
          </>
        }
      />
      {day === null ? null : (
        <Input
          ref={inputRef}
          type="date"
          className="w-40 max-md:h-11"
          aria-label={label}
          aria-invalid={invalid}
          min={first}
          value={day}
          onChange={(event) => onDayChange(event.target.value)}
        />
      )}
    </div>
  );
}
