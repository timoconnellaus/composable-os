// The customer's calendar (stage 142, ADR 2020), for the web: everything booked for them and the
// children they act for, whichever pack it is: a month to press a day of, and the list under it by
// day. The same list and month as the phone's Calendar tab (native-calendar), from the same shared
// logic. Each entry downloads as a file a calendar app opens, and leads to the section of the page
// where its pack changes it. It names no pack, and whose entries these are is the host's
// (me.calendar).
import {
  type CalendarAnswer,
  type CalendarHooks,
  calendarRange,
  monthAfter,
  monthStart,
  todayIn,
} from "@composable-os/client";
import { useRef, useState } from "react";
import { CalendarView, type CalendarViewProps } from "./calendar-view.tsx";

export function YourCalendar({
  calendar,
  sectionHref,
  book,
}: {
  calendar: Pick<CalendarHooks, "useCalendar">;
} & Pick<CalendarViewProps, "sectionHref" | "book">) {
  // The answer before this one: its zone and its children stay while another month is on its way.
  const last = useRef<CalendarAnswer | null>(null);
  const today = todayIn(last.current?.timeZone);
  const [asked, setAsked] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const month = asked ?? monthStart(today);
  const read = calendar.useCalendar(calendarRange(month, today));
  if (read.data) last.current = read.data;
  return (
    <CalendarView
      month={month}
      today={today}
      day={day}
      now={Date.now()}
      read={read}
      family={last.current?.children ?? []}
      onStep={(by) => {
        setAsked(monthAfter(month, by));
        setDay(null);
      }}
      onDay={setDay}
      sectionHref={sectionHref}
      book={book}
    />
  );
}
