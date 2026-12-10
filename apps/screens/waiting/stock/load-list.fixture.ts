// The sample data of LoadListView's frames (design/apps/trade.figcraft#122380), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { LoadListViewProps } from "./load-list.tsx";

export const fixture = {
  /** Frame 122380. */
  main: {
    itemRows: [
      {
        id: "1",
        detail: "2 PVC trap 50 mm",
        status: "Asked for by Jo Marsh, today 9:02 am",
        title: "Warehouse to Van 1",
        divider: false,
      },
      {
        id: "2",
        detail: "3 parts, 7 items",
        status: "Asked for by Sam Okafor, today 11:50 am",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    detail3: "Van 2's load list · 4 parts, 7 items",
    status3: "Sent today 12:40 pm · Dale Nguyen to receive",
    title3: "Warehouse to Van 2",
    itemRows2: [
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
    action: "Undo",
    message: "4 parts sent to Van 2",
    title: "Warehouse to Van 2",
    quantityRows: [
      {
        id: "1",
        detail: "14 in the Warehouse",
        title: "Ceramic disc cartridge 35 mm",
        value: 2,
        divider: false,
      },
      {
        id: "2",
        detail: "8 in the Warehouse",
        title: "Flexi hose 450 mm",
        value: 3,
        divider: true,
      },
      {
        id: "3",
        detail: "40 in the Warehouse",
        title: "Mini cistern cock 15 mm",
        value: 1,
        divider: true,
      },
      {
        id: "4",
        detail: "60 rolls in the Warehouse",
        title: "PTFE tape",
        value: 1,
        divider: true,
      },
    ],
  },
  /** Frame 122497. */
  sent: {
    title: "Warehouse to Van 2",
    quantityRows: [
      {
        id: "1",
        detail: "14 in the Warehouse",
        title: "Ceramic disc cartridge 35 mm",
        value: 2,
        divider: false,
      },
      {
        id: "2",
        detail: "8 in the Warehouse",
        title: "Flexi hose 450 mm",
        value: 3,
        divider: true,
      },
      {
        id: "3",
        detail: "40 in the Warehouse",
        title: "Mini cistern cock 15 mm",
        value: 1,
        divider: true,
      },
      {
        id: "4",
        detail: "60 rolls in the Warehouse",
        title: "PTFE tape",
        value: 1,
        divider: true,
      },
    ],
    itemRows: [
      {
        id: "1",
        detail: "2 PVC trap 50 mm",
        status: "Asked for by Jo Marsh, today 9:02 am",
        title: "Warehouse to Van 1",
        divider: false,
      },
      {
        id: "2",
        detail: "3 parts, 7 items",
        status: "Asked for by Sam Okafor, today 11:50 am",
        title: "Warehouse to Van 1",
        divider: true,
      },
    ],
    detail3: "Van 2's load list · 4 parts, 7 items",
    status3: "Sent today 12:40 pm · Dale Nguyen to receive",
    title3: "Warehouse to Van 2",
    itemRows2: [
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
    action: "Undo",
    message: "4 parts sent to Van 2",
    sent: true,
  },
} satisfies Record<string, Partial<LoadListViewProps>>;
