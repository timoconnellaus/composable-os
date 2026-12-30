// One day of a class: its week across the top, and that day's workout in the same builder.
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { hexOf } from "../looks.ts";
import { addDays, dateLine, mondayOf } from "../model.ts";
import { copyOfWeek, newWorkout, type Week } from "./blocks.ts";
import { datesIn, type GymClass, isWritten, type Stream, timesText } from "./class-plan.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { LibraryContext } from "./library.ts";
import { followKeyboard } from "./phone.ts";
import { PickDialog } from "./pick-dialog.tsx";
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
  stream,
  date,
  onDate,
  onBack,
  onWritten,
}: {
  c: GymClass;
  stream: Stream;
  date: string;
  onDate: (date: string) => void;
  onBack: () => void;
  /** With what to say when it can be undone. */
  onWritten: (change: (now: GymClass["written"]) => GymClass["written"], said?: string) => void;
}) {
  const { library, saved } = useContext(LibraryContext);
  const [picking, setPicking] = useState(false);
  useEffect(followKeyboard, []);
  const monday = mondayOf(date);
  const dates = datesIn(c, monday);
  const [empty, setEmpty] = useState(() => ({ date, week: newWorkout() }));
  if (empty.date !== date) setEmpty({ date, week: newWorkout() });
  const week = c.written[date] ?? empty.week;
  const [workout] = week.workouts;
  const times = dates.find((d) => d.date === date)?.times ?? [];
  const before = addDays(date, -7);
  const workouts = saved.filter((s) => s.kind === "workout");

  const put = (next: Week, said?: string) => onWritten((now) => ({ ...now, [date]: next }), said);
  const free = dates.filter(
    (d) => !isWritten(c.written[d.date]) && isWritten(c.written[addDays(d.date, -7)]),
  );
  const copyWeek = () =>
    onWritten(
      (now) => ({
        ...now,
        ...Object.fromEntries(
          free.flatMap((d) => {
            const was = now[addDays(d.date, -7)];
            return was ? [[d.date, copyOfWeek(was)]] : [];
          }),
        ),
      }),
      `${free.length} ${free.length === 1 ? "workout" : "workouts"} copied from last week`,
    );
  const toWeek = (by: number) =>
    onDate(datesIn(c, addDays(monday, by))[dates.findIndex((d) => d.date === date)]?.date ?? date);

  const full = isWritten(week);
  const last = c.written[before];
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
          Class plan
        </Button>
        <h1 className="text-xl font-semibold">{c.name}</h1>
      </header>
      <section aria-label="Days" className="flex flex-col gap-2">
        <div className="flex items-center gap-1">
          <h2 className="font-medium">Week of {dateLine(monday)}</h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="The week before"
            onClick={() => toWeek(-7)}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" aria-label="The week after" onClick={() => toWeek(7)}>
            <ChevronRightIcon aria-hidden />
          </Button>
          {free.length > 1 ? (
            <Button variant="outline" size="sm" className="ml-auto" onClick={copyWeek}>
              Copy last week
            </Button>
          ) : null}
        </div>
        <ul className="flex gap-2 overflow-x-auto p-1 phone:-mx-4 phone:px-4">
          {dates.map((d) => (
            <DayTab
              key={d.date}
              date={d.date}
              week={c.written[d.date]}
              hex={hexOf(stream)}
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
              {times.length === 1 ? `The ${times[0]} class` : `The ${timesText(times)} classes`}
            </p>
          </div>
          {full ? (
            <CardMenu
              label="Options for this day"
              actions={[
                ...starts,
                {
                  label: "Clear this day",
                  onSelect: () =>
                    onWritten(({ [date]: _, ...now }) => now, `${weekday(date)} cleared`),
                },
              ]}
            />
          ) : null}
        </div>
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
            put({ ...week, workouts: week.workouts.map((w) => ({ ...w, name: e.target.value })) })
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
            onWritten((now) => ({ ...now, [date]: change(now[date] ?? empty.week) }))
          }
        />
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
  hex,
  current,
  onPick,
}: {
  date: string;
  week: Week | undefined;
  hex: string;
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
          {full ? (
            <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: hex }} />
          ) : null}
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
