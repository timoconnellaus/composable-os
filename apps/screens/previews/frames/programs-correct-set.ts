// The sample data of CorrectSetView's mock-ups: each one's rows and data, in the operation's output
// shape.
import type { CorrectSetViewProps } from "../../../../packs/programs/blocks/programs-native-history/correct-set-view.tsx";

export const fixture = {
  /** Frame 106464. */
  main: {
    day: "2026-11-30",
    reps: 3,
    load: 65,
    setTitle: "Back squat, set 4",
    nativeStepperLabel: "Reps",
    unit: "reps",
    reps2: 4,
    nativeStepperLabel2: "Weight",
    unit2: "kg",
    weight: 65,
    nativeStepperLabel3: "Effort",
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
    nativeStepperLabel: "Reps",
    unit: "reps",
    reps2: 4,
    nativeStepperLabel2: "Weight",
    unit2: "kg",
    weight: 65,
    nativeStepperLabel3: "Effort",
    unit3: "RPE",
    effort: 9,
    n: 4,
    reason: "Not saved. Sets of a finished week cannot change.",
    refused: true,
  },
} satisfies Record<string, Partial<CorrectSetViewProps>>;
