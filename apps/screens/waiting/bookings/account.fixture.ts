// The sample data of AccountView's frames (design/apps/gym.figcraft#82874), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { AccountViewProps } from "./account.tsx";

export const fixture = {
  /** Frame 82874. */
  main: {
    membershipName: "The Athlete",
    line: "$65 a week · next payment Mon 14 Dec",
    name: "Nina Kowalski",
    detail: "Set",
    detail2: "Visa ending 4242",
  },
} satisfies Record<string, Partial<AccountViewProps>>;
