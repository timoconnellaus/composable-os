import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { WeekCalendar, type WeekCalendarEvent } from "@composable-os/ui/components/week-calendar";
import { WorkRow } from "@composable-os/ui/components/work-row";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { definePart } from "../../src/define.ts";

// The workbench's clock is Monday 2 March 2026, 09:30: this week, today the Monday.
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAYS = WEEKDAYS.map((weekday, i) => ({
  date: `2026-03-0${i + 2}`,
  weekday,
  day: String(i + 2),
  label: `${FULL[i]} ${i + 2} March`,
  today: i === 0,
}));

interface Class extends WeekCalendarEvent {
  name: string;
  coach: string;
  booked: number;
  places: number;
  cancelled?: boolean;
}

const at = (h: number, m = 0) => h * 60 + m;
const clock = (minute: number) => {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

const cls = (
  id: string,
  day: number,
  start: number,
  length: number,
  name: string,
  coach: string,
  booked: number,
  places = 16,
  cancelled = false,
): Class => ({
  id,
  date: DAYS[day]?.date ?? "",
  start,
  end: start + length,
  name,
  coach,
  booked,
  places,
  cancelled,
});

const WEEK: Class[] = [
  cls("a", 0, at(6), 45, "Strength", "Sam", 14),
  cls("b", 0, at(9, 30), 45, "HIIT", "Sam", 12),
  cls("c", 0, at(17, 30), 60, "Olympic lifting", "Priya", 16),
  cls("d", 1, at(6), 45, "Mobility", "Priya", 6, 12),
  cls("e", 1, at(12, 15), 30, "Lunch express", "Jordan", 9, 10),
  cls("f", 2, at(6), 45, "Strength", "Sam", 15),
  cls("g", 2, at(18), 60, "Open gym", "Jordan", 4, 30),
  cls("h", 3, at(6), 45, "HIIT", "Sam", 16),
  cls("i", 4, at(17, 30), 45, "Strength", "Priya", 3, 16, true),
  cls("j", 5, at(8), 90, "Saturday team WOD", "Sam", 22, 24),
];

const OVERLAPPING: Class[] = [
  cls("a", 0, at(9), 60, "Strength", "Sam", 14),
  cls("b", 0, at(9, 15), 45, "Mobility", "Priya", 6, 12),
  cls("c", 0, at(9, 30), 30, "Personal training", "Jordan", 1, 1),
  cls("d", 0, at(10), 60, "HIIT", "Sam", 10),
];

const LONG: Class[] = [
  cls(
    "a",
    0,
    at(9, 30),
    45,
    "Olympic lifting fundamentals for returning members",
    "Bartholomew Montgomery-Smythe",
    16,
  ),
  cls("b", 0, at(10, 15), 15, "Short", "Sam", 2, 4),
];

function Calendar({ events, empty }: { events: Class[]; empty?: boolean }) {
  const [selected, setSelected] = useState(DAYS[0]?.date ?? "");
  return (
    <div className="p-4">
      <WeekCalendar<Class>
        label="Timetable"
        title="2 – 8 March"
        days={DAYS}
        events={events}
        selected={selected}
        onSelectedChange={setSelected}
        onPrev={() => {}}
        onNext={() => {}}
        onToday={() => {}}
        prevLabel="Previous week"
        nextLabel="Next week"
        todayLabel="Today"
        hourLabel={(minute) => clock(minute)}
        now={at(9, 30)}
        renderEvent={(e) => (
          <span className="grid gap-0.5 text-xs">
            <span className="truncate font-medium">{e.name}</span>
            <span className="truncate text-muted-foreground">
              {clock(e.start)} · {e.coach}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {e.cancelled ? "Cancelled" : `${e.booked} / ${e.places}`}
            </span>
          </span>
        )}
        eventLabel={(e) => `${e.name}, ${clock(e.start)}, ${e.booked} of ${e.places} booked`}
        renderRow={(e) => (
          <WorkRow
            leading={<span className="w-16 text-sm tabular-nums">{clock(e.start)}</span>}
            title={e.name}
            detail={e.cancelled ? "Cancelled" : e.coach}
            meta={`${e.booked} / ${e.places}`}
            quiet={e.cancelled}
            onOpen={() => {}}
          />
        )}
        onOpen={() => {}}
        quiet={(e) => Boolean(e.cancelled) || (e.date === DAYS[0]?.date && e.end <= at(9, 30))}
        emptyDay="Nothing on this day."
        empty={
          empty ? (
            <EmptyState
              icon={CalendarIcon}
              title="No classes this week."
              description="Classes come from the weekly timetable."
              action={<Button size="sm">Set up the timetable</Button>}
            />
          ) : undefined
        }
        actions={
          <Button size="sm" variant="outline">
            Add a class
          </Button>
        }
      />
    </div>
  );
}

export default definePart({
  name: "WeekCalendar",
  source: "packages/ui/src/components/week-calendar.tsx",
  category: "Day's work",
  scenarios: {
    "A week of classes": {
      render: () => <Calendar events={WEEK} />,
      note: "Seven columns on a laptop; a day strip and rows on a phone. Friday's class is cancelled.",
    },
    "Classes at the same time": () => <Calendar events={OVERLAPPING} />,
    "Long names, short class": () => <Calendar events={LONG} />,
    "A day with nothing on": {
      render: () => <Calendar events={WEEK.filter((e) => e.date !== DAYS[0]?.date)} />,
      note: "On a phone, today has nothing on.",
    },
    "Nothing this week": () => <Calendar events={[]} empty />,
  },
});
