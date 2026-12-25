// What a room costs: a price for each length with a membership and with none, what each extra
// person adds, and another price for starts on some days between two times.

import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { Input } from "../ui-input/input.tsx";
import { WeekdayButtons } from "../ui-weekly-times/weekly-times.tsx";
import { blankTime, type Draft, type DraftLength, type DraftTime } from "./draft.ts";

function Amount({
  label,
  symbol,
  value,
  onChange,
}: {
  label: string;
  symbol: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <span className="relative block">
      <span
        aria-hidden
        className="absolute inset-y-0 left-3 flex items-center text-muted-foreground text-sm"
      >
        {symbol}
      </span>
      <Input
        className="pl-8 max-md:h-11"
        inputMode="decimal"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}

/** Prices in rows by length, under the words of who pays them. */
function Grid<K extends string>({
  columns,
  minutes,
  symbol,
  valueAt,
  onChange,
}: {
  columns: readonly { key: K; label: string }[];
  minutes: readonly number[];
  symbol: string;
  valueAt: (minutes: number, key: K) => string;
  onChange: (minutes: number, key: K, value: string) => void;
}) {
  const template = {
    gridTemplateColumns: `minmax(3.5rem, 5rem) repeat(${columns.length}, minmax(0, 9rem))`,
  };
  const cells: ReactNode[] = minutes.map((n) => (
    <div key={n} className="grid items-center gap-2" style={template}>
      <span className="text-sm">{t("gym.roomSetUp.min", { count: n })}</span>
      {columns.map((c) => (
        <Amount
          key={c.key}
          symbol={symbol}
          label={t("gym.roomSetUp.lengthPrice", { who: c.label, minutes: n })}
          value={valueAt(n, c.key)}
          onChange={(value) => onChange(n, c.key, value)}
        />
      ))}
    </div>
  ));
  return (
    <div className="grid gap-2">
      <div className="grid items-end gap-2 text-muted-foreground text-xs" style={template}>
        <span />
        {columns.map((c) => (
          <span key={c.key}>{c.label}</span>
        ))}
      </div>
      {cells}
    </div>
  );
}

const WHO = [
  { key: "price", label: "gym.roomSetUp.members" },
  { key: "other", label: "gym.roomSetUp.others" },
] as const;

export function Prices({
  draft,
  symbol,
  problem,
  onChange,
}: {
  draft: Draft;
  symbol: string;
  problem: ReactNode;
  onChange: (values: Partial<Draft>) => void;
}) {
  const minutes = draft.lengths.map((l) => l.minutes);
  const who = WHO.map((w) => ({ key: w.key, label: t(w.label) }));
  // Booked by the place, each person pays the same.
  const extra = !draft.byPlace && draft.most > 1;
  const columns: { key: "price" | "other" | "extra"; label: string }[] = [
    ...who,
    ...(extra ? [{ key: "extra" as const, label: t("gym.roomSetUp.extra") }] : []),
  ];
  const lengthAt = (n: number, values: Partial<DraftLength>) =>
    onChange({ lengths: draft.lengths.map((l) => (l.minutes === n ? { ...l, ...values } : l)) });
  const timeAt = (key: string, change: (time: DraftTime) => DraftTime) =>
    onChange({ times: draft.times.map((x) => (x.key === key ? change(x) : x)) });
  if (!minutes.length) return null;
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Grid
          columns={columns}
          minutes={minutes}
          symbol={symbol}
          valueAt={(n, key) => draft.lengths.find((l) => l.minutes === n)?.[key] ?? ""}
          onChange={(n, key, value) => lengthAt(n, { [key]: value })}
        />
        <p className="text-muted-foreground text-sm">{t("gym.roomSetUp.priceSays")}</p>
      </div>
      {draft.times.map((time, i) => (
        <fieldset
          key={time.key}
          aria-label={t("gym.roomSetUp.timeRow", { nth: i + 1 })}
          className="grid gap-3 rounded-md border p-3"
        >
          <WeekdayButtons
            label={t("gym.roomSetUp.timeRow", { nth: i + 1 })}
            value={time.weekdays}
            onChange={(weekdays) => timeAt(time.key, (x) => ({ ...x, weekdays }))}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Input
              type="time"
              className="w-34 max-md:h-11"
              aria-label={t("gym.roomDay.from")}
              value={time.from}
              onChange={(e) => timeAt(time.key, (x) => ({ ...x, from: e.target.value }))}
            />
            <span>{t("gym.roomDay.until").toLowerCase()}</span>
            <Input
              type="time"
              className="w-34 max-md:h-11"
              aria-label={t("gym.roomDay.until")}
              value={time.until}
              onChange={(e) => timeAt(time.key, (x) => ({ ...x, until: e.target.value }))}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-auto max-md:size-11"
              aria-label={t("gym.roomSetUp.removeTime", { nth: i + 1 })}
              onClick={() => onChange({ times: draft.times.filter((x) => x.key !== time.key) })}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
          <Grid
            columns={who}
            minutes={minutes}
            symbol={symbol}
            valueAt={(n, key) => time.prices[n]?.[key] ?? ""}
            onChange={(n, key, value) =>
              timeAt(time.key, (x) => ({
                ...x,
                prices: {
                  ...x.prices,
                  [n]: { price: "", other: "", ...x.prices[n], [key]: value },
                },
              }))
            }
          />
        </fieldset>
      ))}
      {problem}
      {draft.times.length < 12 ? (
        <Plus
          label={t("gym.roomSetUp.addTime")}
          onClick={() => onChange({ times: [...draft.times, blankTime()] })}
        />
      ) : null}
    </div>
  );
}

export const Plus = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button
    type="button"
    variant="ghost"
    className="-ml-3 w-fit text-primary-ink max-md:h-11"
    onClick={onClick}
  >
    <PlusIcon aria-hidden />
    {label}
  </Button>
);
