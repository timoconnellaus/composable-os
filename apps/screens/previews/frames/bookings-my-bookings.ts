// The sample data of MyBookingsView's frames (design/apps/gym.figcraft#27770), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MyBookingsViewProps } from "../../../../packs/bookings/blocks/bookings-timetable/my-bookings-view.tsx";

export const fixture = {
  /** Frame 27770. */
  main: {
    summary: "Nina Kowalski · The Athlete",
    day: "Today",
    workRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    count: 1,
    day2: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach2: "60 min · Tess Walker",
    status2: "You were 2nd on the waitlist",
    title2: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach3: "60 min · Kai Mercer",
    status3: "Booked",
    title3: "Thu 10 Dec, 6:00 am · Bodyweight",
    count2: 2,
    queueGroups: [
      {
        id: "1",
        day: "Today",
        count: 1,
        workRows: [
          {
            id: "1",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        day: "Coming up",
        count: 2,
        workRows: [
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "2nd on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "Thu 10 Dec, 6:00 am · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    summary2: "Wed 9 Dec, 5:30 pm. You are 2nd on the waitlist. Leaving gives up that place.",
    className: "Bodyweight",
    when: "today 5:30 pm",
  },
  /** Frame 28332. */
  mainPhone: {
    summary: "Nina Kowalski · The Athlete",
    day: "Today",
    workRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    count: 1,
    day2: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach2: "60 min · Tess Walker",
    status2: "You were 2nd on the waitlist",
    title2: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach3: "60 min · Kai Mercer",
    status3: "Booked",
    title3: "Thu 10 Dec, 6:00 am · Bodyweight",
    count2: 2,
    queueGroups: [
      {
        id: "1",
        day: "Today",
        count: 1,
        workRows: [
          {
            id: "1",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        day: "Coming up",
        count: 2,
        workRows: [
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "2nd on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "Thu 10 Dec, 6:00 am · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    summary2: "Wed 9 Dec, 5:30 pm. You are 2nd on the waitlist. Leaving gives up that place.",
    className: "Bodyweight",
    when: "today 5:30 pm",
  },
  /** Frame 27450. */
  leave: {
    summary: "Nina Kowalski · The Athlete",
    day: "Today",
    workRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    count: 1,
    day2: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach2: "60 min · Tess Walker",
    status2: "You were 2nd on the waitlist",
    title2: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach3: "60 min · Kai Mercer",
    status3: "Booked",
    title3: "Thu 10 Dec, 6:00 am · Bodyweight",
    count2: 2,
    queueGroups: [
      {
        id: "1",
        day: "Today",
        count: 1,
        workRows: [
          {
            id: "1",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        day: "Coming up",
        count: 2,
        workRows: [
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "2nd on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "Thu 10 Dec, 6:00 am · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    summary2: "Wed 9 Dec, 5:30 pm. You are 2nd on the waitlist. Leaving gives up that place.",
    className: "Bodyweight",
    when: "today 5:30 pm",
    leave: true,
  },
  /** Frame 27290. */
  late: {
    summary: "Nina Kowalski · The Athlete",
    day: "Today",
    workRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    count: 1,
    day2: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach2: "60 min · Tess Walker",
    status2: "You were 2nd on the waitlist",
    title2: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach3: "60 min · Kai Mercer",
    status3: "Booked",
    title3: "Thu 10 Dec, 6:00 am · Bodyweight",
    count2: 2,
    queueGroups: [
      {
        id: "1",
        day: "Today",
        count: 1,
        workRows: [
          {
            id: "1",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        day: "Coming up",
        count: 2,
        workRows: [
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "2nd on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "Thu 10 Dec, 6:00 am · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    summary2:
      "Less than 4 hours to go, so this is a late cancel. With The Athlete it costs nothing.",
    className: "Handstands",
    when: "today 5:30 pm",
    late: true,
  },
  /** Frame 28461. */
  latePhone: {
    summary: "Nina Kowalski · The Athlete",
    day: "Today",
    workRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    count: 1,
    day2: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach2: "60 min · Tess Walker",
    status2: "You were 2nd on the waitlist",
    title2: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach3: "60 min · Kai Mercer",
    status3: "Booked",
    title3: "Thu 10 Dec, 6:00 am · Bodyweight",
    count2: 2,
    queueGroups: [
      {
        id: "1",
        day: "Today",
        count: 1,
        workRows: [
          {
            id: "1",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        day: "Coming up",
        count: 2,
        workRows: [
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "2nd on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "Thu 10 Dec, 6:00 am · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    summary2:
      "Less than 4 hours to go, so this is a late cancel. With The Athlete it costs nothing.",
    className: "Handstands",
    when: "today 5:30 pm",
    late: true,
  },
  /** Frame 27906. */
  cancelledByGym: {
    summary: "Nina Kowalski · The Athlete",
    queueGroups: [
      {
        id: "1",
        day: "Today",
        count: 1,
        workRows: [
          {
            id: "1",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        day: "Coming up",
        count: 2,
        workRows: [
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "2nd on the waitlist",
            title: "Wed 9 Dec, 5:30 pm · Bodyweight",
            divider: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "Thu 10 Dec, 6:00 am · Bodyweight",
            divider: true,
          },
        ],
      },
    ],
    summary2: "Wed 9 Dec, 5:30 pm. You are 2nd on the waitlist. Leaving gives up that place.",
    className: "Bodyweight",
    when: "today 5:30 pm",
    day: "Today",
    workRows: [
      {
        id: "1",
        lengthAndCoach: "60 min · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    count: 1,
    day2: "Coming up",
    reason: "Tess is unwell and no coach can cover",
    lengthAndCoach2: "60 min · Tess Walker",
    status2: "You were 2nd on the waitlist",
    title2: "Wed 9 Dec, 5:30 pm · Bodyweight",
    lengthAndCoach3: "60 min · Kai Mercer",
    status3: "Booked",
    title3: "Thu 10 Dec, 6:00 am · Bodyweight",
    count2: 2,
    cancelledByGym: true,
  },
} satisfies Record<string, Partial<MyBookingsViewProps>>;
