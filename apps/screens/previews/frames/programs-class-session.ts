// The sample data of ClassSessionView's frames (design/apps/gym.figcraft#176224), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ClassSessionViewProps } from "../../../../packs/programs/blocks/programs-native-class-today/class-session-view.tsx";

export const fixture = {
  /** Frame 176224. */
  main: {
    trainingLine: "Today 5:30 pm · Kai Mercer · week 6 of term 4",
    className: "Handstands",
    label: "A",
    facts: "5 min",
    label2: "A1",
    exerciseName: "Wrists and shoulders",
    label3: "B",
    steps: [
      {
        id: "1",
        state: "done",
      },
      {
        id: "2",
        state: "current",
      },
      {
        id: "3",
        state: "planned",
      },
      {
        id: "4",
        state: "planned",
      },
    ],
    levelName: "Kick-up",
    setRows: [
      {
        id: "1",
        n: "{n}",
        n2: "{n}",
        unit: "s",
        state: "done",
        set: "1",
      },
      {
        id: "2",
        n: "{n}",
        n2: "{n}",
        unit: "s",
        state: "done",
        set: "2",
      },
      {
        id: "3",
        n: "{n}",
        n2: "{n}",
        unit: "s",
        state: "next",
        set: "3",
      },
      {
        id: "4",
        n: "{n}",
        n2: "{n}",
        unit: "s",
        state: "todo",
        set: "4",
      },
    ],
    facts2: "Your step: Heel pulls, 2 of 4",
    label4: "B1",
    exerciseName2: "Handstand line",
    facts3: "3 × 30 s",
    label5: "B2",
    exerciseName3: "Hollow body hold",
    label6: "C",
    facts4: "Best of 3",
    label7: "C1",
    exerciseName4: "Freestanding hold",
    line: "2 of 12 sets done",
  },
} satisfies Record<string, Partial<ClassSessionViewProps>>;
