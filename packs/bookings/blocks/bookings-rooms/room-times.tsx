// The days a room can be booked over the chosen day's start times, on the website: booking one, and
// moving one already booked. A price goes under a time only where the room does not cost the same
// at them all, and the places left only where it is shared.
import { formatClock } from "@composable-os/client";
import type { RoomBooking } from "@composable-os/pack-bookings/client";
import {
  dayStrip,
  placesLeft,
  shortPrice,
  timesByPart,
  todayIn,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldTitle } from "../ui-field/field.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

type Run = Pick<
  RoomBooking,
  "times" | "days" | "date" | "today" | "limited" | "next" | "onDay" | "at"
> & { chosen: { startsAt: string } | null };

export function RoomTimes({ run, prices }: { run: Run; prices: boolean }) {
  const id = useId();
  const { times } = run;
  if (times.error) return <CouldNotLoad onAgain={() => void times.refetch?.()} />;
  if (!times.data) return <Loading />;
  const { timeZone: zone, currency } = times.data;
  const last = times.data.days.at(-1)?.date;
  if (!last) return <p>{t("gym.oneToOne.noDay")}</p>;
  // Four weeks are asked for; the strip ends where the room can last be booked.
  const all = dayStrip({ days: run.days }, todayIn(zone), 28);
  const days = all.slice(0, Math.max(7, all.findIndex((d) => d.date === last) + 1));
  const shown = days.find((d) => d.date === run.date);
  const next = run.next && days.find((d) => d.date === run.next?.date);
  return (
    <>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        className="w-full overflow-x-auto p-1"
        aria-label={t("gym.oneToOne.day")}
        value={run.date}
        onValueChange={(day) => day && run.onDay(day)}
      >
        {days.map((d) => (
          <ToggleGroupItem
            key={d.date}
            value={d.date}
            aria-label={d.free ? d.label : `${d.label}, ${t("gym.oneToOne.noTimes")}`}
            className={`h-auto min-h-11 min-w-13 flex-col gap-0 py-1.5 data-[state=on]:border-primary ${d.free ? "" : "text-muted-foreground"}`}
          >
            <span className="font-normal text-xs">{d.weekday}</span>
            {d.day}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {run.today.length ? (
        timesByPart(run.today, zone).map((group) => (
          <div key={group.part} className="grid gap-2">
            <FieldTitle id={`${id}-${group.part}`}>{group.label}</FieldTitle>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              className="grid w-full grid-cols-3 sm:grid-cols-4"
              aria-labelledby={`${id}-${group.part}`}
              value={run.chosen?.startsAt ?? ""}
              onValueChange={(at) => at && run.at(at)}
            >
              {group.times.map((time) => (
                <ToggleGroupItem
                  key={time.startsAt}
                  value={time.startsAt}
                  className="h-auto min-h-11 flex-col gap-0 py-1.5 tabular-nums data-[state=on]:border-primary"
                >
                  {formatClock(time.startsAt, zone)}
                  {prices && time.price !== null ? (
                    <span className="font-normal text-xs">{shortPrice(time.price, currency)}</span>
                  ) : null}
                  {placesLeft(time) ? (
                    <span className="font-normal text-xs">{placesLeft(time)}</span>
                  ) : null}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ))
      ) : (
        <div className="grid justify-items-start gap-3">
          <p>{run.limited || t("gym.oneToOne.noTimesOn", { day: shown?.label ?? "" })}</p>
          {next && next.date !== run.date ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => run.onDay(next.date)}
            >
              {t("gym.oneToOne.nextFree", { day: next.label })}
            </Button>
          ) : null}
        </div>
      )}
    </>
  );
}
