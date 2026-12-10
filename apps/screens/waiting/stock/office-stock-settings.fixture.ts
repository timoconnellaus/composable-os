// The sample data of StockSettingsView's frames (design/apps/trade.figcraft#221347), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { StockSettingsViewProps } from "./office-stock-settings.tsx";

export const fixture = {
  /** Frame 221347. */
  main: {
    settingSentences: [
      {
        id: "1",
        control: "switch",
        before: "A part below its minimum in a van goes on that van's load list.",
        hasAfter: false,
        checked: true,
      },
      {
        id: "2",
        value: "Pat Marsh",
        control: "pick",
        before: "Parts below minimum in the Warehouse are emailed to",
        hasAfter: true,
        after: "each morning.",
      },
    ],
    settingSentences2: [
      {
        id: "1",
        value: "4 weeks",
        control: "pick",
        before: "Each van is counted every",
      },
      {
        id: "2",
        value: "3 months",
        control: "pick",
        before: "The Warehouse is counted every",
      },
      {
        id: "3",
        control: "switch",
        before: "The person counting does not see what is recorded.",
        checked: true,
      },
      {
        id: "4",
        control: "switch",
        before: "The office checks each difference before stock is changed.",
        checked: true,
      },
    ],
    settingSentences3: [
      {
        id: "1",
        control: "switch",
        before: "A part used on a job goes on the job's invoice at the part's price.",
        checked: true,
      },
      {
        id: "2",
        value: "40%",
        control: "pick",
        before: "A part with no price of its own is charged at cost plus",
      },
    ],
    workRows: [
      {
        id: "1",
        divider: false,
        fact1: "Pat Marsh",
        fact2: "212 parts",
        fact3: "Counted Mon 2 Nov",
        line: "Unit 4, 22 Carrington Road, Marrickville",
        title: "Warehouse",
      },
      {
        id: "2",
        divider: true,
        fact1: "Sam Okafor",
        fact2: "86 parts",
        fact3: "Counted Mon 23 Nov",
        line: "Toyota HiAce, CX 41 PL",
        title: "Van 1",
      },
      {
        id: "3",
        divider: true,
        fact1: "Dale Nguyen",
        fact2: "81 parts",
        fact3: "Counted Mon 16 Nov",
        line: "Toyota HiAce, DK 07 RM",
        title: "Van 2",
      },
      {
        id: "4",
        divider: true,
        fact1: "Priya Shah",
        fact2: "84 parts",
        fact3: "Counted Mon 30 Nov",
        line: "Ford Transit, EB 55 QT",
        title: "Van 3",
      },
    ],
    count: 4,
  },
  /** Frame 221859. */
  mainPhone: {
    settingSentences: [
      {
        id: "1",
        control: "switch",
        before: "A part below its minimum in a van goes on that van's load list.",
        hasAfter: false,
        checked: true,
      },
      {
        id: "2",
        value: "Pat Marsh",
        control: "pick",
        before: "Parts below minimum in the Warehouse are emailed to",
        hasAfter: true,
        after: "each morning.",
      },
    ],
    settingSentences2: [
      {
        id: "1",
        value: "4 weeks",
        control: "pick",
        before: "Each van is counted every",
      },
      {
        id: "2",
        value: "3 months",
        control: "pick",
        before: "The Warehouse is counted every",
      },
      {
        id: "3",
        control: "switch",
        before: "The person counting does not see what is recorded.",
        checked: true,
      },
      {
        id: "4",
        control: "switch",
        before: "The office checks each difference before stock is changed.",
        checked: true,
      },
    ],
    settingSentences3: [
      {
        id: "1",
        control: "switch",
        before: "A part used on a job goes on the job's invoice at the part's price.",
        checked: true,
      },
      {
        id: "2",
        value: "40%",
        control: "pick",
        before: "A part with no price of its own is charged at cost plus",
      },
    ],
    workRows: [
      {
        id: "1",
        divider: false,
        fact1: "Pat Marsh",
        fact2: "212 parts",
        fact3: "Counted Mon 2 Nov",
        line: "Unit 4, 22 Carrington Road, Marrickville",
        title: "Warehouse",
      },
      {
        id: "2",
        divider: true,
        fact1: "Sam Okafor",
        fact2: "86 parts",
        fact3: "Counted Mon 23 Nov",
        line: "Toyota HiAce, CX 41 PL",
        title: "Van 1",
      },
      {
        id: "3",
        divider: true,
        fact1: "Dale Nguyen",
        fact2: "81 parts",
        fact3: "Counted Mon 16 Nov",
        line: "Toyota HiAce, DK 07 RM",
        title: "Van 2",
      },
      {
        id: "4",
        divider: true,
        fact1: "Priya Shah",
        fact2: "84 parts",
        fact3: "Counted Mon 30 Nov",
        line: "Ford Transit, EB 55 QT",
        title: "Van 3",
      },
    ],
    count: 4,
  },
} satisfies Record<string, Partial<StockSettingsViewProps>>;
