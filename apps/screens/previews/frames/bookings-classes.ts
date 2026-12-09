// The sample data of ClassesView's frames (design/apps/gym.figcraft#24219), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ClassesViewProps } from "../../../../packs/bookings/blocks/bookings-native-timetable/classes-view.tsx";

export const fixture = {
  /** Frame 24219. */
  main: {
    groupHeadings: [
      {
        id: "1",
        day: "Today, Tue 8 Dec",
        count: "4",
        itemRows: [
          {
            id: "1",
            lengthAndCoach: "45 min · Rosa Delgado",
            status: "Not covered",
            title: "3:30 pm · Longevity (60+)",
            divider: false,
            hasStatus: true,
            strongStatus: false,
          },
          {
            id: "2",
            lengthAndCoach: "60 min · Tess Walker",
            status: "Not covered",
            title: "4:30 pm · SPT - Lift & Build",
            divider: true,
            hasStatus: true,
            strongStatus: false,
          },
          {
            id: "3",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Booked",
            title: "5:30 pm · Handstands",
            divider: true,
            hasStatus: false,
            strongStatus: true,
          },
          {
            id: "4",
            lengthAndCoach: "60 min · Tess Walker",
            status: "5 places left",
            title: "6:30 pm · Lift & Build",
            divider: true,
            hasStatus: true,
            strongStatus: false,
          },
        ],
      },
      {
        id: "2",
        day: "Tomorrow, Wed 9 Dec",
        count: "6",
        itemRows: [
          {
            id: "5",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "6 places left",
            title: "6:00 am · Strength x Mobility",
            divider: false,
            hasStatus: true,
            strongStatus: false,
          },
          {
            id: "6",
            lengthAndCoach: "60 min · Tess Walker",
            status: "9 places left",
            title: "9:30 am · Mobility",
            divider: true,
            hasStatus: true,
            strongStatus: false,
          },
          {
            id: "7",
            lengthAndCoach: "45 min · Rosa Delgado",
            status: "Not covered",
            title: "10:30 am · Longevity (60+)",
            divider: true,
            hasStatus: true,
            strongStatus: false,
          },
          {
            id: "8",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "Not covered",
            title: "4:30 pm · SPT - Strength x Mobility",
            divider: true,
            hasStatus: true,
            strongStatus: false,
          },
          {
            id: "9",
            lengthAndCoach: "60 min · Tess Walker",
            status: "Full · you are 2nd on the waitlist",
            title: "5:30 pm · Bodyweight",
            divider: true,
            hasStatus: false,
            strongStatus: true,
          },
          {
            id: "10",
            lengthAndCoach: "60 min · Kai Mercer",
            status: "8 places left",
            title: "6:30 pm · Spine and Shoulders",
            divider: true,
            hasStatus: true,
            strongStatus: false,
          },
        ],
      },
    ],
  },
} satisfies Record<string, Partial<ClassesViewProps>>;
