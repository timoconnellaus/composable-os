import { CalendarScreen } from "../../../blocks/native-calendar/calendar-screen.tsx";
import { calendarHooks } from "./data/calendar.ts";

const calendar = calendarHooks();

export default function Preview() {
  return (
    <CalendarScreen
      calendar={calendar}
      book={{ label: "Book a class", onPress: () => {} }}
      addToPhone={async () => true}
    />
  );
}
