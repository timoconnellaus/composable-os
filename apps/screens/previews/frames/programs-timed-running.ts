// The sample data of TimedRunningView's frames (design/apps/gym.figcraft#105372), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TimedRunningViewProps } from "../../../../packs/programs/blocks/programs-native-session/timed-running-view.tsx";

export const fixture = {
  /** Frame 105372. */
  main: {
    sessionLine: "B2 · 3 × 30 s hold",
    exerciseName: "Chest-to-wall handstand",
    text: "0:18",
    n: 2,
    total: 3,
    seconds: 30,
  },
} satisfies Record<string, Partial<TimedRunningViewProps>>;
