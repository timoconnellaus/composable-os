// The sample data of ExerciseProgressView's frames (design/apps/gym.figcraft#106466), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ExerciseProgressViewProps } from "../../../../packs/programs/blocks/programs-native-progress/exercise-progress-view.tsx";

export const fixture = {
  /** Frame 106466. */
  main: {
    trendLineValues: [55, 60, 60, 62.5, 65, 67.5],
    trendLineLabel: "Heaviest set of 5, from 55 kg to 67.5 kg",
    progressLine: "Heaviest set of 5",
    exerciseName: "Back squat",
    facts: [
      {
        id: "1",
        label: "2026-12-08",
        value: "5 @ 67.5 kg",
        divider: false,
      },
      {
        id: "2",
        label: "2026-11-30",
        value: "5 @ 65 kg",
        divider: true,
      },
      {
        id: "3",
        label: "2026-11-23",
        value: "5 @ 62.5 kg",
        divider: true,
      },
      {
        id: "4",
        label: "2026-11-16",
        value: "5 @ 60 kg",
        divider: true,
      },
      {
        id: "5",
        label: "2026-11-09",
        value: "5 @ 60 kg",
        divider: true,
      },
      {
        id: "6",
        label: "2026-11-02",
        value: "5 @ 55 kg",
        divider: true,
      },
    ],
  },
} satisfies Record<string, Partial<ExerciseProgressViewProps>>;
