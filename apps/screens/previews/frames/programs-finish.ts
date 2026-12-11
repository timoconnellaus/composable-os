// The sample data of FinishView's frames (design/apps/gym.figcraft#105373), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { FinishViewProps } from "../../../../packs/programs/blocks/programs-native-session/finish-view.tsx";

export const fixture = {
  /** Frame 105373. */
  main: {
    rows: [
      {
        id: "1",
        exerciseName: "Hollow body hold",
        detail: "Set 3",
        divider: false,
      },
      {
        id: "2",
        exerciseName: "Rower sprint",
        detail: "Sets 2 and 3",
        divider: true,
      },
    ],
    line: "19 of 22 sets done · 43 min",
  },
} satisfies Record<string, Partial<FinishViewProps>>;
