// The sample data of SessionView's frames (design/apps/gym.figcraft#105366), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { SessionViewProps } from "../../../../packs/programs/blocks/programs-native-session/session-view.tsx";

export const fixture = {
  /** Frame 105366. */
  main: {
    trainingLine: "Week 6 · from Tess Walker",
    sessionName: "Lower strength and handstand line",
    note: "Slow lowers. Leave two reps in the tank.",
    groupHeadings: [
      {
        id: "1",
        label: "A",
        itemRows: [
          {
            id: "1",
            detail: "4 × 5 @ 67.5 kg · rest 2:30",
            status: "Last time 4 × 5 @ 65 kg",
            exerciseName: "Back squat",
            divider: false,
          },
        ],
      },
      {
        id: "2",
        label: "B",
        itemRows: [
          {
            id: "2",
            detail: "3 × 8 @ 60 kg",
            status: "Last time 3 × 8 @ 57.5 kg",
            exerciseName: "Romanian deadlift",
            divider: false,
          },
          {
            id: "3",
            detail: "3 × 30 s hold",
            status: "Last time 28 s, 30 s, 24 s",
            exerciseName: "Chest-to-wall handstand",
            divider: true,
          },
        ],
      },
      {
        id: "3",
        label: "C",
        itemRows: [
          {
            id: "4",
            detail: "3 × 8 @ 12.5 kg",
            status: "Last time 3 × 8 @ 10 kg",
            exerciseName: "Bulgarian split squat",
            divider: false,
          },
          {
            id: "5",
            detail: "3 × 30 s",
            status: "Last time 3 × 30 s",
            exerciseName: "Hollow body hold",
            divider: true,
          },
        ],
      },
      {
        id: "4",
        label: "D",
        itemRows: [
          {
            id: "6",
            detail: "3 × 5 to 8",
            status: "Last time 6, 6, 5",
            exerciseName: "Ring row with feet raised on a 60 cm box, 5 second lower",
            divider: false,
          },
          {
            id: "7",
            detail: "3 × 30 s",
            status: "Last time 3 × 30 s",
            exerciseName: "Rower sprint",
            divider: true,
          },
        ],
      },
    ],
  },
} satisfies Record<string, Partial<SessionViewProps>>;
