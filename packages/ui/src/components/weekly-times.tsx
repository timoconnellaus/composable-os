// When something is on each week (the owner, 2026-12-17): one row per time, with the days it is on
// as buttons, as a repeating event in a calendar app. A class at 6 am and 6 pm is two rows, each
// with its own days. And the day buttons on their own, for one time's days.
//
// By hand: the design library no longer draws new parts (2026-12-15).
import { Button } from "@composable-os/ui/components/button";
import { FieldError } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";

/** The days of a week, by the keys a record stores them under. */
export const WEEK_DAYS = [
  { value: "mon", short: "Mon", label: "Monday" },
  { value: "tue", short: "Tue", label: "Tuesday" },
  { value: "wed", short: "Wed", label: "Wednesday" },
  { value: "thu", short: "Thu", label: "Thursday" },
  { value: "fri", short: "Fri", label: "Friday" },
  { value: "sat", short: "Sat", label: "Saturday" },
  { value: "sun", short: "Sun", label: "Sunday" },
] as const;

/** Whether a field's choices are the days of the week, so it is picked with `WeekdayButtons`. */
export const areWeekDays = (options: readonly { value: string }[] | undefined): boolean =>
  options?.length === WEEK_DAYS.length &&
  WEEK_DAYS.every((d) => options.some((o) => o.value === d.value));

export interface WeekdayButtonsProps {
  value: readonly string[];
  onChange: (days: string[]) => void;
  /** What the days are of, for a screen reader ("Days"). */
  label: string;
  id?: string;
  /** Whether the last day on can be switched off. */
  allowNone?: boolean;
  className?: string;
}

/** Seven buttons, Monday first, those that are on filled. */
export function WeekdayButtons({
  value,
  onChange,
  label,
  id,
  allowNone = true,
  className,
}: WeekdayButtonsProps) {
  return (
    <ToggleGroup
      id={id}
      type="multiple"
      variant="outline"
      spacing={1}
      aria-label={label}
      className={cn("w-full", className)}
      value={[...value]}
      onValueChange={(days: string[]) => {
        if (!days.length && !allowNone) return;
        onChange(WEEK_DAYS.map((d) => d.value).filter((d) => days.includes(d)));
      }}
    >
      {WEEK_DAYS.map((d) => (
        <ToggleGroupItem
          key={d.value}
          value={d.value}
          aria-label={d.label}
          className="min-w-0 flex-1 px-0 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background"
        >
          {d.short}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** One time, and the days it is on. */
export interface WeeklyTime {
  id: string;
  days: string[];
  /** The time of day it starts, "06:00". */
  starts: string;
  /** In minutes, as typed. */
  length: string;
}

const minutesOf = (time: string) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
};

/** What is wrong with the times, in words; null when they can be kept. */
export function weeklyTimesProblem(times: readonly WeeklyTime[]): string | null {
  const on = new Set<string>();
  for (const t of times) {
    for (const day of t.days) {
      if (t.starts && on.has(`${day} ${t.starts}`)) {
        return `${WEEK_DAYS.find((d) => d.value === day)?.label} has the same time twice`;
      }
      on.add(`${day} ${t.starts}`);
    }
  }
  if (times.some((t) => !t.days.length)) return "Choose the days";
  if (times.some((t) => !t.starts)) return "Enter the start time";
  if (times.some((t) => !(Number(t.length) > 0))) return "Enter how long it is";
  return null;
}

/** A row to add: the same days as the last, starting when it ends. */
export function nextWeeklyTime(times: readonly WeeklyTime[], id: string): WeeklyTime {
  const last = times.at(-1);
  if (!last) return { id, days: [], starts: "", length: "60" };
  const at = last.starts ? minutesOf(last.starts) + (Number(last.length) || 0) : Number.NaN;
  const two = (n: number) => String(n).padStart(2, "0");
  return {
    id,
    days: [...last.days],
    starts: at < 24 * 60 ? `${two(Math.floor(at / 60))}:${two(at % 60)}` : "",
    length: last.length,
  };
}

export interface WeeklyTimesProps {
  value: readonly WeeklyTime[];
  onChange: (times: WeeklyTime[]) => void;
  /** Whether the last day of a time can be switched off: not for one already kept. */
  allowNone?: boolean;
  className?: string;
}

/** A row for each time: its days, when it starts and its minutes. */
export function WeeklyTimes({ value, onChange, allowNone = true, className }: WeeklyTimesProps) {
  const set = (id: string, change: Partial<WeeklyTime>) =>
    onChange(value.map((t) => (t.id === id ? { ...t, ...change } : t)));
  const problem = weeklyTimesProblem(value);
  return (
    <div data-slot="weekly-times" className={cn("flex flex-col gap-2", className)}>
      {value.map((t, i) => {
        const nth = value.length > 1 ? ` ${i + 1}` : "";
        return (
          <fieldset
            key={t.id}
            aria-label={`Time${nth}`}
            className="flex min-w-0 flex-col gap-2 rounded-md border p-3"
          >
            <WeekdayButtons
              value={t.days}
              allowNone={allowNone}
              label={`Days${nth}`}
              onChange={(days) => set(t.id, { days })}
            />
            <div className="flex items-center gap-2">
              <Input
                type="time"
                required
                className="w-32 shrink-0 max-md:w-36"
                aria-label={`Starts${nth}`}
                value={t.starts}
                onChange={(e) => set(t.id, { starts: e.target.value })}
              />
              <Input
                type="number"
                required
                min={5}
                max={1440}
                inputMode="numeric"
                className="w-20 shrink-0"
                aria-label={`Minutes${nth}`}
                value={t.length}
                onChange={(e) => set(t.id, { length: e.target.value })}
              />
              <span className="text-sm text-muted-foreground">min</span>
              {value.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto shrink-0 text-muted-foreground"
                  aria-label={`Remove time${nth}`}
                  onClick={() => onChange(value.filter((x) => x.id !== t.id))}
                >
                  <XIcon />
                </Button>
              ) : null}
            </div>
          </fieldset>
        );
      })}
      {problem?.endsWith("twice") ? <FieldError>{problem}</FieldError> : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => onChange([...value, nextWeeklyTime(value, crypto.randomUUID())])}
      >
        <PlusIcon />
        Add a time
      </Button>
    </div>
  );
}
