// The sample data of HistoryView's frames (design/apps/gym.figcraft#163233), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { HistoryViewProps } from "../../../../packs/programs/blocks/programs-builder/history-view.tsx";

export const fixture = {
  /** Frame 163233. */
  main: {
    text: "2 changes not published",
    summary: "Personal program · Nina Kowalski, week 6 · Tess Walker",
    programName: "Lower strength, 12 weeks",
    weeks: "Weeks",
    body: "Week 7, Mon A1: back squat 4 × 5 to 5 × 4. Week 7, Fri C1: chest-to-wall handstand 3 × 30 s to 3 × 35 s.",
    meta: "Tess Walker · today, 2:08 pm",
    text2: "2 changes not published",
    body2: "Weeks 5 to 8, Fri: the skill block is the handstand line.",
    meta2: "Tess Walker · Mon 23 Nov",
    body3: "Weeks 2 to 12, Mon: back squat rest 2:00 to 2:30.",
    meta3: "Tess Walker · Mon 9 Nov",
    body4: "Week 1 started Mon 2 Nov.",
    meta4: "Tess Walker · Thu 29 Oct",
    meta5: "Tess Walker · Thu 29 Oct",
    what: "Published version 1",
    meta6: "Tess Walker · Mon 26 Oct",
    what2: "Started as a copy of Lower strength, 8 weeks",
    outlineSubRows: [
      {
        id: "1",
        facts: "4 × 5 to 5 × 4",
        label: "Wk 7",
        title: "Mon A1 · Back squat",
      },
      {
        id: "2",
        facts: "3 × 30 s to 3 × 35 s",
        label: "Wk 7",
        title: "Fri C1 · Chest-to-wall handstand",
      },
    ],
    summary2: "From Mon 14 Dec, week 7. Sets she has logged stay as they are.",
    label3: "Nina sees them",
    summary3: "Lower strength, 12 weeks · Nina Kowalski is in week 6",
  },
  /** Frame 163459. */
  publishChanges: {
    text: "2 changes not published",
    summary: "Personal program · Nina Kowalski, week 6 · Tess Walker",
    programName: "Lower strength, 12 weeks",
    weeks: "Weeks",
    body: "Week 7, Mon A1: back squat 4 × 5 to 5 × 4. Week 7, Fri C1: chest-to-wall handstand 3 × 30 s to 3 × 35 s.",
    meta: "Tess Walker · today, 2:08 pm",
    text2: "2 changes not published",
    body2: "Weeks 5 to 8, Fri: the skill block is the handstand line.",
    meta2: "Tess Walker · Mon 23 Nov",
    body3: "Weeks 2 to 12, Mon: back squat rest 2:00 to 2:30.",
    meta3: "Tess Walker · Mon 9 Nov",
    body4: "Week 1 started Mon 2 Nov.",
    meta4: "Tess Walker · Thu 29 Oct",
    meta5: "Tess Walker · Thu 29 Oct",
    what: "Published version 1",
    meta6: "Tess Walker · Mon 26 Oct",
    what2: "Started as a copy of Lower strength, 8 weeks",
    outlineSubRows: [
      {
        id: "1",
        facts: "4 × 5 to 5 × 4",
        label: "Wk 7",
        title: "Mon A1 · Back squat",
      },
      {
        id: "2",
        facts: "3 × 30 s to 3 × 35 s",
        label: "Wk 7",
        title: "Fri C1 · Chest-to-wall handstand",
      },
    ],
    summary2: "From Mon 14 Dec, week 7. Sets she has logged stay as they are.",
    label3: "Nina sees them",
    summary3: "Lower strength, 12 weeks · Nina Kowalski is in week 6",
    publishChanges: true,
  },
} satisfies Record<string, Partial<HistoryViewProps>>;
