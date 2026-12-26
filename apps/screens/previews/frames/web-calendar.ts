// The sample data of the website's calendar (blocks/web-calendar, stage 142): the made-up family's
// month (../data/calendar.ts) as My account draws it.
import type { CalendarAnswer } from "@composable-os/client";
import type { CalendarViewProps } from "../../../../blocks/web-calendar/calendar-view.tsx";
import { NOW, TODAY } from "../../src/fake.ts";
import { emptyCalendar, familyCalendar } from "../data/calendar.ts";

const press = () => {};
const drawn = (answer: CalendarAnswer): CalendarViewProps => ({
  month: "2026-03-01",
  today: TODAY,
  day: null,
  now: Date.parse(`${NOW}Z`),
  read: { data: { ...answer, keptAt: null }, error: null },
  family: answer.children,
  onStep: press,
  onDay: press,
  sectionHref: (section) => (section === "bookings.mine" ? "#bookings" : undefined),
  book: { label: "Book a class", href: "#book" },
});
const march = drawn(familyCalendar({ from: "2026-03-01", until: "2026-05-01" }));
const february = drawn(familyCalendar({ from: "2026-02-01", until: "2026-02-28" }));

export const fixture = {
  main: march,
  aDayPressed: { ...march, day: "2026-03-07" },
  february: { ...february, month: "2026-02-01" },
  nothingBooked: drawn(emptyCalendar()),
  notRead: { ...march, family: [], read: { error: new Error("offline"), refetch: press } },
};
