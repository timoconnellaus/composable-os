// The sample data of StockSettingsView's frames (design/apps/trade.figcraft#221347), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { StockSettingsViewProps } from "./office-stock-settings.tsx";

export const fixture = {
  /** Frame 221347. */
  main: {
    checked: true,
    value: "Pat Marsh",
    value2: "4 weeks",
    value3: "3 months",
    checked2: true,
    checked3: true,
    checked4: true,
    value4: "40%",
    workRows: [
      {
        id: "1",
        fact1: "Pat Marsh",
        fact2: "212 parts",
        fact3: "Counted Mon 2 Nov",
        line: "Unit 4, 22 Carrington Road, Marrickville",
        title: "Warehouse",
        divider: false,
      },
      {
        id: "2",
        fact1: "Sam Okafor",
        fact2: "86 parts",
        fact3: "Counted Mon 23 Nov",
        line: "Toyota HiAce, CX 41 PL",
        title: "Van 1",
        divider: true,
      },
      {
        id: "3",
        fact1: "Dale Nguyen",
        fact2: "81 parts",
        fact3: "Counted Mon 16 Nov",
        line: "Toyota HiAce, DK 07 RM",
        title: "Van 2",
        divider: true,
      },
      {
        id: "4",
        fact1: "Priya Shah",
        fact2: "84 parts",
        fact3: "Counted Mon 30 Nov",
        line: "Ford Transit, EB 55 QT",
        title: "Van 3",
        divider: true,
      },
    ],
    count: 4,
  },
  /** Frame 221859. */
  mainPhone: {
    checked: true,
    value: "Pat Marsh",
    value2: "4 weeks",
    value3: "3 months",
    checked2: true,
    checked3: true,
    checked4: true,
    value4: "40%",
    workRows: [
      {
        id: "1",
        fact1: "Pat Marsh",
        fact2: "212 parts",
        fact3: "Counted Mon 2 Nov",
        line: "Unit 4, 22 Carrington Road, Marrickville",
        title: "Warehouse",
        divider: false,
      },
      {
        id: "2",
        fact1: "Sam Okafor",
        fact2: "86 parts",
        fact3: "Counted Mon 23 Nov",
        line: "Toyota HiAce, CX 41 PL",
        title: "Van 1",
        divider: true,
      },
      {
        id: "3",
        fact1: "Dale Nguyen",
        fact2: "81 parts",
        fact3: "Counted Mon 16 Nov",
        line: "Toyota HiAce, DK 07 RM",
        title: "Van 2",
        divider: true,
      },
      {
        id: "4",
        fact1: "Priya Shah",
        fact2: "84 parts",
        fact3: "Counted Mon 30 Nov",
        line: "Ford Transit, EB 55 QT",
        title: "Van 3",
        divider: true,
      },
    ],
    count: 4,
  },
} satisfies Record<string, Partial<StockSettingsViewProps>>;
