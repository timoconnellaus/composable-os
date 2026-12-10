// The sample data of PictureRunningView's frames (design/apps/gym.figcraft#185919), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { PictureRunningViewProps } from "./picture-running.tsx";

export const fixture = {
  /** Frame 185919. */
  main: {
    summary: "Published · week 6 of 8",
    summary2: "Class program · Handstands classes · Kai Mercer",
    programName: "Handstands, term 4",
    weeks: "Weeks",
    facts: "Week 5: 7 of 8 recorded",
    note: "The plan is at Kick-up. 4 are a step or more behind it.",
    tagLabel: "Progression",
    name: "Handstand line",
    steps: [
      {
        id: "1",
        stepName: "Chest to wall",
        state: "done",
        number: "1",
      },
      {
        id: "2",
        stepName: "Heel pulls",
        state: "done",
        number: "2",
      },
      {
        id: "3",
        stepName: "Kick-up",
        state: "current",
        number: "3",
      },
      {
        id: "4",
        stepName: "Freestanding",
        state: "planned",
        number: "4",
      },
    ],
    measureRows: [
      {
        id: "1",
        stepName: "Chest to wall",
        share: 0.22,
        value: "1 member",
      },
      {
        id: "2",
        stepName: "Heel pulls",
        share: 0.66,
        value: "3 members",
      },
      {
        id: "3",
        stepName: "Kick-up",
        share: 0.44,
        value: "2 members",
      },
      {
        id: "4",
        stepName: "Freestanding",
        share: 0.22,
        value: "1 member",
      },
    ],
    facts2: "Assessed today, then in week 8",
    tagLabel2: "Assessment",
    name2: "Freestanding hold",
    measureRows2: [
      {
        id: "1",
        week: "Week 1",
        share: 0.63,
        value: "4 of 8 held 5 s",
      },
      {
        id: "2",
        week: "Week 4",
        share: 0.94,
        value: "6 of 8 held 5 s",
      },
    ],
    note2: "Week 6 now",
    barColumns: [
      {
        id: "1",
        week: "Week 1",
        tone: "main",
        hasMark: true,
        mark: "Assessment",
        value: "40",
      },
      {
        id: "2",
        week: "Week 2",
        tone: "main",
        hasMark: false,
        value: "42",
      },
      {
        id: "3",
        week: "Week 3",
        tone: "main",
        hasMark: false,
        value: "44",
      },
      {
        id: "4",
        week: "Week 4",
        tone: "main",
        hasMark: true,
        mark: "Assessment",
        value: "36",
      },
      {
        id: "5",
        week: "Week 5",
        tone: "main",
        hasMark: false,
        value: "46",
      },
      {
        id: "6",
        week: "Week 6",
        tone: "strong",
        hasMark: true,
        mark: "Assessment",
        value: "48",
      },
      {
        id: "7",
        week: "Week 7",
        tone: "main",
        hasMark: false,
        value: "40",
      },
      {
        id: "8",
        week: "Week 8",
        tone: "main",
        hasMark: true,
        mark: "Assessment",
        value: "24",
      },
    ],
    week3: "Week 1",
    week4: "Week 2",
    week5: "Week 3",
    week6: "Week 4",
    week7: "Week 5",
    week8: "Week 6",
    week9: "Week 7",
    week10: "Week 8",
  
  },
} satisfies Record<string, Partial<PictureRunningViewProps>>;
