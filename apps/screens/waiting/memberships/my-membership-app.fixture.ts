// The sample data of MyMembershipAppView's frames (design/apps/gym.figcraft#101944), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MyMembershipAppViewProps } from "./my-membership-app.tsx";

// What the frames draw that no {field} names: the lines under the titles and the empty state's
// button.
const lines = {
  accountLine: "$65 a week",
  weeks: 4,
  noMembershipAction: { label: "See memberships", onPress: () => undefined },
};

export const fixture = {
  /** Frame 101944. */
  main: {
    timeZone: "Australia/Sydney",
    day2: "2027-01-05",
    day: "2027-01-05",
    time: "2026-12-08T14:05:00+11:00",
    ...lines,
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    itemRows: [
      {
        id: "1",
        status: "Paid",
        title: "2026-12-07",
        detail: "$65.00",
        divider: false,
      },
      {
        id: "2",
        status: "Paid",
        title: "2026-11-30",
        detail: "$65.00",
        divider: true,
      },
      {
        id: "3",
        status: "Paid",
        title: "2026-11-23",
        detail: "$65.00",
        divider: true,
      },
    ],
    detail: "1 to 8 weeks",
    detail2: "4 weeks' notice",
  },
  /** Frame 101948. */
  cancel: {
    timeZone: "Australia/Sydney",
    day2: "2027-01-05",
    day: "2027-01-05",
    time: "2026-12-08T14:05:00+11:00",
    ...lines,
    membershipName: "The Athlete",
    value: "Today, Tue 8 Dec",
    value2: "4 of $65.00",
    value3: "Cancelled",
    itemRows: [
      {
        id: "1",
        status: "Paid",
        title: "2026-12-07",
        detail: "$65.00",
        divider: false,
      },
      {
        id: "2",
        status: "Paid",
        title: "2026-11-30",
        detail: "$65.00",
        divider: true,
      },
      {
        id: "3",
        status: "Paid",
        title: "2026-11-23",
        detail: "$65.00",
        divider: true,
      },
    ],
    detail: "1 to 8 weeks",
    detail2: "4 weeks' notice",
    cancel: true,
  },
  /** Frame 101950. */
  none: {
    timeZone: "Australia/Sydney",
    day2: "2027-01-05",
    day: "2027-01-05",
    time: "2026-12-08T14:05:00+11:00",
    ...lines,
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    itemRows: [
      {
        id: "1",
        status: "Paid",
        title: "2026-12-07",
        detail: "$65.00",
        divider: false,
      },
      {
        id: "2",
        status: "Paid",
        title: "2026-11-30",
        detail: "$65.00",
        divider: true,
      },
      {
        id: "3",
        status: "Paid",
        title: "2026-11-23",
        detail: "$65.00",
        divider: true,
      },
    ],
    detail: "1 to 8 weeks",
    detail2: "4 weeks' notice",
    none: true,
  },
  /** Frame 101951. */
  noSignal: {
    timeZone: "Australia/Sydney",
    day2: "2027-01-05",
    day: "2027-01-05",
    time: "2026-12-08T14:05:00+11:00",
    ...lines,
    membershipName: "The Athlete",
    value: "Mon 14 Dec, $65.00",
    value2: "Unlimited classes, open gym",
    value3: "Visa ending 4242",
    itemRows: [
      {
        id: "1",
        status: "Paid",
        title: "2026-12-07",
        detail: "$65.00",
        divider: false,
      },
      {
        id: "2",
        status: "Paid",
        title: "2026-11-30",
        detail: "$65.00",
        divider: true,
      },
      {
        id: "3",
        status: "Paid",
        title: "2026-11-23",
        detail: "$65.00",
        divider: true,
      },
    ],
    detail: "1 to 8 weeks",
    detail2: "4 weeks' notice",
    noSignal: true,
  },
} satisfies Record<string, Partial<MyMembershipAppViewProps>>;
