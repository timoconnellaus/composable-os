// The sample data of ProgramsView's frames (design/apps/gym.figcraft#162329), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ProgramsViewProps } from "../../../../packs/programs/blocks/programs-builder/programs-view.tsx";

export const fixture = {
  /** Frame 162329. */
  main: {
    programLines: [
      {
        id: "1",
        summary: "8 weeks · 3 sessions a week",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        types: "Class program · Bodyweight",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "6 weeks · 2 sessions a week",
        state: "Draft · not assigned",
        title: "Rings strength",
        types: "Class program",
        who: "Kai Mercer",
        tone: "plain",
      },
    ],
    programLines2: [
      {
        id: "1",
        summary: "12 weeks · 3 sessions a week",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        types: "Personal program · Nina Kowalski",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "8 weeks · 2 sessions a week",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        types: "Class program · Handstands",
        who: "Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        summary: "6 weeks · 1 session a week",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        types: "Class program · Mobility",
        who: "Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        summary: "8 weeks · 3 sessions a week",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        types: "Personal program · 3 members",
        who: "Tess Walker",
        tone: "plain",
      },
    ],
    assistantMessages: [
      {
        id: "1",
        message:
          "Draft an 8-week Bodyweight program for term 1. Three sessions a week, a planche line and a handstand line, assessments in weeks 1 and 8.",
        from: "you",
        buttons: [],
      },
      {
        id: "2",
        message:
          "The draft is 8 weeks and 24 sessions in five phases: Base, Ease off, Build, Peak and Test. Two items need your check.",
        from: "assistant",
        buttons: [
          {
            id: "1",
            program: "Bodyweight, term 1",
          },
        ],
      },
    ],
    phones: [
      {
        id: "1",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        who: "Class program · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Draft · not assigned",
        title: "Rings strength",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
    ],
    phones2: [
      {
        id: "1",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        who: "Nina Kowalski · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        who: "Class program · Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        who: "3 members · Tess Walker",
        tone: "plain",
      },
    ],
  },
  /** Frame 177073. */
  mainPhone: {
    programLines: [
      {
        id: "1",
        summary: "8 weeks · 3 sessions a week",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        types: "Class program · Bodyweight",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "6 weeks · 2 sessions a week",
        state: "Draft · not assigned",
        title: "Rings strength",
        types: "Class program",
        who: "Kai Mercer",
        tone: "plain",
      },
    ],
    programLines2: [
      {
        id: "1",
        summary: "12 weeks · 3 sessions a week",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        types: "Personal program · Nina Kowalski",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "8 weeks · 2 sessions a week",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        types: "Class program · Handstands",
        who: "Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        summary: "6 weeks · 1 session a week",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        types: "Class program · Mobility",
        who: "Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        summary: "8 weeks · 3 sessions a week",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        types: "Personal program · 3 members",
        who: "Tess Walker",
        tone: "plain",
      },
    ],
    assistantMessages: [
      {
        id: "1",
        message:
          "Draft an 8-week Bodyweight program for term 1. Three sessions a week, a planche line and a handstand line, assessments in weeks 1 and 8.",
        from: "you",
        buttons: [],
      },
      {
        id: "2",
        message:
          "The draft is 8 weeks and 24 sessions in five phases: Base, Ease off, Build, Peak and Test. Two items need your check.",
        from: "assistant",
        buttons: [
          {
            id: "1",
            program: "Bodyweight, term 1",
          },
        ],
      },
    ],
    phones: [
      {
        id: "1",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        who: "Class program · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Draft · not assigned",
        title: "Rings strength",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
    ],
    phones2: [
      {
        id: "1",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        who: "Nina Kowalski · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        who: "Class program · Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        who: "3 members · Tess Walker",
        tone: "plain",
      },
    ],
  },
  /** Frame 163685. */
  empty: {
    programLines: [
      {
        id: "1",
        summary: "8 weeks · 3 sessions a week",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        types: "Class program · Bodyweight",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "6 weeks · 2 sessions a week",
        state: "Draft · not assigned",
        title: "Rings strength",
        types: "Class program",
        who: "Kai Mercer",
        tone: "plain",
      },
    ],
    programLines2: [
      {
        id: "1",
        summary: "12 weeks · 3 sessions a week",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        types: "Personal program · Nina Kowalski",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "8 weeks · 2 sessions a week",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        types: "Class program · Handstands",
        who: "Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        summary: "6 weeks · 1 session a week",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        types: "Class program · Mobility",
        who: "Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        summary: "8 weeks · 3 sessions a week",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        types: "Personal program · 3 members",
        who: "Tess Walker",
        tone: "plain",
      },
    ],
    assistantMessages: [
      {
        id: "1",
        message:
          "Draft an 8-week Bodyweight program for term 1. Three sessions a week, a planche line and a handstand line, assessments in weeks 1 and 8.",
        from: "you",
        buttons: [],
      },
      {
        id: "2",
        message:
          "The draft is 8 weeks and 24 sessions in five phases: Base, Ease off, Build, Peak and Test. Two items need your check.",
        from: "assistant",
        buttons: [
          {
            id: "1",
            program: "Bodyweight, term 1",
          },
        ],
      },
    ],
    phones: [
      {
        id: "1",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        who: "Class program · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Draft · not assigned",
        title: "Rings strength",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
    ],
    phones2: [
      {
        id: "1",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        who: "Nina Kowalski · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        who: "Class program · Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        who: "3 members · Tess Walker",
        tone: "plain",
      },
    ],
    empty: true,
  },
  /** Frame 163911. */
  longName: {
    programLines: [
      {
        id: "1",
        summary: "8 weeks · 3 sessions a week",
        state: "Draft · 2 to check",
        title:
          "Bodyweight, term 1, for the Tuesday and Thursday early classes and the Saturday open session",
        types: "Class program · Bodyweight",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "6 weeks · 2 sessions a week",
        state: "Draft · not assigned",
        title: "Rings strength",
        types: "Class program",
        who: "Kai Mercer",
        tone: "plain",
      },
    ],
    programLines2: [
      {
        id: "1",
        summary: "12 weeks · 3 sessions a week",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        types: "Personal program · Nina Kowalski",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "8 weeks · 2 sessions a week",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        types: "Class program · Handstands",
        who: "Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        summary: "6 weeks · 1 session a week",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        types: "Class program · Mobility",
        who: "Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        summary: "8 weeks · 3 sessions a week",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        types: "Personal program · 3 members",
        who: "Tess Walker",
        tone: "plain",
      },
    ],
    assistantMessages: [
      {
        id: "1",
        message:
          "Draft an 8-week Bodyweight program for term 1. Three sessions a week, a planche line and a handstand line, assessments in weeks 1 and 8.",
        from: "you",
        buttons: [],
      },
      {
        id: "2",
        message:
          "The draft is 8 weeks and 24 sessions in five phases: Base, Ease off, Build, Peak and Test. Two items need your check.",
        from: "assistant",
        buttons: [
          {
            id: "1",
            program: "Bodyweight, term 1",
          },
        ],
      },
    ],
    phones: [
      {
        id: "1",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        who: "Class program · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Draft · not assigned",
        title: "Rings strength",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
    ],
    phones2: [
      {
        id: "1",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        who: "Nina Kowalski · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        who: "Class program · Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        who: "3 members · Tess Walker",
        tone: "plain",
      },
    ],
    longName: true,
  },
  /** Frame 171586. */
  assistant: {
    programLines: [
      {
        id: "1",
        summary: "8 weeks · 3 sessions a week",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        types: "Class program · Bodyweight",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "6 weeks · 2 sessions a week",
        state: "Draft · not assigned",
        title: "Rings strength",
        types: "Class program",
        who: "Kai Mercer",
        tone: "plain",
      },
    ],
    programLines2: [
      {
        id: "1",
        summary: "12 weeks · 3 sessions a week",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        types: "Personal program · Nina Kowalski",
        who: "Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        summary: "8 weeks · 2 sessions a week",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        types: "Class program · Handstands",
        who: "Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        summary: "6 weeks · 1 session a week",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        types: "Class program · Mobility",
        who: "Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        summary: "8 weeks · 3 sessions a week",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        types: "Personal program · 3 members",
        who: "Tess Walker",
        tone: "plain",
      },
    ],
    phones: [
      {
        id: "1",
        state: "Draft · 2 to check",
        title: "Bodyweight, term 1",
        who: "Class program · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Draft · not assigned",
        title: "Rings strength",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
    ],
    phones2: [
      {
        id: "1",
        state: "Week 6 of 12 · 2 changes not published",
        title: "Lower strength, 12 weeks",
        who: "Nina Kowalski · Tess Walker",
        tone: "strong",
      },
      {
        id: "2",
        state: "Week 6 of 8",
        title: "Handstands, term 4",
        who: "Class program · Kai Mercer",
        tone: "plain",
      },
      {
        id: "3",
        state: "Week 2 of 6",
        title: "Hips and shoulders",
        who: "Class program · Rosa Delgado",
        tone: "plain",
      },
      {
        id: "4",
        state: "Weeks 2 to 7",
        title: "Lower strength, 8 weeks",
        who: "3 members · Tess Walker",
        tone: "plain",
      },
    ],
    assistantMessages: [
      {
        id: "1",
        message:
          "Draft an 8-week Bodyweight program for term 1. Three sessions a week, a planche line and a handstand line, assessments in weeks 1 and 8.",
        from: "you",
        buttons: [],
      },
      {
        id: "2",
        message:
          "The draft is 8 weeks and 24 sessions in five phases: Base, Ease off, Build, Peak and Test. Two items need your check.",
        from: "assistant",
        buttons: [
          {
            id: "1",
            program: "Bodyweight, term 1",
          },
        ],
      },
    ],
    assistant: true,
  },
} satisfies Record<string, Partial<ProgramsViewProps>>;
