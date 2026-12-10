// The sample data of PastSessionView's frames (design/apps/gym.figcraft#106463), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { PastSessionViewProps } from "../../../../packs/programs/blocks/programs-native-history/past-session-view.tsx";

export const fixture = {
  /** Frame 106463. */
  main: {
    historyLine: "Mon 30 Nov · 20 of 22 sets · 44 min",
    sessionName: "Lower strength and handstand line",
    groupHeadings: [
      {
        id: "1",
        exerciseName: "Back squat",
        checkRows: [
          {
            id: "1",
            title: "5 reps @ 65 kg",
            state: "checked",
            divider: false,
            quantity: "1",
          },
          {
            id: "2",
            title: "5 reps @ 65 kg",
            state: "checked",
            divider: true,
            quantity: "2",
          },
          {
            id: "3",
            title: "5 reps @ 65 kg",
            state: "checked",
            divider: true,
            quantity: "3",
          },
          {
            id: "4",
            mark: "Planned 5 reps",
            title: "3 reps @ 65 kg",
            state: "problem",
            divider: true,
            quantity: "4",
          },
        ],
      },
      {
        id: "2",
        exerciseName: "Romanian deadlift",
        checkRows: [
          {
            id: "5",
            title: "8 reps @ 57.5 kg",
            state: "checked",
            divider: false,
            quantity: "1",
          },
          {
            id: "6",
            title: "8 reps @ 57.5 kg",
            state: "checked",
            divider: true,
            quantity: "2",
          },
        ],
      },
    ],
  },
} satisfies Record<string, Partial<PastSessionViewProps>>;
