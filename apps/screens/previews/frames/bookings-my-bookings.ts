// The sample data of MyBookingsView's mock-ups: a member's bookings at a made-up gym, and what is
// asked over them.
import type {
  MyBookingsViewProps,
  MyBookingsViewRow,
} from "../../../../packs/bookings/blocks/bookings-timetable/my-bookings-view.tsx";

const handstands: MyBookingsViewRow = {
  id: "1",
  title: "5:30 pm · Handstands",
  lengthAndCoach: "60 min · Kai Mercer",
  status: "Booked",
  strong: true,
  action: { label: "Cancel booking" },
};
const waiting: MyBookingsViewRow = {
  id: "2",
  title: "Wed 9 Dec, 5:30 pm · Bodyweight",
  lengthAndCoach: "60 min · Tess Walker",
  status: "2nd on the waitlist",
  strong: true,
  action: { label: "Leave the waitlist" },
};
const thursday: MyBookingsViewRow = {
  ...handstands,
  id: "3",
  title: "Thu 10 Dec, 6:00 am · Bodyweight",
};

const main = {
  summary: "Nina Kowalski · The Athlete",
  groups: [
    { id: "today", day: "Today", rows: [handstands] },
    { id: "later", day: "Coming up", rows: [waiting, thursday] },
  ],
} satisfies MyBookingsViewProps;

const late = {
  ...main,
  question: {
    title: "Cancel Handstands, today 5:30 pm?",
    line: "It is late to cancel: the class is not given back to your membership.",
    keep: "Keep booking",
    yes: "Cancel booking late",
  },
} satisfies MyBookingsViewProps;

export const fixture = {
  /** Frame 27770. */
  main,
  /** Frame 28332. */
  mainPhone: main,
  /** Frame 27450. */
  leave: {
    ...main,
    question: {
      title: "Leave the Bodyweight waitlist?",
      line: "Wed 9 Dec, 5:30 pm. You are 2nd on the waitlist. Leaving gives up that place.",
      keep: "Stay on the waitlist",
      yes: "Leave the waitlist",
    },
  },
  /** Frame 27290. */
  late,
  /** Frame 28461. */
  latePhone: late,
  /** Frame 27906, and stage 154: one joined online, its link open. */
  cancelledByGym: {
    summary: main.summary,
    groups: [
      {
        id: "today",
        day: "Today",
        rows: [{ ...handstands, status: "Joining online", link: "https://video.example.com/hand" }],
      },
      {
        id: "later",
        day: "Coming up",
        rows: [
          {
            ...waiting,
            status: "Cancelled",
            strong: false,
            attention: "Cancelled. Tess is unwell and no coach can cover.",
            action: undefined,
          },
          thursday,
        ],
      },
    ],
  },
  /** Frame 27610. */
  inTime: {
    ...main,
    question: {
      title: "Cancel Bodyweight, Thu 10 Dec, 6:00 am?",
      line: "Free to cancel until Thu 2:00 am.",
      keep: "Keep booking",
      yes: "Cancel booking",
    },
  },
} satisfies Record<string, MyBookingsViewProps>;
