// The sample data of PartsUsedView's mock-ups: each one's rows and data, in the operation's output
// shape.
import type { PartsUsedViewProps } from "./parts-used.tsx";

export const fixture = {
  /** Frame 119080. */
  main: {
    backLabel: "Replace toilet inlet valve",
    line: "70 Palace Street, Petersham · Zoe Hartley",
    stockRows: [
      {
        id: "1",
        detail: "From Van 1",
        quantity: "1",
        title: "Cistern inlet valve",
        divider: false,
      },
      {
        id: "2",
        detail: "From Van 1 · roll",
        quantity: "1",
        title: "PTFE tape",
        divider: true,
      },
    ],
    unit: "rolls",
    left: 5,
    place: "Van 1",
    value: "2",
    count: 2,
    title3: "PTFE tape",
    onJobLabel: "PTFE tape",
    action: "Undo",
    message: "1 Cistern inlet valve used from Van 1",
  },
  /** Frame 119144. */
  none: {
    backLabel: "Replace toilet inlet valve",
    line: "70 Palace Street, Petersham · Zoe Hartley",
    stockRows: [
      {
        id: "1",
        detail: "From Van 1",
        quantity: "1",
        title: "Cistern inlet valve",
        divider: false,
      },
      {
        id: "2",
        detail: "From Van 1 · roll",
        quantity: "1",
        title: "PTFE tape",
        divider: true,
      },
    ],
    unit: "rolls",
    left: 5,
    place: "Van 1",
    value: "2",
    count: 2,
    title3: "PTFE tape",
    onJobLabel: "PTFE tape",
    action: "Undo",
    message: "1 Cistern inlet valve used from Van 1",
    none: true,
    titleAction: {
      label: "Add a part",
    },
  },
  /** Frame 119684. */
  used: {
    backLabel: "Replace toilet inlet valve",
    line: "70 Palace Street, Petersham · Zoe Hartley",
    stockRows: [
      {
        id: "1",
        detail: "From Van 1",
        quantity: "1",
        title: "Cistern inlet valve",
        divider: false,
      },
      {
        id: "2",
        detail: "From Van 1 · roll",
        quantity: "1",
        title: "PTFE tape",
        divider: true,
      },
    ],
    unit: "rolls",
    left: 5,
    place: "Van 1",
    value: "2",
    count: 2,
    title3: "PTFE tape",
    onJobLabel: "PTFE tape",
    action: "Undo",
    message: "1 Cistern inlet valve used from Van 1",
    used: true,
  },
  /** Frame 120203. */
  noSignal: {
    backLabel: "Replace toilet inlet valve",
    line: "70 Palace Street, Petersham · Zoe Hartley",
    stockRows: [
      {
        id: "1",
        detail: "From Van 1",
        quantity: "1",
        title: "Cistern inlet valve",
        divider: false,
      },
      {
        id: "2",
        detail: "From Van 1 · roll",
        quantity: "1",
        title: "PTFE tape",
        divider: true,
      },
    ],
    unit: "rolls",
    left: 5,
    place: "Van 1",
    value: "2",
    count: 2,
    title3: "PTFE tape",
    onJobLabel: "PTFE tape",
    action: "Undo",
    message: "1 Cistern inlet valve used from Van 1",
    noSignal: true,
  },
  /** Frame 119891. */
  change: {
    backLabel: "Replace toilet inlet valve",
    line: "70 Palace Street, Petersham · Zoe Hartley",
    stockRows: [
      {
        id: "1",
        detail: "From Van 1",
        quantity: "1",
        title: "Cistern inlet valve",
        divider: false,
      },
      {
        id: "2",
        detail: "From Van 1 · roll",
        quantity: "1",
        title: "PTFE tape",
        divider: true,
      },
    ],
    action: "Undo",
    message: "1 Cistern inlet valve used from Van 1",
    unit: "rolls",
    left: 5,
    place: "Van 1",
    value: "2",
    count: 2,
    title3: "PTFE tape",
    onJobLabel: "PTFE tape",
    change: true,
  },
} satisfies Record<string, Partial<PartsUsedViewProps>>;
