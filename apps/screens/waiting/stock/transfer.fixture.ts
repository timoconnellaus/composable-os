// The sample data of TransferView's frames (design/apps/trade.figcraft#120964), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TransferViewProps } from "./transfer.tsx";

export const fixture = {
  /** Frame 120964. */
  main: {
    title: "Warehouse to Van 1",
    checkRows: [
      {
        id: "1",
        title: "Cistern inlet valve",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        title: "Flexi hose 300 mm",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        divider: true,
        quantity: "2",
      },
    ],
    title5: "Flexi hose 300 mm",
    detail: "2 PVC trap 50 mm",
    status: "Sent by Pat Marsh, today 12:40 pm",
    itemRows: [
      {
        id: "1",
        attention: "1 Flexi hose 300 mm short",
        detail: "3 parts, 7 items · sent by Pat Marsh",
        status: "Received today 4:05 pm",
        title: "Warehouse to Van 1",
        divider: false,
        hasAttention: true,
      },
      {
        id: "2",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
        hasAttention: false,
      },
    ],
    action: "Undo",
    message: "6 items added to Van 1",
    checkRows2: [
      {
        id: "1",
        title: "Cistern inlet valve",
        state: "checked",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        mark: "2 arrived, 1 short",
        title: "Flexi hose 300 mm",
        state: "problem",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        state: "checked",
        divider: true,
        quantity: "2",
      },
    ],
  },
  /** Frame 121123. */
  short: {
    title: "Warehouse to Van 1",
    checkRows: [
      {
        id: "1",
        title: "Cistern inlet valve",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        title: "Flexi hose 300 mm",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        divider: true,
        quantity: "2",
      },
    ],
    title5: "Flexi hose 300 mm",
    detail: "2 PVC trap 50 mm",
    status: "Sent by Pat Marsh, today 12:40 pm",
    itemRows: [
      {
        id: "1",
        attention: "1 Flexi hose 300 mm short",
        detail: "3 parts, 7 items · sent by Pat Marsh",
        status: "Received today 4:05 pm",
        title: "Warehouse to Van 1",
        divider: false,
        hasAttention: true,
      },
      {
        id: "2",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
        hasAttention: false,
      },
    ],
    action: "Undo",
    message: "6 items added to Van 1",
    checkRows2: [
      {
        id: "1",
        title: "Cistern inlet valve",
        state: "checked",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        mark: "2 arrived, 1 short",
        title: "Flexi hose 300 mm",
        state: "problem",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        state: "checked",
        divider: true,
        quantity: "2",
      },
    ],
    short: true,
  },
  /** Frame 121201. */
  received: {
    title: "Warehouse to Van 1",
    checkRows: [
      {
        id: "1",
        title: "Cistern inlet valve",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        title: "Flexi hose 300 mm",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        divider: true,
        quantity: "2",
      },
    ],
    title5: "Flexi hose 300 mm",
    checkRows2: [
      {
        id: "1",
        title: "Cistern inlet valve",
        state: "checked",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        mark: "2 arrived, 1 short",
        title: "Flexi hose 300 mm",
        state: "problem",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        state: "checked",
        divider: true,
        quantity: "2",
      },
    ],
    detail: "2 PVC trap 50 mm",
    status: "Sent by Pat Marsh, today 12:40 pm",
    itemRows: [
      {
        id: "1",
        attention: "1 Flexi hose 300 mm short",
        detail: "3 parts, 7 items · sent by Pat Marsh",
        status: "Received today 4:05 pm",
        title: "Warehouse to Van 1",
        divider: false,
        hasAttention: true,
      },
      {
        id: "2",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
        hasAttention: false,
      },
    ],
    action: "Undo",
    message: "6 items added to Van 1",
    received: true,
  },
  /** Frame 121035. */
  setArrived: {
    detail: "2 PVC trap 50 mm",
    status: "Sent by Pat Marsh, today 12:40 pm",
    title: "Warehouse to Van 1",
    itemRows: [
      {
        id: "1",
        attention: "1 Flexi hose 300 mm short",
        detail: "3 parts, 7 items · sent by Pat Marsh",
        status: "Received today 4:05 pm",
        title: "Warehouse to Van 1",
        divider: false,
        hasAttention: true,
      },
      {
        id: "2",
        detail: "7 parts, 19 items · sent by Pat Marsh",
        status: "Received Fri 4 Dec, 2:05 pm",
        title: "Warehouse to Van 1",
        divider: true,
        hasAttention: false,
      },
    ],
    action: "Undo",
    message: "6 items added to Van 1",
    checkRows2: [
      {
        id: "1",
        title: "Cistern inlet valve",
        state: "checked",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        mark: "2 arrived, 1 short",
        title: "Flexi hose 300 mm",
        state: "problem",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        state: "checked",
        divider: true,
        quantity: "2",
      },
    ],
    checkRows: [
      {
        id: "1",
        title: "Cistern inlet valve",
        divider: false,
        quantity: "2",
      },
      {
        id: "2",
        title: "Flexi hose 300 mm",
        divider: true,
        quantity: "3",
      },
      {
        id: "3",
        title: "Mini cistern cock 15 mm",
        divider: true,
        quantity: "2",
      },
    ],
    title5: "Flexi hose 300 mm",
    setArrived: true,
  },
} satisfies Record<string, Partial<TransferViewProps>>;
