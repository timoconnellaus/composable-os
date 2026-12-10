// The sample data of AssessmentInClassView's frames (design/apps/gym.figcraft#186805), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { AssessmentInClassViewProps } from "./assessment-in-class.tsx";

export const fixture = {
  /** Frame 186805. */
  main: {
    trainingLine: "Today 5:30 pm · Kai Mercer · week 6 of term 4",
    className: "Handstands",
    label: "A",
    facts: "5 min",
    label2: "A1",
    exerciseName: "Wrists and shoulders",
    label3: "B",
    facts2: "Heel pulls · 4 × 30 s",
    label4: "B1",
    exerciseName2: "Handstand line",
    facts3: "3 × 30 s",
    label5: "B2",
    exerciseName3: "Hollow body hold",
    label6: "C",
    setRows: [
      {
        id: "1",
        unit: "s",
        state: "done",
        set: "1",
        value: "4",
      },
      {
        id: "2",
        unit: "s",
        state: "done",
        set: "2",
        value: "6",
        targetLabel: "Change set 2",
        tickLabel: "Set 2 done",
      },
      {
        id: "3",
        unit: "s",
        state: "next",
        set: "3",
        value: "–",
        targetLabel: "Change set 3",
        tickLabel: "Set 3 done",
      },
    ],
    facts4: "Best of 3 · last time 4 s, Tue 24 Nov",
    label7: "C1",
    exerciseName4: "Freestanding hold",
    line: "9 of 12 sets done",
  },
} satisfies Record<string, Partial<AssessmentInClassViewProps>>;
