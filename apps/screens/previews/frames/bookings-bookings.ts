// The sample data of BookingsView's frames (design/apps/gym.figcraft#25263), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { BookingsViewProps } from "../../../../packs/bookings/blocks/bookings-native-timetable/bookings-view.tsx";

export const fixture = {
  /** Frame 25263. */
  main: {
    when: "Today",
    line: "5:30 pm · Kai Mercer · Booked",
    className: "Handstands",
    count: "2",
    day: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach: "60 min · Tess Walker",
    status: "You were 2nd on the waitlist",
    title: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach2: "60 min · Kai Mercer",
    status2: "Booked",
    title2: "Thu 10 Dec, 6:00 am · Bodyweight",
    itemRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Tess Walker",
        status: "2nd on the waitlist",
        title: "Wed 9 Dec, 5:30 pm · Bodyweight",
        divider: false,
      },
      {
        id: "2",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "Thu 10 Dec, 6:00 am · Bodyweight",
        divider: true,
      },
    ],
  },
  /** Frame 25337. */
  placeFree: {
    when: "Today",
    line: "5:30 pm · Kai Mercer · Booked",
    className: "Handstands",
    count: "2",
    day: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach: "60 min · Tess Walker",
    status: "You were 2nd on the waitlist",
    title: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach2: "60 min · Kai Mercer",
    status2: "Booked",
    title2: "Thu 10 Dec, 6:00 am · Bodyweight",
    itemRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Tess Walker",
        status: "Booked · a place came free",
        title: "Wed 9 Dec, 5:30 pm · Bodyweight",
        divider: false,
      },
      {
        id: "2",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "Thu 10 Dec, 6:00 am · Bodyweight",
        divider: true,
      },
    ],
    placeFree: true,
  },
  /** Frame 25411. */
  cancelledByGym: {
    when: "Today",
    line: "5:30 pm · Kai Mercer · Booked",
    className: "Handstands",
    count: "2",
    day: "Coming up",
    itemRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Tess Walker",
        status: "2nd on the waitlist",
        title: "Wed 9 Dec, 5:30 pm · Bodyweight",
        divider: false,
      },
      {
        id: "2",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "Thu 10 Dec, 6:00 am · Bodyweight",
        divider: true,
      },
    ],
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach: "60 min · Tess Walker",
    status: "You were 2nd on the waitlist",
    title: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach2: "60 min · Kai Mercer",
    status2: "Booked",
    title2: "Thu 10 Dec, 6:00 am · Bodyweight",
    cancelledByGym: true,
  },
  /** Frame 25621. */
  empty: {
    when: "Today",
    line: "5:30 pm · Kai Mercer · Booked",
    className: "Handstands",
    count: "2",
    day: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach: "60 min · Tess Walker",
    status: "You were 2nd on the waitlist",
    title: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach2: "60 min · Kai Mercer",
    status2: "Booked",
    title2: "Thu 10 Dec, 6:00 am · Bodyweight",
    itemRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Tess Walker",
        status: "2nd on the waitlist",
        title: "Wed 9 Dec, 5:30 pm · Bodyweight",
        divider: false,
      },
      {
        id: "2",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "Thu 10 Dec, 6:00 am · Bodyweight",
        divider: true,
      },
    ],
    empty: true,
    // The empty state's action is a slot the screen fills (the library's EmptyState link).
    nothingBookedAction: { label: "See classes", onPress: () => {} },
  },
} satisfies Record<string, Partial<BookingsViewProps>>;
