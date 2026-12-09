// The sample data of TodayClassesView's frames (design/apps/gym.figcraft#117220), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TodayClassesViewProps } from "../../../../packs/bookings/blocks/bookings-today/today-classes.tsx";

export const fixture = {
  /** Frame 117220. */
  main: {
    queueGroups: [
      {
        id: "1",
        count: 4,
        label: "Still to run",
        workRows: [
          {
            id: "1",
            fact1: "7 of 12 booked",
            line: "Rosa Delgado · check-in opens 2:30 pm",
            title: "3:30 pm · Longevity (60+)",
            divider: false,
          },
          {
            id: "2",
            fact1: "3 of 4 booked",
            line: "Tess Walker · check-in opens 3:30 pm",
            title: "4:30 pm · SPT - Lift & Build",
            divider: true,
          },
          {
            id: "3",
            fact1: "8 of 10 booked",
            line: "Kai Mercer · check-in opens 4:30 pm",
            title: "5:30 pm · Handstands",
            divider: true,
          },
          {
            id: "4",
            fact1: "9 of 14 booked",
            line: "Tess Walker · check-in opens 5:30 pm",
            title: "6:30 pm · Lift & Build",
            divider: true,
          },
        ],
      },
      {
        id: "2",
        count: 3,
        label: "Done",
        workRows: [
          {
            id: "5",
            fact1: "13 of 14 came",
            line: "Kai Mercer · 1 no-show",
            title: "6:00 am · Bodyweight",
            divider: false,
          },
          {
            id: "6",
            fact1: "6 of 10 came",
            line: "Tess Walker",
            title: "9:30 am · Prehab",
            divider: true,
          },
          {
            id: "7",
            fact1: "12 of 12 came",
            line: "Rosa Delgado",
            title: "10:30 am · Longevity (60+)",
            divider: true,
          },
        ],
      },
    ],
  },
  /** Frame 117222: a coach's classes, today's and tomorrow's. */
  coach: {
    queueGroups: [
      {
        id: "1",
        count: 2,
        label: "Your classes still to run",
        workRows: [
          {
            id: "1",
            fact1: "3 of 4 booked",
            line: "Check-in opens 3:30 pm",
            title: "4:30 pm · SPT - Lift & Build",
            divider: false,
          },
          {
            id: "2",
            fact1: "9 of 14 booked",
            line: "Check-in opens 5:30 pm",
            title: "6:30 pm · Lift & Build",
            divider: true,
          },
        ],
      },
      {
        id: "2",
        count: 2,
        label: "Your classes tomorrow",
        workRows: [
          {
            id: "3",
            fact1: "5 of 14 booked",
            line: "Wed 9 Dec",
            title: "9:30 am · Mobility",
            divider: false,
          },
          {
            id: "4",
            fact1: "14 of 14 booked",
            line: "Wed 9 Dec · 2 on the waitlist",
            title: "5:30 pm · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    coach: true,
  },
  /** Frame 117224. */
  owner: {
    queueGroups: [
      {
        id: "1",
        count: 3,
        label: "Full or nearly empty this week",
        workRows: [
          {
            id: "1",
            fact1: "14 of 14 booked",
            line: "Tess Walker · 2 on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "2",
            fact1: "2 of 4 booked",
            line: "Tess Walker",
            title: "Thu 10 Dec, 4:30 pm · SPT - Lift & Build",
            divider: true,
          },
          {
            id: "3",
            fact1: "3 of 14 booked",
            line: "Kai Mercer",
            title: "Thu 10 Dec, 6:30 pm · Mobility",
            divider: true,
          },
        ],
      },
      {
        id: "2",
        count: 4,
        label: "Still to run today",
        workRows: [
          {
            id: "4",
            fact1: "7 of 12 booked",
            line: "Rosa Delgado",
            title: "3:30 pm · Longevity (60+)",
            divider: false,
          },
          {
            id: "5",
            fact1: "3 of 4 booked",
            line: "Tess Walker",
            title: "4:30 pm · SPT - Lift & Build",
            divider: true,
          },
          {
            id: "6",
            fact1: "8 of 10 booked",
            line: "Kai Mercer",
            title: "5:30 pm · Handstands",
            divider: true,
          },
          {
            id: "7",
            fact1: "9 of 14 booked",
            line: "Tess Walker",
            title: "6:30 pm · Lift & Build",
            divider: true,
          },
        ],
      },
    ],
    owner: true,
  },
} satisfies Record<string, Partial<TodayClassesViewProps>>;
