// The sample data of CorrectSetView's frames (design/apps/gym.figcraft#106464), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CorrectSetViewProps } from "../../../../packs/programs/blocks/programs-native-history/correct-set-view.tsx";

export const fixture = {
  /** Frame 106464. */
  main: {
    day: "2026-11-30",
    loggedLine: "Logged 3 reps @ 65 kg",
    setTitle: "Back squat, set 4",
    reason: "Not saved. Sets of a finished week cannot change.",
    steppers: [
      {
        id: "1",
        value: "4",
      },
      {
        id: "2",
        value: "65",
      },
      {
        id: "3",
        value: "9",
      },
    ],
    n: 4,
  },
  /** Frame 214446. */
  refused: {
    day: "2026-11-30",
    loggedLine: "Logged 3 reps @ 65 kg",
    setTitle: "Back squat, set 4",
    steppers: [
      {
        id: "1",
        value: "4",
      },
      {
        id: "2",
        value: "65",
      },
      {
        id: "3",
        value: "9",
      },
    ],
    n: 4,
    reason: "Not saved. Sets of a finished week cannot change.",
    refused: true,
  },
} satisfies Record<string, Partial<CorrectSetViewProps>>;
