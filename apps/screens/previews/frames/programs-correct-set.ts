// The sample data of CorrectSetView's frames (design/apps/gym.figcraft#106464), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CorrectSetViewProps } from "../../../../packs/programs/blocks/programs-native-history/correct-set-view.tsx";

export const fixture = {
  /** Frame 106464. */
  main: {
    day: "2026-11-30",
    reps: 3,
    load: 65,
    setTitle: "Back squat, set 4",
    unit: "reps",
    reps2: 4,
    unit2: "kg",
    weight: 65,
    unit3: "RPE",
    effort: 9,
    reason: "Not saved. Sets of a finished week cannot change.",
    n: 4,
  },
  /** Frame 214446. */
  refused: {
    day: "2026-11-30",
    reps: 3,
    load: 65,
    setTitle: "Back squat, set 4",
    unit: "reps",
    reps2: 4,
    unit2: "kg",
    weight: 65,
    unit3: "RPE",
    effort: 9,
    n: 4,
    reason: "Not saved. Sets of a finished week cannot change.",
    refused: true,
  },
} satisfies Record<string, Partial<CorrectSetViewProps>>;
