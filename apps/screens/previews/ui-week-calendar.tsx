import { useState } from "react";
import {
  WeekCalendar,
  type WeekCalendarEvent,
} from "../../../blocks/ui-week-calendar/week-calendar.tsx";
import { WorkRow } from "../../../blocks/ui-work-row/work-row.tsx";

export const width = 1120;

interface Session extends WeekCalendarEvent {
  title: string;
  who: string;
  count: string;
  over?: boolean;
}

const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAYS = NAMES.map((weekday, index) => ({
  date: `2026-03-0${index + 2}`,
  weekday,
  day: String(index + 2),
  label: `${FULL[index]} ${index + 2} March`,
  today: index === 0,
}));

const session = (
  id: string,
  day: number,
  start: number,
  minutes: number,
  title: string,
  who: string,
  count: string,
  over = false,
): Session => ({
  id,
  date: DAYS[day]?.date ?? "",
  start,
  end: start + minutes,
  title,
  who,
  count,
  over,
});

const EVENTS: Session[] = [
  session("a", 0, 6 * 60 + 30, 45, "Morning HIIT", "Alex · Studio 1", "14 / 16", true),
  session("b", 0, 9 * 60 + 30, 60, "Strength", "Sam · Studio 1", "8 / 8"),
  session("c", 0, 12 * 60 + 15, 45, "Lunchtime Yoga", "Priya · Studio 2", "20 / 20"),
  session("d", 0, 18 * 60, 45, "Evening Spin", "Sam · Bike room", "11 / 16"),
  session("e", 1, 6 * 60 + 30, 45, "Morning HIIT", "Sam · Studio 1", "12 / 16"),
  session("f", 1, 18 * 60, 60, "Boxing Basics", "Dani · Studio 1", "16 / 16"),
  session("g", 2, 7 * 60, 60, "Strength", "Sam · Studio 1", "6 / 16"),
  session("h", 3, 18 * 60, 60, "Boxing Basics", "Dani · Studio 1", "10 / 16"),
  session("i", 3, 18 * 60, 45, "Evening Spin", "Sam · Bike room", "12 / 16"),
  session("j", 5, 9 * 60, 120, "Open gym", "Alex · Gym floor", "18 booked"),
];

const clock = (minute: number) => {
  const hour = Math.floor(minute / 60);
  const rest = minute % 60;
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}${rest ? `:${String(rest).padStart(2, "0")}` : ""} ${hour < 12 ? "am" : "pm"}`;
};

export default function Preview() {
  const [selected, setSelected] = useState(DAYS[0]?.date ?? "");
  return (
    <WeekCalendar
      label="Timetable"
      title="2 – 8 March"
      days={DAYS}
      events={EVENTS}
      selected={selected}
      onSelectedChange={setSelected}
      onPrev={() => {}}
      onNext={() => {}}
      onToday={() => {}}
      prevLabel="Previous week"
      nextLabel="Next week"
      todayLabel="Today"
      hourLabel={clock}
      now={9 * 60 + 30}
      quiet={(event) => Boolean(event.over)}
      eventLabel={(event) => `${event.title}, ${clock(event.start)}, ${event.count}`}
      renderEvent={(event) => (
        <>
          <span className="truncate font-medium">{event.title}</span>
          <span className="truncate text-muted-foreground">{event.who}</span>
          <span className="mt-auto truncate tabular-nums">{event.count}</span>
        </>
      )}
      renderRow={(event) => (
        <WorkRow
          key={event.id}
          title={event.title}
          detail={`${clock(event.start)} · ${event.who}`}
          meta={event.count}
          onOpen={() => {}}
        />
      )}
      onOpen={() => {}}
      emptyDay={<p className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing on.</p>}
    />
  );
}
