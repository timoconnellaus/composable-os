import { WebsitePage } from "../../../packs/bookings/blocks/bookings-parts/website-page.tsx";
import { WeekTimetable } from "../../../packs/bookings/blocks/bookings-parts/week-timetable.tsx";

export const width = 1280;

export default function Preview() {
  return (
    <div className="flex flex-col gap-6">
      <WebsitePage
        content={
          <>
            <h1 className="text-2xl font-semibold">Timetable</h1>
            <p className="text-sm text-muted-foreground">Monday 2 March</p>
          </>
        }
      />
      <WeekTimetable time="2026-12-08T06:00:00+11:00" />
    </div>
  );
}
