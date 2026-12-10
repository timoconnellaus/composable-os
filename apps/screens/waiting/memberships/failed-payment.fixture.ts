// The sample data of FailedPaymentView's frames (design/apps/gym.figcraft#94401), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { FailedPaymentViewProps } from "./failed-payment.tsx";

export const fixture = {
  /** Frame 94401. */
  main: {
    name2: "Callum Reid",
    name: "Callum",
    summary: "The Athlete · $65 a week, since Mon 3 Aug",
    title: "Callum Reid",
    value: "Mon 7 Dec, $65.00: card declined. Tried twice.",
    value2: "Wed 6 Jan, if nothing is paid",
    value3: "Visa ending 4242",
    value4: "Mon 30 Nov, $65.00",
    fact1: "The Athlete",
    fact2: "$65 a week",
    line: "Card declined Mon 7 Dec, tried twice. Next try Thu 10 Dec.",
    personName: "Callum Reid",
    fact12: "The Master",
    fact22: "$99 a week",
    line2: "The bank asked to confirm Mon 7 Dec. Link sent.",
    count: 2,
    workRows: [
      {
        id: "1",
        fact1: "The Mover",
        fact2: "$45 a week",
        line: "Link to pay and sign sent Mon 7 Dec. Not paid.",
        title: "Nora Lindqvist",
      },
    ],
    count2: 1,
    workRows2: [
      {
        id: "1",
        fact1: "The Mover",
        fact2: "$45 a week",
        line: "Gave 4 weeks' notice today. Last day Tue 5 Jan.",
        title: "Dimitra Papadakis",
        divider: false,
      },
      {
        id: "2",
        fact1: "The Athlete",
        fact2: "$65 a week",
        line: "Gave notice Mon 23 Nov. Last day Mon 21 Dec.",
        title: "Lachlan O'Brien",
        divider: true,
      },
    ],
    count3: 2,
    workRows3: [
      {
        id: "1",
        fact1: "The Master",
        fact2: "$99 a week",
        line: "Paused Mon 30 Nov. Back Mon 14 Dec.",
        title: "Hamish Doyle",
      },
    ],
    count4: 1,
    personName2: "Callum Reid",
  },
  /** Frame 100408. */
  mainPhone: {
    name2: "Callum Reid",
    name: "Callum",
    fact1: "The Athlete",
    fact2: "$65 a week",
    line: "Card declined Mon 7 Dec, tried twice. Next try Thu 10 Dec.",
    personName: "Callum Reid",
    fact12: "The Master",
    fact22: "$99 a week",
    line2: "The bank asked to confirm Mon 7 Dec. Link sent.",
    count: 2,
    workRows: [
      {
        id: "1",
        fact1: "The Mover",
        fact2: "$45 a week",
        line: "Link to pay and sign sent Mon 7 Dec. Not paid.",
        title: "Nora Lindqvist",
      },
    ],
    count2: 1,
    workRows2: [
      {
        id: "1",
        fact1: "The Mover",
        fact2: "$45 a week",
        line: "Gave 4 weeks' notice today. Last day Tue 5 Jan.",
        title: "Dimitra Papadakis",
        divider: false,
      },
      {
        id: "2",
        fact1: "The Athlete",
        fact2: "$65 a week",
        line: "Gave notice Mon 23 Nov. Last day Mon 21 Dec.",
        title: "Lachlan O'Brien",
        divider: true,
      },
    ],
    count3: 2,
    workRows3: [
      {
        id: "1",
        fact1: "The Master",
        fact2: "$99 a week",
        line: "Paused Mon 30 Nov. Back Mon 14 Dec.",
        title: "Hamish Doyle",
      },
    ],
    count4: 1,
    value: "Mon 7 Dec, $65.00: card declined. Tried twice.",
    value2: "Wed 6 Jan, if nothing is paid",
    value3: "Visa ending 4242",
    value4: "Mon 30 Nov, $65.00",
    summary: "The Athlete · $65 a week, since Mon 3 Aug",
    personName2: "Callum Reid",
    title: "Callum Reid",
  },
} satisfies Record<string, Partial<FailedPaymentViewProps>>;
