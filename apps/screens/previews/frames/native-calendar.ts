// The sample data of CalendarView's mock-ups: a made-up family's month (../data/calendar.ts), the
// states of the member's Calendar tab (stage 142).
import {
  CALENDAR_SAYS,
  type CalendarEntry,
  calendarDays,
  childrenKey,
  entryDetail,
  entryState,
  entryTitle,
  monthCells,
  monthTitle,
} from "@composable-os/client";
import type { CalendarViewProps } from "../../../../blocks/native-calendar/calendar-view.tsx";
import { TODAY } from "../../src/fake.ts";
import { emptyCalendar, familyCalendar } from "../data/calendar.ts";

const press = () => {};
const MARCH = "2026-03-01";
const FEBRUARY = "2026-02-01";

/** The view's data for a month, as calendar-screen.tsx makes it. */
function drawn(
  entries: readonly CalendarEntry[],
  children: { id: string; name: string }[],
  month: string,
  day: string | null = null,
): CalendarViewProps {
  const names = childrenKey(children);
  return {
    title: CALENDAR_SAYS.title,
    month: {
      title: monthTitle(month, TODAY),
      previous: { label: CALENDAR_SAYS.previous, onPress: press },
      next: { label: CALENDAR_SAYS.next, onPress: press },
      legend: names ? { mine: CALENDAR_SAYS.you, child: names } : null,
      onDay: press,
      weeks: monthCells(entries, { month, today: TODAY, day }),
    },
    days: calendarDays(entries, { month, today: TODAY, day }).map((group) => ({
      key: group.day,
      title: group.title,
      rows: group.entries.map((entry) => ({
        key: entry.id,
        title: entryTitle(entry),
        detail: entryDetail(entry),
        whose: entry.person.name ?? undefined,
        state: entryState(entry) ?? undefined,
        onPress: press,
      })),
    })),
  };
}

const march = familyCalendar({ from: MARCH, until: "2026-05-01" });
const february = familyCalendar({ from: FEBRUARY, until: "2026-02-28" });
const nobody = emptyCalendar();
const book = { label: "Book a class", onPress: press };

export const fixture = {
  main: drawn(march.entries, march.children, MARCH),
  /** The Saturday the two children are on. */
  aDayPressed: drawn(march.entries, march.children, MARCH, "2026-03-07"),
  nothingThatDay: {
    ...drawn(march.entries, march.children, MARCH, "2026-03-04"),
    nothing: { words: "Nothing on Wed 4 Mar", book },
  },
  nothingBooked: {
    ...drawn(nobody.entries, nobody.children, MARCH),
    nothing: { words: "Nothing booked", book },
  },
  aMonthGoneBy: drawn(february.entries, february.children, FEBRUARY),
  noSignal: {
    ...drawn(march.entries, march.children, MARCH),
    kept: "No signal. This is from 9:12 am.",
  },
  failed: { ...drawn([], [], MARCH), failed: { onAgain: press } },
  cancelled: {
    ...drawn(march.entries.slice(0, -1), march.children, MARCH),
    notice: {
      message: "Cancelled: Mobility, Mon 16 Mar, 7:00 pm",
      action: "Undo",
      onAction: press,
    },
  },
  longNames: drawn(
    march.entries.map((entry) => ({
      ...entry,
      title: `${entry.title} and conditioning for beginners`,
      place: "The upstairs studio by the climbing wall",
      person: entry.person.self ? entry.person : { ...entry.person, name: "Maximiliana-Rose" },
    })),
    [
      { id: "1", name: "Maximiliana-Rose" },
      { id: "2", name: "Bartholomew" },
      { id: "3", name: "Evangeline" },
    ],
    MARCH,
  ),
} satisfies Record<string, CalendarViewProps>;
