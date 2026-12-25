// The parts of Settings → Opening hours (stage 145): a week's times as rows, each with its days as
// buttons (one row a time, never a row a day), the week drawn as bars, and one day's hours. Drawn
// from .kim/mockups/gym/opening-hours/index.html, screens "When can members be here?" and "When is
// someone on?".
import { formatClockValue, type HoursSpan, type HoursStretch } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { WEEK_DAYS, WeekdayButtons } from "@composable-os/ui/components/weekly-times";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";

export type Day = (typeof WEEK_DAYS)[number]["value"];
export type Stretch = { days: Day[]; from: string; to: string };

/** A time being edited, or a day's one time (no days). */
export interface HoursRow {
  id: string;
  days: string[];
  from: string;
  to: string;
}

export const rowsOf = (weekly: readonly HoursStretch[] | null): HoursRow[] =>
  (weekly ?? []).map((s) => ({
    id: crypto.randomUUID(),
    days: [...s.days],
    from: s.from,
    to: s.to,
  }));

export const stretchesOf = (rows: readonly HoursRow[]): Stretch[] =>
  rows.map(({ days, from, to }) => ({ days: days as Day[], from, to }));

/** What is wrong with the rows, in words; null when they can be kept. The host checks overlaps. */
export function rowsProblem(rows: readonly HoursRow[]): string | null {
  if (rows.some((r) => !r.days.length)) return "Choose the days for each time.";
  return spansProblem(rows);
}
export const spansProblem = (rows: readonly HoursSpan[]): string | null =>
  rows.some((r) => !r.from || !r.to) ? "Add a start and an end for each time." : null;

/** A row to add: the same days as the last, from when it ends. */
const nextRow = (rows: readonly HoursRow[], days: readonly string[]): HoursRow => {
  const last = rows.at(-1);
  return {
    id: crypto.randomUUID(),
    days: last ? [...last.days] : [...days],
    from: last?.to ?? "",
    to: "",
  };
};

/** What a time that ends at or before it starts means; nothing for any other. */
function overnightLine({ from, to }: HoursSpan): string | null {
  if (!from || !to || to > from) return null;
  if (to === from) return "24 hours";
  return to === "00:00" ? "Until midnight" : `Until ${formatClockValue(to)} the next day`;
}

/** Times as rows. With `weekly` each has its days; without, they are one day's. */
export function HoursRows({
  value,
  onChange,
  label,
  weekly = true,
  disabled = false,
}: {
  value: readonly HoursRow[];
  onChange: (rows: HoursRow[]) => void;
  /** What the times are of, for a screen reader: "Open", "Staffed", "Creche". */
  label: string;
  weekly?: boolean;
  disabled?: boolean;
}) {
  const set = (id: string, change: Partial<HoursRow>) =>
    onChange(value.map((r) => (r.id === id ? { ...r, ...change } : r)));
  return (
    <div className="flex flex-col gap-2" data-slot="hours-rows">
      {value.map((row, i) => {
        const nth = value.length > 1 ? ` ${i + 1}` : "";
        const over = overnightLine(row);
        return (
          <fieldset
            key={row.id}
            aria-label={`${label}, time${nth}`}
            disabled={disabled}
            className="flex min-w-0 flex-col gap-2 rounded-md border p-3"
          >
            {weekly ? (
              <WeekdayButtons
                value={row.days}
                label={`${label}, days${nth}`}
                onChange={(days) => set(row.id, { days })}
              />
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="time"
                className="w-32 shrink-0 max-md:h-11"
                aria-label={`${label}, from${nth}`}
                value={row.from}
                onChange={(e) => set(row.id, { from: e.target.value })}
              />
              <span className="text-sm">to</span>
              <Input
                type="time"
                className="w-32 shrink-0 max-md:h-11"
                aria-label={`${label}, to${nth}`}
                value={row.to}
                onChange={(e) => set(row.id, { to: e.target.value })}
              />
              {over ? <span className="text-sm text-muted-foreground">{over}</span> : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto shrink-0 text-muted-foreground max-md:size-11"
                aria-label={`${label}, remove time${nth}`}
                onClick={() => onChange(value.filter((r) => r.id !== row.id))}
              >
                <XIcon />
              </Button>
            </div>
          </fieldset>
        );
      })}
      {disabled ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start max-md:min-h-11"
          onClick={() =>
            onChange([...value, nextRow(value, weekly ? ["mon", "tue", "wed", "thu", "fri"] : [])])
          }
        >
          <PlusIcon />
          Add a time
        </Button>
      )}
    </div>
  );
}

const DAY_MINUTES = 24 * 60;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Each weekday's bars, in minutes: a stretch past midnight ends on the next day. */
function barsOf(rows: readonly HoursStretch[]): { from: number; to: number }[][] {
  const days = WEEK_DAYS.map((): { from: number; to: number }[] => []);
  for (const row of rows) {
    if (!row.from || !row.to) continue;
    const from = minutesOf(row.from);
    const to = minutesOf(row.to);
    WEEK_DAYS.forEach((d, i) => {
      if (!row.days.includes(d.value)) return;
      days[i]?.push({ from, to: to > from ? to : DAY_MINUTES });
      if (to <= from && to > 0) days[(i + 1) % 7]?.push({ from: 0, to });
    });
  }
  return days;
}

/** The week as bars: when it is open, and when someone is on. The rows say the same in words. */
export function WeekBars({
  open,
  staffed,
}: {
  open: readonly HoursStretch[];
  staffed: readonly HoursStretch[];
}) {
  const layers = [
    { key: "open", label: "Open", bars: barsOf(open), look: "bg-muted-foreground/35" },
    { key: "staffed", label: "Staffed", bars: barsOf(staffed), look: "bg-foreground" },
  ];
  return (
    <div aria-hidden className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      {WEEK_DAYS.map((d, i) => (
        <div key={d.value} className="flex items-center gap-3">
          <span className="w-8 shrink-0">{d.short}</span>
          <div className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-sm bg-muted">
            {layers.map((layer) =>
              layer.bars[i]?.map((bar) => (
                <span
                  key={`${layer.key} ${bar.from} ${bar.to}`}
                  className={cn(
                    "absolute",
                    layer.look,
                    layer.key === "open" ? "inset-y-0" : "inset-y-0.5 rounded-xs",
                  )}
                  style={{
                    left: `${(bar.from / DAY_MINUTES) * 100}%`,
                    width: `${((bar.to - bar.from) / DAY_MINUTES) * 100}%`,
                  }}
                />
              )),
            )}
          </div>
        </div>
      ))}
      <div className="flex gap-3">
        <span className="w-8 shrink-0" />
        <div className="grid min-w-0 flex-1 grid-cols-4">
          {["12 am", "6 am", "12 pm", "6 pm"].map((at) => (
            <span key={at}>{at}</span>
          ))}
        </div>
      </div>
      <div className="flex gap-4 pl-11">
        {layers.map((layer) => (
          <span key={layer.key} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-xs", layer.look)} />
            {layer.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A row of a settings list: a name, a line under it and the choice for it. */
export function ChoiceRow<T extends string>({
  title,
  line,
  value,
  options,
  onChange,
  disabled = false,
}: {
  title: string;
  line?: string | undefined;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium wrap-break-word">{title}</p>
        {line ? <p className="text-sm text-muted-foreground">{line}</p> : null}
      </div>
      <Select value={value} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
        <SelectTrigger aria-label={title} className="w-52 max-md:min-h-11 max-sm:w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
