// The sample data of SetView's frames (design/apps/gym.figcraft#105369), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { SetViewProps } from "../../../../packs/programs/blocks/programs-native-session/set-view.tsx";

export const fixture = {
  /** Frame 105369. */
  main: {
    exerciseName: "Back squat",
    reps: 5,
    load: "67.5",
    setTitle: "Set 3",
    unit: "reps",
    reps2: 4,
    unit2: "kg",
    weight: 67.5,
    unit3: "RPE",
    effort: 8,
    n: 3,
  },
} satisfies Record<string, Partial<SetViewProps>>;
