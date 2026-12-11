// The sample data of AskWarehouseView's frames (design/apps/trade.figcraft#122146), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { AskWarehouseViewProps } from "./ask-warehouse.tsx";

export const fixture = {
  /** Frame 122146. */
  main: {
    detail: "Pat Marsh",
    value: "Warehouse",
    detail2: "Sam Okafor",
    value2: "Van 1",
    count: "3",
    quantityRows: [
      {
        id: "1",
        detail: "18 in the Warehouse",
        title: "Cistern inlet valve",
        value: 2,
        divider: false,
      },
      {
        id: "2",
        detail: "30 in the Warehouse",
        title: "Flexi hose 300 mm",
        value: 3,
        divider: true,
      },
      {
        id: "3",
        detail: "40 in the Warehouse",
        title: "Mini cistern cock 15 mm",
        value: 2,
        divider: true,
      },
    ],
    place: "Warehouse",
    count2: 3,
  },
} satisfies Record<string, Partial<AskWarehouseViewProps>>;
