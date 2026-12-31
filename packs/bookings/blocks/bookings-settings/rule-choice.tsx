// A choice inside a rule's sentence: the usual ones, what it is now, and any other number, which
// opens a small dialog for it. Every rule of Class settings and of a class type is made of these.
import { minutesWords, type RuleChoice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingChoice } from "../ui-setting-sentence/setting-sentence.tsx";

const NONE = "none";
const OTHER = "other";

/** How another number is asked for. */
export interface OtherNumber {
  /** The dialog's title: what the number is ("Booking opens"). */
  title: string;
  /** What it counts: `minutes` is asked in minutes, hours or days; `clock` is a time of day. */
  unit:
    | "days"
    | "hours"
    | "minutes"
    | "classes"
    | "places"
    | "people"
    | "count"
    | "percent"
    | "money"
    | "clock";
  min: number;
  max: number;
  /** The steps between allowed numbers (1 when left out). */
  step?: number;
}

const UNITS = [
  { value: "1", label: "minutes" },
  { value: "60", label: "hours" },
  { value: "1440", label: "days" },
] as const;

/** The unit a number of minutes is best asked in. */
const unitOf = (minutes: number | null) =>
  minutes && minutes % 1440 === 0 ? "1440" : minutes && minutes % 60 === 0 ? "60" : "1";

const clockOf = (minute: number | null) =>
  minute === null
    ? ""
    : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** The number typed, in what the setting holds; null when it is not one. */
function typed(text: string, unit: OtherNumber["unit"], times: string): number | null {
  if (unit === "clock") {
    const [hours, minutes] = text.split(":").map(Number);
    return hours === undefined || minutes === undefined || Number.isNaN(hours + minutes)
      ? null
      : hours * 60 + minutes;
  }
  if (!text.trim()) return null;
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  return unit === "minutes" ? Math.round(n * Number(times)) : n;
}

const wordsOf = (n: number, unit: OtherNumber["unit"]) =>
  unit === "minutes" ? minutesWords(n) : String(n);

function OtherDialog({
  other,
  current,
  onClose,
  onSave,
}: {
  other: OtherNumber;
  current: number | null;
  onClose: () => void;
  onSave: (value: number) => void;
}) {
  const [times, setTimes] = useState<string>(unitOf(current));
  const [text, setText] = useState(() =>
    other.unit === "clock"
      ? clockOf(current)
      : current === null
        ? ""
        : String(other.unit === "minutes" ? current / Number(unitOf(current)) : current),
  );
  const [wrong, setWrong] = useState<string | null>(null);
  const id = useId();
  const words = {
    days: t("gym.classSettings.other.days"),
    hours: t("gym.classSettings.other.hours"),
    minutes: t("gym.classSettings.other.howLong"),
    classes: t("gym.classSettings.other.classes"),
    people: t("gym.classSettings.other.people"),
    count: t("gym.classSettings.other.count"),
    places: t("gym.classSettings.other.places"),
    percent: t("gym.classSettings.other.percent"),
    money: t("gym.classSettings.other.price"),
    clock: t("gym.classSettings.other.time"),
  }[other.unit];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{other.title}</DialogTitle>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const value = typed(text, other.unit, times);
            const step = other.step ?? (other.unit === "money" ? 0.01 : 1);
            if (
              value === null ||
              value < other.min ||
              value > other.max ||
              (other.unit !== "money" && value % step !== 0)
            ) {
              setWrong(
                t("gym.classSettings.other.between", {
                  least: wordsOf(other.min, other.unit),
                  most: wordsOf(other.max, other.unit),
                }),
              );
              return;
            }
            onSave(value);
            onClose();
          }}
        >
          <Field
            need="required"
            missing={t(
              other.unit === "clock"
                ? "gym.classSettings.other.missingTime"
                : "gym.classSettings.other.missing",
            )}
          >
            <FieldLabel htmlFor={id}>{words}</FieldLabel>
            <div className="flex gap-2">
              <Input
                id={id}
                type={other.unit === "clock" ? "time" : "number"}
                inputMode={other.unit === "clock" ? undefined : "decimal"}
                step={other.unit === "clock" ? undefined : "any"}
                className="max-md:h-11"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setWrong(null);
                }}
              />
              {other.unit === "minutes" && (
                <Select value={times} onValueChange={setTimes}>
                  <SelectTrigger
                    className="shrink-0 max-md:h-11"
                    aria-label={t("gym.classSettings.other.unit")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNITS.map((unit) => (
                      <SelectItem key={unit.value} value={unit.value}>
                        {unit.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            {wrong && <FieldError>{wrong}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" className="max-md:h-11" onClick={onClose}>
              {t("gym.classSettings.cancel")}
            </Button>
            <Button type="submit" className="max-md:h-11">
              {t("gym.classSettings.save")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** A choice of words inside a sentence, for a rule that holds one of a few. */
export function WordPick({
  label,
  value,
  choices,
  none,
  onPick,
}: {
  label: string;
  value: string | null;
  choices: readonly RuleChoice[];
  /** The words for no value of its own, picked as ""; left out, there is always one. */
  none?: string;
  onPick: (value: string) => void;
}) {
  return (
    <SettingChoice
      aria-label={label}
      value={value || NONE}
      onValueChange={(next) => onPick(next === NONE ? "" : next)}
    >
      {none === undefined ? null : <SelectItem value={NONE}>{none}</SelectItem>}
      {choices.map((choice) => (
        <SelectItem key={choice.value} value={choice.value}>
          {choice.label}
        </SelectItem>
      ))}
    </SettingChoice>
  );
}

/** One choice: `value` is the number held, null when there is none (`none`'s words). */
export function RulePick({
  label,
  value,
  choices,
  none,
  noneLast = false,
  other,
  disabled,
  onPick,
}: {
  /** What a screen reader calls it: the sentence it is in. */
  label: string;
  value: number | null;
  choices: readonly RuleChoice[];
  /** The words for no number of its own ("the same time of day"); left out, there is always one. */
  none?: string;
  noneLast?: boolean;
  other?: OtherNumber;
  disabled?: boolean;
  onPick: (value: number | null) => void;
}) {
  const [asking, setAsking] = useState(false);
  const empty = none === undefined ? null : <SelectItem value={NONE}>{none}</SelectItem>;
  return (
    <>
      <SettingChoice
        aria-label={label}
        value={value === null ? NONE : String(value)}
        {...(disabled ? { disabled: true } : {})}
        onValueChange={(next) => {
          if (next === OTHER) setAsking(true);
          else onPick(next === NONE ? null : Number(next));
        }}
      >
        {!noneLast && empty}
        {choices.map((choice) => (
          <SelectItem key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
        {other && <SelectItem value={OTHER}>{t("gym.classSettings.other")}</SelectItem>}
        {noneLast && empty}
      </SettingChoice>
      {asking && other && (
        <OtherDialog
          other={other}
          current={value}
          onClose={() => setAsking(false)}
          onSave={onPick}
        />
      )}
    </>
  );
}
