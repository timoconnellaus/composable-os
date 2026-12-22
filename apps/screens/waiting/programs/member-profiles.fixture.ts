// The sample data of MemberProfilesView's frames (design/apps/gym.figcraft#170682), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MemberProfilesViewProps } from "./member-profiles.tsx";

export const fixture = {
  /** Frame 170682. */
  main: {
    programLines: [
      {
        id: "1",
        summary: "Lower strength, 12 weeks",
        state: "Pancake: no progress in 6 weeks",
        title: "Nina Kowalski",
        types: "The Athlete · 3 goals",
        who: "Tess Walker",
      },
      {
        id: "2",
        summary: "Handstands, term 4",
        state: "Training away from their goals",
        title: "Callum Reid",
        types: "The Athlete · 2 goals",
        who: "Kai Mercer",
      },
      {
        id: "3",
        summary: "Lower strength, 8 weeks",
        state: "No session in 3 weeks",
        title: "Farid Haddad",
        types: "The Master · 1 goal",
        who: "Tess Walker",
      },
    ],
    programLines2: [
      {
        id: "1",
        summary: "Handstands, term 4",
        state: "Moved up a step last week",
        title: "Aroha Ngata",
        types: "The Athlete · 2 goals",
        who: "Kai Mercer",
      },
      {
        id: "2",
        summary: "Handstands, term 4",
        state: "Freestanding, week 5",
        title: "Georgia Whitlam",
        types: "The Master · 2 goals",
        who: "Kai Mercer",
      },
      {
        id: "3",
        summary: "Hips and shoulders",
        state: "Pancake 15 cm closer since Oct",
        title: "Priya Raman",
        types: "The Master · 1 goal",
        who: "Rosa Delgado",
      },
      {
        id: "4",
        summary: "Lower strength, 8 weeks",
        state: "Back squat up 5 kg in 4 weeks",
        title: "Tom Ferreira",
        types: "The Mover · 1 goal",
        who: "Tess Walker",
      },
    ],
  },
} satisfies Record<string, Partial<MemberProfilesViewProps>>;
