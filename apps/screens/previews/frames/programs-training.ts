// The sample data of TrainingView's frames (design/apps/gym.figcraft#105365), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TrainingViewProps } from "../../../../packs/programs/blocks/programs-native-today/training-view.tsx";

export const fixture = {
  /** Frame 105365. */
  main: {
    coachName: "Tess Walker",
    kicker: "Today · week 6",
    line: "7 exercises · from Tess Walker",
    sessionName: "Lower strength and handstand line",
    itemRows: [
      {
        id: "1",
        detail: "Class · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    itemRows2: [
      {
        id: "1",
        detail: "7 exercises",
        title: "Wed 9 Dec · Pull and push",
        divider: false,
      },
      {
        id: "2",
        detail: "7 exercises",
        title: "Fri 11 Dec · Full body and skill",
        divider: true,
      },
    ],
    detail4: "14 sessions done",
  },
  /** Frame 106467. */
  empty: {
    kicker: "Today · week 6",
    line: "7 exercises · from Tess Walker",
    sessionName: "Lower strength and handstand line",
    itemRows: [
      {
        id: "1",
        detail: "Class · Kai Mercer",
        status: "Booked",
        title: "5:30 pm · Handstands",
      },
    ],
    itemRows2: [
      {
        id: "1",
        detail: "7 exercises",
        title: "Wed 9 Dec · Pull and push",
        divider: false,
      },
      {
        id: "2",
        detail: "7 exercises",
        title: "Fri 11 Dec · Full body and skill",
        divider: true,
      },
    ],
    detail4: "14 sessions done",
    coachName: "Tess Walker",
    empty: true,
  },
} satisfies Record<string, Partial<TrainingViewProps>>;
