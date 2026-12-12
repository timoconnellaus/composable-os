// The sample data of BookingView's frames (design/apps/gym.figcraft#25553), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { BookingViewProps } from "../../../../packs/bookings/blocks/bookings-native-timetable/booking-view.tsx";

export const fixture = {
  /** Frame 25553. */
  main: {
    className: "Bodyweight",
    bookingsLine: "Thu 10 Dec, 6:00 to 7:00 am",
    value: "Kai Mercer",
    value2: "The floor",
    value3: "Today, 2:06 pm",
    value4: "Until Thu 2:00 am",
    when: "Thu 10 Dec, 6:00 to 7:00 am",
  },
} satisfies Record<string, Partial<BookingViewProps>>;
