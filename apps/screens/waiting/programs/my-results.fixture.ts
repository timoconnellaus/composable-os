// The sample data of MyResultsView's frames (design/apps/gym.figcraft#191326), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MyResultsViewProps } from "./my-results.tsx";

export const fixture = {
  /** Frame 191326. */
  main: {
    goalsLine: "Up 12.5 kg since August",
    // Each month's best over the largest, as the design draws the bars.
    barColumnShare: 55 / 67.5,
    barColumnShare2: 60 / 67.5,
    barColumnShare3: 62.5 / 67.5,
    barColumnShare4: 65 / 67.5,
    barColumnShare5: 1,
    goalName: "Back squat, best set of 5",
    month: "Aug",
    month2: "Sep",
    month3: "Oct",
    value: "55",
    month4: "Nov",
    month5: "Dec",
    weight: 67.5,
    facts: [
      {
        id: "1",
        label: "2026-12-07",
        value: "67.5 kg",
      },
      {
        id: "2",
        label: "2026-11-09",
        value: "65 kg",
      },
      {
        id: "3",
        label: "2026-10-12",
        value: "62.5 kg",
      },
      {
        id: "4",
        label: "2026-09-14",
        value: "60 kg",
      },
      {
        id: "5",
        label: "2026-08-17",
        value: "55 kg",
      },
    ],
    change: "12.5 kg",
    since: "August",
    value2: "60",
    value3: 62.5,
    value4: "65",
  },
} satisfies Record<string, Partial<MyResultsViewProps>>;
