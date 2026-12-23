// The sample data of ProgressCompareView's mock-ups: each one's rows and data, in the operation's
// output shape.
import type { ProgressCompareViewProps } from "./progress-compare.tsx";

export const fixture = {
  main: {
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
    photosLine: "5 weeks apart · test 24 cm, then 12 cm",
    line: "5 weeks apart · test 24 cm, then 12 cm",
  },
  body: {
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
    photosLine: "5 weeks apart",
    line: "5 weeks apart",
  },
} satisfies Record<string, Partial<ProgressCompareViewProps>>;
