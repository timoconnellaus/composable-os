// The roster's week as the design draws it: its header, its note and seven days of shifts.
import {
  DayColumn,
  WeekCalendar,
  WeekHeader,
} from "../../../packs/rostering/blocks/rostering-week/parts.tsx";
import { ShiftsSample, WEEK } from "./shell/roster-samples.tsx";

export default function WeekCalendarPreview() {
  return (
    <WeekCalendar
      weekHeader={
        <WeekHeader
          title="Roster: week of Monday 7 December"
          previousLabel="‹ Previous"
          thisWeekLabel="This week"
          nextLabel="Next ›"
        />
      }
      note="Times are in Australia/Sydney. Choose a shift to put someone on it."
      days={WEEK.map(([day, shifts]) => (
        <DayColumn
          key={day}
          className="min-w-0 flex-1"
          day={day}
          shifts={<ShiftsSample shifts={shifts} />}
        />
      ))}
    />
  );
}
