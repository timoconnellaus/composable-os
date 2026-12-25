import {
  CALENDAR_HOOKS_CALL,
  type CalendarOperations,
  createCalendarHooks,
} from "@composable-os/client";
import { CalendarScreen } from "../../../blocks/native-calendar/calendar-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { familyCalendar } from "./data/calendar.ts";

const calendar = createCalendarHooks(
  react,
  fakeClient<CalendarOperations>(CALENDAR_HOOKS_CALL, { "me.calendar": familyCalendar }),
);

export default function Preview() {
  return (
    <CalendarScreen
      calendar={calendar}
      book={{ label: "Book a class", onPress: () => {} }}
      addToPhone={async () => true}
    />
  );
}
