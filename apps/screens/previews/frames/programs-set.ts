// The sample data of SetView's frames (design/apps/gym.figcraft#105369), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { SetViewProps } from "../../../../packs/programs/blocks/programs-native-session/set-view.tsx";

export const fixture = {
  /** Frame 105369. */
  main: {
    exerciseName: "Back squat",
    plannedLine: "Planned 5 reps @ 67.5 kg",
    setTitle: "Set 3",
    reps: 4,
    weight: 67.5,
    effort: "8",
    n: 3,
  },
} satisfies Record<string, Partial<SetViewProps>>;
