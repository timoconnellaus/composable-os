// The staff timetable (stage 96 step 7): the week's classes, a band each for the morning and the
// afternoon and evening, drawn by the generated StaffTimetableView (frame 10150; on a phone, one
// day of it, 16465). Read from the host's day view, a day at a time; a class's chip opens its
// class list, "Book someone in" the desk, an empty week its class settings. How full a class is
// and whether it is done are the host's; this shows its answers in the class's own zone.
// Not designed yet (stage 96 step 7's Status): the class sheets drawn on the week (book, move,
// cancel; a chip opens the class list instead), and who came to a done class ("13 of 14 came":
// the day view gives places taken, not who came).
import type { ScreenLinks } from "@composable-os/client";
import { addDays, formatDay, plural, todayIn, weekOf } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { takenLabel, viewerTimeZone } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { StaffTimetableView, type StaffTimetableViewProps } from "./timetable-view.tsx";

type Day = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>;
type Klass = Day["classes"][number];
type Chip = StaffTimetableViewProps["crewWeeks2"][number]["visitChips"][number];

/** The bands of a day, by when a class starts in its own zone: before noon, then the rest. */
const BANDS = [
  { id: "morning", name: "Morning", from: 0, to: 12 },
  { id: "later", name: "Afternoon and evening", from: 12, to: 24 },
] as const;

function hourIn(klass: Klass): number {
  if (!klass.startsAt) return 0;
  const hour = new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    hourCycle: "h23",
    timeZone: klass.timeZone ?? undefined,
  }).format(new Date(klass.startsAt));
  return Number(hour);
}

/** A class's chip: its time, its name and how full it is; done once it has ended. */
function chipOf(klass: Klass, open: ((classId: string) => void) | undefined, now: number): Chip {
  const ended = klass.endsAt ? Date.parse(klass.endsAt) < now : false;
  const name = klass.title ?? klass.classType?.name ?? "Class";
  return {
    id: klass.id,
    time: klass.startsAt ?? "",
    what: name,
    where: klass.state === "cancelled" ? "Cancelled" : takenLabel(klass),
    state: klass.state === "cancelled" ? "away" : ended ? "done" : "default",
    ...(open
      ? {
          visitChipPress: {
            role: "button",
            tabIndex: 0,
            "aria-label": `Open ${name}`,
            className: "self-stretch cursor-pointer",
            onClick: () => open(klass.id),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                open(klass.id);
              }
            },
          },
        }
      : {}),
  };
}

/** The view's props from the week's days, as the host gave them. */
export function timetableProps(
  week: { date: string; day: Day | undefined }[],
  chosen: string,
  today: string,
  on: {
    open?: (classId: string) => void;
    choose?: (date: string) => void;
    previous?: () => void;
    next?: () => void;
    bookSomeoneIn?: () => void;
    classSettings?: () => void;
  } = {},
  now: number = Date.now(),
): StaffTimetableViewProps {
  const monday = week[0]?.date ?? chosen;
  // Sunday only when it has classes: the gym's week is Monday to Saturday.
  const shown = week.filter((d, i) => i < 6 || (d.day?.classes.length ?? 0) > 0);
  const classes = shown.flatMap((d) => d.day?.classes ?? []);
  const inBand = (band: (typeof BANDS)[number], list: Klass[]) =>
    list.filter((k) => hourIn(k) >= band.from && hourIn(k) < band.to);
  const chosenDay = week.find((d) => d.date === chosen)?.day?.classes ?? [];
  return {
    empty: classes.length === 0,
    weekStart: monday,
    day: chosen,
    // The empty week's header (17536, 19153) still names it in words.
    title: `Week of ${formatDay(monday, { weekday: "long", month: "long", year: false })}`,
    timeZone: classes.find((k) => k.timeZone)?.timeZone ?? null,
    dayHeads: shown.map((d) => ({
      id: d.date,
      day: d.date,
      count: d.day?.classes.length ?? 0,
      today: d.date === today,
    })),
    crewWeeks: BANDS.map((band) => ({
      id: band.id,
      name: band.name,
      line: plural(inBand(band, classes).length, "class", "classes"),
      weekDays: shown.map((d) => {
        const chips = inBand(band, d.day?.classes ?? []).map((k) => chipOf(k, on.open, now));
        return {
          id: d.date,
          // A day with no class in the band says so, as the design draws it.
          visitChips: chips.length ? chips : [{ id: `${d.date}-none`, state: "empty" as const }],
        };
      }),
    })),
    toggleGroupItems: shown.map((d) => ({
      id: d.date,
      day: formatDay(d.date, { weekday: "short", month: false, year: false }),
      pressed: d.date === chosen,
      toggleGroupItemPress: { onClick: () => on.choose?.(d.date) },
    })),
    crewWeeks2: BANDS.map((band) => {
      const list = inBand(band, chosenDay);
      return {
        id: band.id,
        name: band.name,
        line: plural(list.length, "class", "classes"),
        visitChips: list.map((k) => chipOf(k, on.open, now)),
      };
    }).filter((band) => band.visitChips.length > 0),
    previousWeekPress: { onClick: on.previous },
    nextWeekPress: { onClick: on.next },
    ...(on.bookSomeoneIn
      ? {
          bookSomeoneInPress: { onClick: on.bookSomeoneIn },
          buttonPress: { onClick: on.bookSomeoneIn, "aria-label": "Book someone in" },
        }
      : {}),
    ...(on.classSettings ? { actionPress: { onClick: on.classSettings } } : {}),
    emptyStateDescription: "No classes are on the timetable for this week.",
  };
}

/** The staff timetable as the admin shows it: this week, from today in this browser's zone. */
export function StaffTimetable({
  bookings,
  links,
}: {
  bookings: Pick<BookingsHooks, "useDay">;
  links?: ScreenLinks;
}) {
  const timeZone = viewerTimeZone();
  const today = todayIn(timeZone);
  const [monday, setMonday] = useState(() => weekOf(today));
  const [chosen, setChosen] = useState(today);
  // A day each, Monday to Sunday: seven reads, always in this order.
  const d0 = bookings.useDay({ date: monday, timeZone });
  const d1 = bookings.useDay({ date: addDays(monday, 1), timeZone });
  const d2 = bookings.useDay({ date: addDays(monday, 2), timeZone });
  const d3 = bookings.useDay({ date: addDays(monday, 3), timeZone });
  const d4 = bookings.useDay({ date: addDays(monday, 4), timeZone });
  const d5 = bookings.useDay({ date: addDays(monday, 5), timeZone });
  const d6 = bookings.useDay({ date: addDays(monday, 6), timeZone });
  const reads = [d0, d1, d2, d3, d4, d5, d6];
  if (reads.some((r) => r.isPending)) return <p aria-busy="true">Loading the timetable…</p>;
  if (reads.some((r) => r.error)) return <FieldError>We could not load the timetable.</FieldError>;
  const move = (days: number) => {
    const next = addDays(monday, days);
    setMonday(next);
    setChosen(next <= today && today < addDays(next, 7) ? today : next);
  };
  const props = timetableProps(
    reads.map((r, i) => ({ date: addDays(monday, i), day: r.data })),
    chosen,
    today,
    {
      choose: setChosen,
      previous: () => move(-7),
      next: () => move(7),
      ...(links
        ? {
            open: (classId: string) => links.go(links.screen("classList", classId)),
            bookSomeoneIn: () => links.go(links.screen("desk")),
            classSettings: () => links.go(links.list("bookings.class")),
          }
        : {}),
    },
  );
  return (
    <section aria-label="Timetable">
      <StaffTimetableView {...props} />
    </section>
  );
}
