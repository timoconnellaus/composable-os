// The sample data of TimedView's frames (design/apps/gym.figcraft#105370), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TimedViewProps } from "../../../../packs/programs/blocks/programs-native-session/timed-view.tsx";

export const fixture = {
  /** Frame 105370. */
  main: {
    sessionLine: "B2 · 3 × 30 s hold",
    exerciseName: "Chest-to-wall handstand",
    n: 2,
    total: 3,
    text: "0:30",
    countRows: [
      {
        id: "1",
        count: "32 s",
        detail: "Last time 28 s",
        title: "Set 1",
        state: "counted",
        divider: false,
      },
      {
        id: "2",
        detail: "Last time 30 s",
        title: "Set 2",
        state: "waiting",
        divider: true,
      },
      {
        id: "3",
        detail: "Last time 24 s",
        title: "Set 3",
        state: "waiting",
        divider: true,
      },
    ],
    text2: "3",
  },
  /** Frame 105371. */
  getReady: {
    sessionLine: "B2 · 3 × 30 s hold",
    exerciseName: "Chest-to-wall handstand",
    text: "0:30",
    countRows: [
      {
        id: "1",
        count: "32 s",
        detail: "Last time 28 s",
        title: "Set 1",
        state: "counted",
        divider: false,
      },
      {
        id: "2",
        detail: "Last time 30 s",
        title: "Set 2",
        state: "waiting",
        divider: true,
      },
      {
        id: "3",
        detail: "Last time 24 s",
        title: "Set 3",
        state: "waiting",
        divider: true,
      },
    ],
    n: 2,
    total: 3,
    getReady: true,
    text2: "3",
  },
} satisfies Record<string, Partial<TimedViewProps>>;
