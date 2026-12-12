// The sample data of CancelMembershipWebView's frames (design/apps/gym.figcraft#103050), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CancelMembershipWebViewProps } from "./cancel-membership-web.tsx";

export const fixture = {
  /** Frame 103050. */
  main: {
    day: "2027-01-05",
    value: "Today, Tue 8 Dec",
    value2: "2027-01-05",
    value3: "4 of $65.00",
    membershipName: "The Athlete",
    weeks: 4,
    value4: "Cancelled",
    value5: "2027-01-05",
  },
  /** Frame 103052. */
  mainPhone: {
    day: "2027-01-05",
    membershipName: "The Athlete",
    weeks: 4,
    value: "Today, Tue 8 Dec",
    value2: "2027-01-05",
    value3: "4 of $65.00",
    value4: "Cancelled",
    value5: "2027-01-05",
  },
} satisfies Record<string, Partial<CancelMembershipWebViewProps>>;
