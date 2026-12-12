// The sample data of TransfersView's frames (design/apps/trade.figcraft#120887), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TransfersViewProps } from "./transfers.tsx";

export const fixture = {
  /** Frame 120887. */
  main: {
    count: "2",
    itemRows: [
      {
        id: "1",
        detail: "3 parts, 7 items",
        status: "Sent by Pat Marsh, today 1:15 pm",
        title: "Warehouse to Van 1",
        divider: false,
      },
      {
        id: "2",
        detail: "2 PVC trap 50 mm",
        status: "Sent by Pat Marsh, today 12:40 pm",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    count2: "1",
    itemRows3: [
      {
        id: "1",
        detail: "6 parts, 14 items",
        status: "Received Fri 4 Dec, 2:40 pm",
        title: "Warehouse to Van 3",
        divider: false,
      },
      {
        id: "2",
        detail: "9 parts, 24 items",
        status: "Received Fri 4 Dec, 2:10 pm",
        title: "Warehouse to Van 2",
        divider: true,
      },
      {
        id: "3",
        detail: "7 parts, 19 items",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    itemRows2: [
      {
        id: "1",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
      },
    ],
  },
  /** Frame 122863. */
  none: {
    count: "2",
    itemRows: [
      {
        id: "1",
        detail: "3 parts, 7 items",
        status: "Sent by Pat Marsh, today 1:15 pm",
        title: "Warehouse to Van 1",
        divider: false,
      },
      {
        id: "2",
        detail: "2 PVC trap 50 mm",
        status: "Sent by Pat Marsh, today 12:40 pm",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    count2: "1",
    itemRows3: [
      {
        id: "1",
        detail: "6 parts, 14 items",
        status: "Received Fri 4 Dec, 2:40 pm",
        title: "Warehouse to Van 3",
        divider: false,
      },
      {
        id: "2",
        detail: "9 parts, 24 items",
        status: "Received Fri 4 Dec, 2:10 pm",
        title: "Warehouse to Van 2",
        divider: true,
      },
      {
        id: "3",
        detail: "7 parts, 19 items",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    itemRows2: [
      {
        id: "1",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
      },
    ],
    none: true,
    titleAction: {
      label: "New transfer",
    },
  },
  /** Frame 122268. */
  warehouse: {
    count: "3",
    itemRows: [
      {
        id: "1",
        detail: "Van 2's load list · 4 parts, 7 items",
        status: "Asked for by Jo Marsh, today 9:14 am",
        title: "Warehouse to Van 2",
        divider: false,
      },
      {
        id: "2",
        detail: "2 PVC trap 50 mm",
        status: "Asked for by Jo Marsh, today 9:02 am",
        title: "Warehouse to Van 1",
        divider: true,
      },
      {
        id: "3",
        detail: "3 parts, 7 items",
        status: "Asked for by Sam Okafor, today 11:50 am",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    count2: "3",
    itemRows2: [
      {
        id: "1",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
      },
    ],
    itemRows3: [
      {
        id: "1",
        detail: "6 parts, 14 items",
        status: "Received Fri 4 Dec, 2:40 pm",
        title: "Warehouse to Van 3",
        divider: false,
      },
      {
        id: "2",
        detail: "9 parts, 24 items",
        status: "Received Fri 4 Dec, 2:10 pm",
        title: "Warehouse to Van 2",
        divider: true,
      },
      {
        id: "3",
        detail: "7 parts, 19 items",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    warehouse: true,
  },
} satisfies Record<string, Partial<TransfersViewProps>>;
