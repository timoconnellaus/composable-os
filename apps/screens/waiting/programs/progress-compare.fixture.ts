// The sample data of ProgressCompareView's frames (design/apps/gym.figcraft#192172), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgressCompareViewProps } from "./progress-compare.tsx";

export const fixture = {
  /** Frame 192172. */
  main: {
    photosLine: "5 weeks apart · test 24 cm, then 12 cm",
    exerciseName: "Front split",
    value: "2026-11-02",
    value2: "2026-12-07",
    photoTiles: [
      {
        id: "1",
        text: "2026-11-02",
        week: "Week 1",
      },
      {
        id: "2",
        text: "2026-12-07",
        week: "Week 6",
      },
    ],
  },
  /** Frame 192304. */
  body: {
    photosLine: "5 weeks apart",
    exerciseName: "Standing, front",
    value: "2026-11-02",
    value2: "2026-12-07",
    photoTiles: [
      {
        id: "1",
        text: "2026-11-02",
        week: "Week 1",
      },
      {
        id: "2",
        text: "2026-12-07",
        week: "Week 6",
      },
    ],
    body: true,
  },
} satisfies Record<string, Partial<ProgressCompareViewProps>>;
