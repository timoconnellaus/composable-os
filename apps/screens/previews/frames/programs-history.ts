// The sample data of HistoryView's frames (design/apps/gym.figcraft#106462), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { HistoryViewProps } from "../../../../packs/programs/blocks/programs-native-history/history-view.tsx";

export const fixture = {
  /** Frame 106462. */
  main: {
    groupHeadings: [
      {
        id: "1",
        month: "December",
        itemRows: [
          {
            id: "1",
            detail: "22 of 22 sets · 51 min",
            title: "Fri 4 Dec · Full body and skill",
            divider: false,
          },
          {
            id: "2",
            detail: "21 of 21 sets · 47 min",
            title: "Wed 2 Dec · Pull and push",
            divider: true,
          },
          {
            id: "3",
            detail: "20 of 22 sets · 44 min",
            title: "Mon 30 Nov · Lower strength and handstand line",
            divider: true,
          },
        ],
      },
      {
        id: "2",
        month: "November",
        itemRows: [
          {
            id: "4",
            detail: "Skipped",
            title: "Fri 27 Nov · Full body and skill",
            divider: false,
          },
          {
            id: "5",
            detail: "Class · Kai Mercer · 12 of 12 sets",
            title: "Thu 26 Nov · Handstands",
            divider: true,
          },
          {
            id: "6",
            detail: "21 of 21 sets · 49 min",
            title: "Wed 25 Nov · Pull and push",
            divider: true,
          },
        ],
      },
    ],
  },
} satisfies Record<string, Partial<HistoryViewProps>>;
