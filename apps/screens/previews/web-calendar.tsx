import { YourCalendar } from "../../../blocks/web-calendar/calendar.tsx";
import { calendarHooks } from "./data/calendar.ts";

const calendar = calendarHooks();

export default function Preview() {
  return (
    <YourCalendar
      calendar={calendar}
      sectionHref={() => "#account"}
      book={{ label: "Book a class", href: "/timetable" }}
    />
  );
}
