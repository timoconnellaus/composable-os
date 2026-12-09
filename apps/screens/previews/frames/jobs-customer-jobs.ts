// The sample data of CustomerJobsView's frames (design/apps/trade.figcraft#217821), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { CustomerJobsViewProps } from "../../../../packs/jobs/blocks/jobs-work-orders/customer-jobs-view.tsx";

export const fixture = {
  /** Frame 217821. */
  main: {
    workRows: [
      {
        id: "1",
        fact1: "Rang Mon 4:55 pm",
        fact3: "To ring back and book",
        line: "22 Frederick Street, Ashfield",
        name: "Karen Whitfield",
        title: "Replace the kitchen tap",
      },
    ],
    count: 1,
    workRows2: [
      {
        id: "1",
        fact1: "Visit Wed 9 Dec, before 7 am",
        fact3: "Sam Okafor, Van 1",
        line: "301 King Street, Newtown",
        name: "Leo Marchetti, Corner Bakehouse",
        title: "No hot water at the kitchen sink",
      },
    ],
    count2: 1,
    workRows3: [
      {
        id: "1",
        fact1: "Work done Mon by Priya",
        fact3: "$412.50, invoice ready",
        line: "14 Gordon Street, Petersham",
        name: "Tom Nair",
        title: "Kitchen sink mixer replaced",
        divider: false,
      },
      {
        id: "2",
        fact1: "Work done Mon by Sam",
        fact3: "$198.00, invoice ready",
        line: "7 Renwick Street, Marrickville",
        name: "Wendy Liu",
        title: "Gas heater serviced",
        divider: true,
      },
    ],
    count3: 2,
  },
  /** Frame 218361. */
  mainPhone: {
    workRows: [
      {
        id: "1",
        fact1: "Rang Mon 4:55 pm",
        fact3: "To ring back and book",
        line: "22 Frederick Street, Ashfield",
        name: "Karen Whitfield",
        title: "Replace the kitchen tap",
      },
    ],
    count: 1,
    workRows2: [
      {
        id: "1",
        fact1: "Visit Wed 9 Dec, before 7 am",
        fact3: "Sam Okafor, Van 1",
        line: "301 King Street, Newtown",
        name: "Leo Marchetti, Corner Bakehouse",
        title: "No hot water at the kitchen sink",
      },
    ],
    count2: 1,
    workRows3: [
      {
        id: "1",
        fact1: "Work done Mon by Priya",
        fact3: "$412.50, invoice ready",
        line: "14 Gordon Street, Petersham",
        name: "Tom Nair",
        title: "Kitchen sink mixer replaced",
        divider: false,
      },
      {
        id: "2",
        fact1: "Work done Mon by Sam",
        fact3: "$198.00, invoice ready",
        line: "7 Renwick Street, Marrickville",
        name: "Wendy Liu",
        title: "Gas heater serviced",
        divider: true,
      },
    ],
    count3: 2,
  },
} satisfies Record<string, Partial<CustomerJobsViewProps>>;
