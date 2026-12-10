import { DayHead } from "../../../blocks/ui-schedule/schedule.tsx";
import { WebsiteBookingsDesktop } from "../../../packs/bookings/blocks/bookings-parts/website-bookings-desktop.tsx";
import { WebsiteTimetableDesktop } from "../../../packs/bookings/blocks/bookings-parts/website-timetable-desktop.tsx";
import { WeekTimetable } from "../../../packs/bookings/blocks/bookings-parts/week-timetable.tsx";

export const width = 1024;

const DAYS = [
  ["Mon 7 Dec", "6 classes"],
  ["Tue 8 Dec", "7 classes"],
  ["Wed 9 Dec", "6 classes"],
  ["Thu 10 Dec", "6 classes"],
  ["Fri 11 Dec", "6 classes"],
  ["Sat 12 Dec", "3 classes"],
] as const;

export default function Preview() {
  return (
    <div className="flex flex-col gap-10">
      <WebsiteTimetableDesktop
        summary="This week's classes"
        day="Today"
        title="6:30 pm · Lift & Build"
        label="Book"
        count={4}
      />
      <WebsiteBookingsDesktop
        summary="What you have booked"
        day="Today"
        title="5:30 pm · Handstands"
        label="Cancel booking"
        count={2}
      />
      <WeekTimetable
        time="2026-12-08T06:00:00+11:00"
        days={DAYS.map(([day, load], i) => (
          <DayHead key={day} className="min-w-0 flex-1" today={i === 1} day={day} load={load} />
        ))}
      />
    </div>
  );
}
