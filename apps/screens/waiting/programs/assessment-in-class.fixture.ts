// The sample data of AssessmentInClassView's frames (design/apps/gym.figcraft#186805), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { AssessmentInClassViewProps } from "./assessment-in-class.tsx";

export const fixture = {
  /** Frame 186805. */
  main: {
    trainingLine: "Today 5:30 pm · Kai Mercer · week 6 of term 4",
    className: "Handstands",
    facts3: "3 × 30 s",
    label5: "B2",
    exerciseName3: "Hollow body hold",
    label6: "C",
    facts4: "Best of 3 · last time 4 s, Tue 24 Nov",
    label7: "C1",
    exerciseName4: "Freestanding hold",
    groupHeadings: [
      {
        id: "1",
        label: "A",
        facts: "5 min",
        label2: "A1",
        exerciseName: "Wrists and shoulders",
        hasTag: false,
      },
      {
        id: "2",
        label: "B",
        facts: "Heel pulls · 4 × 30 s",
        label2: "B1",
        exerciseName: "Handstand line",
        hasTag: true,
      },
    ],
    line: "Today 5:30 pm · Kai Mercer · week 6 of term 4",
    set: "1",
    n: "{n}",
    n2: "{n}",
    unit: "s",
    value: "4",
    set2: "2",
    n3: "{n}",
    n4: "{n}",
    unit2: "s",
    value2: "6",
    set3: "3",
    n5: "{n}",
    n6: "{n}",
    unit3: "s",
    line2: "9 of 12 sets done",
  },
} satisfies Record<string, Partial<AssessmentInClassViewProps>>;
