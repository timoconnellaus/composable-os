// The sample data of DoneView's frames (design/apps/gym.figcraft#105374), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { DoneViewProps } from "../../../../packs/programs/blocks/programs-native-session/done-view.tsx";

export const fixture = {
  /** Frame 105374. */
  main: {
    trainingLine: "Done today · 43 min",
    sessionName: "Lower strength and handstand line",
    value: "19 of 22",
    label: "Heaviest 5, back squat",
    value2: "67.5 kg",
    label2: "Longest hold, chest to wall",
    value3: "32 s",
    itemRows: [
      {
        id: "1",
        detail: "Class · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
        divider: false,
        strongStatus: true,
      },
      {
        id: "2",
        detail: "7 exercises",
        title: "Wed 9 Dec · Pull and push",
        divider: true,
        strongStatus: false,
      },
    ],
    minutes: 43,
  },
} satisfies Record<string, Partial<DoneViewProps>>;
