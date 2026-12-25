// The sample data of DeliveriesView's mock-ups: each one's rows and data, in the operation's output
// shape.
import type { DeliveriesViewProps } from "./deliveries.tsx";

export const fixture = {
  /** Frame 124538. */
  main: {
    detail: "Marrickville",
    value: "Reece",
    docketNumber: "D-20931",
    count: "2",
    quantityRows: [
      {
        id: "1",
        title: "Tempering valve 15 mm",
        stepperLabel: "Tempering valve 15 mm",
        value: 2,
        divider: false,
      },
      {
        id: "2",
        title: "Pressure limiting valve 500 kPa",
        stepperLabel: "Pressure limiting valve 500 kPa",
        value: 2,
        divider: true,
      },
    ],
    count3: 2,
    place: "the Warehouse",
    itemRows: [
      {
        id: "1",
        detail: "Order 4471920 · 9 parts",
        status: "Due today",
        title: "Reece",
        divider: false,
      },
      {
        id: "2",
        detail: "Order SO-88213 · 4 parts",
        status: "Due Thu 10 Dec",
        title: "Tradelink",
        divider: true,
      },
    ],
    count2: "2",
    itemRows2: [
      {
        id: "1",
        detail: "Order 4468102 · 12 parts",
        status: "Received Thu 3 Dec, 10:05 am by Pat Marsh",
        title: "Reece",
        divider: false,
      },
      {
        id: "2",
        detail: "Order SO-87950 · 6 parts",
        status: "Received Thu 19 Nov by Pat Marsh",
        title: "Tradelink",
        divider: true,
      },
    ],
  },
  /** Frame 125632. */
  none: {
    detail: "Marrickville",
    value: "Reece",
    docketNumber: "D-20931",
    count: "2",
    quantityRows: [
      {
        id: "1",
        title: "Tempering valve 15 mm",
        stepperLabel: "Tempering valve 15 mm",
        value: 2,
        divider: false,
      },
      {
        id: "2",
        title: "Pressure limiting valve 500 kPa",
        stepperLabel: "Pressure limiting valve 500 kPa",
        value: 2,
        divider: true,
      },
    ],
    count3: 2,
    place: "the Warehouse",
    itemRows: [
      {
        id: "1",
        detail: "Order 4471920 · 9 parts",
        status: "Due today",
        title: "Reece",
        divider: false,
      },
      {
        id: "2",
        detail: "Order SO-88213 · 4 parts",
        status: "Due Thu 10 Dec",
        title: "Tradelink",
        divider: true,
      },
    ],
    count2: "2",
    itemRows2: [
      {
        id: "1",
        detail: "Order 4468102 · 12 parts",
        status: "Received Thu 3 Dec, 10:05 am by Pat Marsh",
        title: "Reece",
        divider: false,
      },
      {
        id: "2",
        detail: "Order SO-87950 · 6 parts",
        status: "Received Thu 19 Nov by Pat Marsh",
        title: "Tradelink",
        divider: true,
      },
    ],
    none: true,
    titleAction: {
      label: "Receive a delivery that is not listed",
    },
  },
  /** Frame 125531. */
  notListed: {
    count: "2",
    itemRows: [
      {
        id: "1",
        detail: "Order 4471920 · 9 parts",
        status: "Due today",
        title: "Reece",
        divider: false,
      },
      {
        id: "2",
        detail: "Order SO-88213 · 4 parts",
        status: "Due Thu 10 Dec",
        title: "Tradelink",
        divider: true,
      },
    ],
    count2: "2",
    itemRows2: [
      {
        id: "1",
        detail: "Order 4468102 · 12 parts",
        status: "Received Thu 3 Dec, 10:05 am by Pat Marsh",
        title: "Reece",
        divider: false,
      },
      {
        id: "2",
        detail: "Order SO-87950 · 6 parts",
        status: "Received Thu 19 Nov by Pat Marsh",
        title: "Tradelink",
        divider: true,
      },
    ],
    detail: "Marrickville",
    value: "Reece",
    docketNumber: "D-20931",
    quantityRows: [
      {
        id: "1",
        title: "Tempering valve 15 mm",
        stepperLabel: "Tempering valve 15 mm",
        value: 2,
        divider: false,
      },
      {
        id: "2",
        title: "Pressure limiting valve 500 kPa",
        stepperLabel: "Pressure limiting valve 500 kPa",
        value: 2,
        divider: true,
      },
    ],
    count3: 2,
    place: "the Warehouse",
    notListed: true,
  },
} satisfies Record<string, Partial<DeliveriesViewProps>>;
