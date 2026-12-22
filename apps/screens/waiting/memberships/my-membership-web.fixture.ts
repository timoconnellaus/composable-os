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
      { id: "1", fact1: 6500, fact2: "Paid", title: "2026-12-07", divider: false },
      { id: "2", fact1: 6500, fact2: "Paid", title: "2026-11-30", divider: true },
      { id: "3", fact1: 6500, fact2: "Paid", title: "2026-11-23", divider: true },
    ],
    count: 3,
    workRows: [
      { id: "1", fact1: 6500, status: "Paid", title: "2026-12-07", divider: false },
      { id: "2", fact1: 6500, status: "Paid", title: "2026-11-30", divider: true },
      { id: "3", fact1: 6500, status: "Paid", title: "2026-11-23", divider: true },
    ],
    currency: "AUD",
  },
  /** Frame 103051. */
  mainPhone: {
    summary: "Nina Kowalski · $65 a week",
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    workRows: [
      { id: "1", fact1: 6500, status: "Paid", title: "2026-12-07", divider: false },
      { id: "2", fact1: 6500, status: "Paid", title: "2026-11-30", divider: true },
      { id: "3", fact1: 6500, status: "Paid", title: "2026-11-23", divider: true },
    ],
    count: 3,
    workRows2: [
      { id: "1", fact1: 6500, fact2: "Paid", title: "2026-12-07", divider: false },
      { id: "2", fact1: 6500, fact2: "Paid", title: "2026-11-30", divider: true },
      { id: "3", fact1: 6500, fact2: "Paid", title: "2026-11-23", divider: true },
    ],
    currency: "AUD",
  },
  /** Frame 103053. */
  failedPhone: {
    summary: "Nina Kowalski · $65 a week",
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    currency: "AUD",
    workRows2: [
      {
        id: "1",
        fact1: 6500,
        fact2: "Paid",
        title: "2026-12-07",
        divider: false,
      },
      {
        id: "2",
        fact1: 6500,
        fact2: "Paid",
        title: "2026-11-30",
        divider: true,
      },
      {
        id: "3",
        fact1: 6500,
        fact2: "Paid",
        title: "2026-11-23",
        divider: true,
      },
    ],
    count: 2,
    workRows: [
      {
        id: "1",
        fact1: 6500,
        status: "Paid",
        title: "2026-12-07",
        divider: false,
      },
      {
        id: "2",
        fact1: 6500,
        status: "Paid",
        title: "2026-11-30",
        divider: true,
      },
      {
        id: "3",
        fact1: 6500,
        status: "Paid",
        title: "2026-11-23",
        divider: true,
      },
    ],
    amount: 6500,
    retryOn: "2026-12-10",
    until: "2027-01-06",
    workRows3: [
      {
        id: "1",
        attention: "Card declined",
        fact1: 6500,
        title: "2026-12-07",
        divider: false,
        hasAttention: true,
        hasFact2: false,
      },
      {
        id: "2",
        fact1: 6500,
        fact2: "Paid",
        title: "2026-11-30",
        divider: true,
        hasAttention: false,
        hasFact2: true,
      },
    ],
    failed: true,
  },
} satisfies Record<string, Partial<MyMembershipWebViewProps>>;
