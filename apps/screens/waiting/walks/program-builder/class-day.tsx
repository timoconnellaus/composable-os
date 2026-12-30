// One day of a class: its week across the top, and that day's workout in the same builder.
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { addDays, dateLine, mondayOf } from "../model.ts";
import { copyOfWeek, newWorkout, type Week } from "./blocks.ts";
import {
  contentOf,
  datesIn,
  different,
  filled,
  type GymClass,
  gapsIn,
  inWords,
  isEmptyWeek,
  isWritten,
  repeating,
  withWorkout,
  workoutOn,
} from "./class-plan.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { LibraryContext } from "./library.ts";
import { followKeyboard } from "./phone.ts";
import { PickDialog } from "./pick-dialog.tsx";
import { ReadWeek } from "./read-week.tsx";
import { fromSaved } from "./saved.ts";
import { OneWorkout } from "./thing-page.tsx";
import { TODAY } from "./when.ts";
import { exerciseNames } from "./workout-heading.tsx";

const longDay = (date: string) =>
  new Date(date).toLocaleDateString("en-AU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
const weekday = (date: string) =>
  new Date(date).toLocaleDateString("en-AU", { weekday: "long", timeZone: "UTC" });

export function ClassDay({
  c,
  date,
  onDate,
  onBack,
  onChange,
}: {
  c: GymClass;
  date: string;
  onDate: (date: string) => void;
  onBack: () => void;
  /** With what to say when it can be undone. */
  onChange: (change: (now: GymClass) => GymClass, said?: string) => void;
}) {
  const { library, saved } = useContext(LibraryContext);
  const [picking, setPicking] = useState(false);
  useEffect(followKeyboard, []);
  const monday = mondayOf(date);
  const dates = datesIn(c, monday);
  const [blank] = useState(newWorkout);
  const { from } = contentOf(c, monday);
  const repeated = from !== monday;
  const week = workoutOn(c, date) ?? blank;
  const [workout] = week.workouts;
  const times = dates.find((d) => d.date === date)?.times ?? [];
  const before = addDays(date, -7);
  const last = workoutOn(c, before);
  const workouts = saved.filter((s) => s.kind === "workout");
  const put = (next: Week, said?: string) => onChange((now) => withWorkout(now, date, next), said);
  const empty = isEmptyWeek(c, monday);
  const gaps = gapsIn(c, monday);

  const full = isWritten(week);
  const starts: CardAction[] = [
    { label: "Use a saved workout", onSelect: () => setTimeout(() => setPicking(true)) },
    ...(isWritten(last)
      ? [
          {
            label: `Copy last ${weekday(date)}`,
            onSelect: () => put(copyOfWeek(last), `Copied from ${dateLine(before)}`),
          },
        ]
      : []),
  ];
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 self-start text-muted-foreground"
          onClick={onBack}
        >
          <ChevronLeftIcon aria-hidden />
          {c.name}
        </Button>
      </header>
      <section aria-label="Days" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <h1 className="text-xl font-semibold">Week of {dateLine(monday)}</h1>
          <Button
            variant="ghost"
            size="icon"
            aria-label="The week before"
            onClick={() => onDate(before)}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="The week after"
            onClick={() => onDate(addDays(date, 7))}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
          {empty && gaps.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => onChange((now) => repeating(now, monday), "Same as last week")}
            >
              Same as last week
            </Button>
          ) : !repeated && gaps.length > 1 ? (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() =>
                onChange((now) => filled(now, monday), `${gaps.length} days filled from last week`)
              }
            >
              Fill the gaps from last week
            </Button>
          ) : null}
        </div>
        <ul className="-mx-1 flex gap-2 overflow-x-auto p-1 phone:-mx-4 phone:px-4">
          {dates.map((d) => (
            <DayTab
              key={d.date}
              date={d.date}
              week={workoutOn(c, d.date)}
              current={d.date === date}
              onPick={() => onDate(d.date)}
            />
          ))}
        </ul>
      </section>
      <section aria-labelledby="the-day" className="mx-auto flex w-full max-w-2xl flex-col">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id="the-day" aria-live="polite" className="text-lg font-semibold">
              {longDay(date)}
            </h2>
            <p className="text-muted-foreground">
              {times.length === 1 ? `The ${times[0]} class` : `The ${inWords(times)} classes`}
            </p>
          </div>
          {full && !repeated ? (
            <CardMenu
              label="Options for this day"
              actions={[
                ...starts,
                {
                  label: "Clear this day",
                  onSelect: () =>
                    onChange(
                      (now) => withWorkout(now, date, undefined),
                      `${weekday(date)} cleared`,
                    ),
                },
              ]}
            />
          ) : null}
        </div>
        {repeated ? (
          <>
            <p className="mt-4">This week is the same as the week of {dateLine(from)}.</p>
            <div className="mt-3 mb-6 flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onDate(datesIn(c, from)[dates.findIndex((d) => d.date === date)]?.date ?? from)
                }
              >
                Edit the week of {dateLine(from)}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onChange((now) => different(now, monday))}
              >
                Make this week different
              </Button>
            </div>
            {full ? (
              <div className="px-5 phone:px-3">
                <ReadWeek unnumbered week={week} sought={workout?.id} />
              </div>
            ) : (
              <p className="text-muted-foreground">Nothing written for this day</p>
            )}
          </>
        ) : (
          <>
            {full ? null : (
              <div className="mt-3 flex flex-wrap gap-2">
                {starts.map((a) => (
                  <Button key={a.label} variant="outline" onClick={a.onSelect}>
                    {a.label}
                  </Button>
                ))}
              </div>
            )}
            <Input
              aria-label="Workout name"
              placeholder="Name this workout"
              autoComplete="off"
              value={workout?.name ?? ""}
              onChange={(e) =>
                put({
                  ...week,
                  workouts: week.workouts.map((w) => ({ ...w, name: e.target.value })),
                })
              }
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className={cn(
                "mt-3 -ml-2 field-sizing-content h-10 w-auto min-w-72 max-w-full self-start px-2 text-xl font-semibold shadow-none md:text-xl phone:ml-0 phone:w-full",
                "border-transparent bg-transparent hover:border-border phone:border-border phone:bg-card",
                "placeholder:font-normal",
              )}
            />
            <OneWorkout
              key={workout?.id}
              week={week}
              onWeek={(change) =>
                onChange((now) => withWorkout(now, date, change(workoutOn(now, date) ?? blank)))
              }
            />
          </>
        )}
      </section>
      {picking ? (
        <PickDialog
          title="Use a saved workout"
          description={
            full
              ? `It replaces ${workout?.name || "the workout"} on ${longDay(date)}`
              : longDay(date)
          }
          placeholder="Search workouts"
          choices={workouts.map((s) => ({
            id: s.id,
            name: s.name,
            detail: s.its.blocks.map((b) => b.name).join(", "),
          }))}
          onPick={(id) => {
            const one = workouts.find((s) => s.id === id);
            setPicking(false);
            if (one) put(fromSaved(one, library), `${one.name} added`);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </div>
  );
}

function DayTab({
  date,
  week,
  current,
  onPick,
}: {
  date: string;
  week: Week | undefined;
  current: boolean;
  onPick: () => void;
}) {
  const shown = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (current) shown.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);
  const full = isWritten(week);
  const names = full
    ? week.workouts[0]?.name || week.blocks.map((b) => exerciseNames(week, b)).join(", ")
    : "";
  return (
    <li ref={shown} className="min-w-28 flex-1">
      <button
        type="button"
        aria-current={current}
        className={cn(
          "flex h-full min-h-20 w-full cursor-pointer flex-col gap-1 rounded-lg border-2 px-3 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
          full ? "border-border bg-card" : "border-dashed border-input",
          current && "border-solid border-foreground",
        )}
        onClick={onPick}
      >
        <span className="flex items-center gap-2 text-muted-foreground">
          {date === TODAY
            ? "Today"
            : new Date(date).toLocaleDateString("en-AU", {
                weekday: "short",
                day: "numeric",
                timeZone: "UTC",
              })}
        </span>
        <span className={cn("line-clamp-2", full ? "font-medium" : "text-muted-foreground")}>
          {full ? names : "Nothing written"}
        </span>
      </button>
    </li>
  );
}
