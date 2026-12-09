// The sample data of AssistantChecksView's frames (design/apps/gym.figcraft#191012), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { AssistantChecksViewProps } from "./assistant-checks.tsx";

export const fixture = {
  /** Frame 191012. */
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
        message: "Check Bodyweight, term 1 before I publish.",
        from: "you",
        buttons: [],
      },
      {
        id: "2",
        message:
          "Against the intended balance it is short on Mobility and Conditioning, and holds no Aerobic endurance. 5 of the 14 members in Bodyweight classes have a Mobility goal. Week 4 eases off, and weeks 1 and 8 assess. Two items still need your check.",
        from: "assistant",
        buttons: [
          {
            id: "1",
          },
        ],
      },
    ],
  },
} satisfies Record<string, Partial<AssistantChecksViewProps>>;
