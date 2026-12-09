// The sample data of MyMembershipWebView's frames (design/apps/gym.figcraft#103049), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MyMembershipWebViewProps } from "./my-membership-web.tsx";

export const fixture = {
  /** Frame 103049. */
  main: {
    summary: "Nina Kowalski · $65 a week",
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    workRows2: [
      {
        id: "1",
        title: "2026-12-07",
        divider: false,
        fact1: "$65.00",
        fact2: "Paid",
      },
      {
        id: "2",
        title: "2026-11-30",
        divider: true,
        fact1: "$65.00",
        fact2: "Paid",
      },
      {
        id: "3",
        title: "2026-11-23",
        divider: true,
        fact1: "$65.00",
        fact2: "Paid",
      },
    ],
    count: 3,
    workRows: [
      {
        id: "1",
        status: "Paid",
        title: "2026-12-07",
        divider: false,
        fact1: "$65.00",
      },
      {
        id: "2",
        status: "Paid",
        title: "2026-11-30",
        divider: true,
        fact1: "$65.00",
      },
      {
        id: "3",
        status: "Paid",
        title: "2026-11-23",
        divider: true,
        fact1: "$65.00",
      },
    ],
  },
  /** Frame 103051. */
  mainPhone: {
    summary: "Nina Kowalski · $65 a week",
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    workRows: [
      {
        id: "1",
        status: "Paid",
        title: "2026-12-07",
        divider: false,
        fact1: "$65.00",
      },
      {
        id: "2",
        status: "Paid",
        title: "2026-11-30",
        divider: true,
        fact1: "$65.00",
      },
      {
        id: "3",
        status: "Paid",
        title: "2026-11-23",
        divider: true,
        fact1: "$65.00",
      },
    ],
    count: 3,
    workRows2: [
      {
        id: "1",
        title: "2026-12-07",
        divider: false,
        fact1: "$65.00",
        fact2: "Paid",
      },
      {
        id: "2",
        title: "2026-11-30",
        divider: true,
        fact1: "$65.00",
        fact2: "Paid",
      },
      {
        id: "3",
        title: "2026-11-23",
        divider: true,
        fact1: "$65.00",
        fact2: "Paid",
      },
    ],
  },
} satisfies Record<string, Partial<MyMembershipWebViewProps>>;
