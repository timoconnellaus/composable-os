// The sample data of StocktakesView's frames (design/apps/trade.figcraft#126163), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { StocktakesViewProps } from "./stocktakes.tsx";

export const fixture = {
  /** Frame 126163. */
  main: {
    count: "1",
    detail: "Started Fri 4 Dec, 3:40 pm by Pat Marsh",
    status: "11 of 16 parts counted",
    title: "Van 1",
    count2: "3",
    itemRows: [
      {
        id: "1",
        detail: "Counted Fri 4 Dec by Pat Marsh",
        status: "2 differences",
        title: "Van 3",
        divider: false,
      },
      {
        id: "2",
        detail: "Counted Fri 27 Nov by Pat Marsh",
        status: "3 differences",
        title: "Van 2",
        divider: true,
      },
      {
        id: "3",
        detail: "Counted Fri 30 Oct by Pat Marsh and Dan Marsh",
        status: "No differences",
        title: "Warehouse",
        divider: true,
      },
    ],
    optionRows: [
      {
        id: "1",
        detail: "Last stocktake Fri 30 Oct",
        title: "Warehouse",
        selected: true,
        divider: false,
      },
      {
        id: "2",
        detail: "Stocktake not finished",
        title: "Van 1",
        selected: false,
        divider: true,
      },
      {
        id: "3",
        detail: "Last stocktake Fri 27 Nov",
        title: "Van 2",
        selected: false,
        divider: true,
      },
      {
        id: "4",
        detail: "Last stocktake Fri 4 Dec",
        title: "Van 3",
        selected: false,
        divider: true,
      },
    ],
    name: "Pat Marsh",
  },
  /** Frame 127329. */
  none: {
    count: "1",
    detail: "Started Fri 4 Dec, 3:40 pm by Pat Marsh",
    status: "11 of 16 parts counted",
    title: "Van 1",
    count2: "3",
    itemRows: [
      {
        id: "1",
        detail: "Counted Fri 4 Dec by Pat Marsh",
        status: "2 differences",
        title: "Van 3",
        divider: false,
      },
      {
        id: "2",
        detail: "Counted Fri 27 Nov by Pat Marsh",
        status: "3 differences",
        title: "Van 2",
        divider: true,
      },
      {
        id: "3",
        detail: "Counted Fri 30 Oct by Pat Marsh and Dan Marsh",
        status: "No differences",
        title: "Warehouse",
        divider: true,
      },
    ],
    optionRows: [
      {
        id: "1",
        detail: "Last stocktake Fri 30 Oct",
        title: "Warehouse",
        selected: true,
        divider: false,
      },
      {
        id: "2",
        detail: "Stocktake not finished",
        title: "Van 1",
        selected: false,
        divider: true,
      },
      {
        id: "3",
        detail: "Last stocktake Fri 27 Nov",
        title: "Van 2",
        selected: false,
        divider: true,
      },
      {
        id: "4",
        detail: "Last stocktake Fri 4 Dec",
        title: "Van 3",
        selected: false,
        divider: true,
      },
    ],
    name: "Pat Marsh",
    none: true,
    titleAction: {
      label: "New stocktake",
    },
  },
  /** Frame 126253. */
  newStocktake: {
    count: "1",
    detail: "Started Fri 4 Dec, 3:40 pm by Pat Marsh",
    status: "11 of 16 parts counted",
    title: "Van 1",
    count2: "3",
    itemRows: [
      {
        id: "1",
        detail: "Counted Fri 4 Dec by Pat Marsh",
        status: "2 differences",
        title: "Van 3",
        divider: false,
      },
      {
        id: "2",
        detail: "Counted Fri 27 Nov by Pat Marsh",
        status: "3 differences",
        title: "Van 2",
        divider: true,
      },
      {
        id: "3",
        detail: "Counted Fri 30 Oct by Pat Marsh and Dan Marsh",
        status: "No differences",
        title: "Warehouse",
        divider: true,
      },
    ],
    optionRows: [
      {
        id: "1",
        detail: "Last stocktake Fri 30 Oct",
        title: "Warehouse",
        selected: true,
        divider: false,
      },
      {
        id: "2",
        detail: "Stocktake not finished",
        title: "Van 1",
        selected: false,
        divider: true,
      },
      {
        id: "3",
        detail: "Last stocktake Fri 27 Nov",
        title: "Van 2",
        selected: false,
        divider: true,
      },
      {
        id: "4",
        detail: "Last stocktake Fri 4 Dec",
        title: "Van 3",
        selected: false,
        divider: true,
      },
    ],
    name: "Pat Marsh",
    newStocktake: true,
  },
} satisfies Record<string, Partial<StocktakesViewProps>>;
