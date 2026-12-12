// The sample data of VisitsTextedView's frames (design/apps/trade.figcraft#37303), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { VisitsTextedViewProps } from "./visits-texted.tsx";

export const fixture = {
  /** Frame 37303. */
  main: {
    pageCount: "8",
    detail: "0431 555 290 · 5/212 Enmore Road, Enmore",
    name: "Sofia Rossi",
    note: "Blocked shower drain",
    workOrderNumber: "Inner West WO‑48190",
    meta: "Mon 7 Dec, 3:10 pm · Delivered",
    text: "Hi Sofia, it's Jo from Marsh Plumbing & Gas. Inner West Property Co asked us to clear your blocked shower drain. Can we come Wed 9 Dec between 2 and 4 pm?",
    name2: "Sofia Rossi",
    text2:
      "Hi Sofia, Jo from Marsh Plumbing & Gas again about your shower drain. Wed 9 Dec between 2 and 4 pm is still free, or we can come Fri 11 Dec between 8 and 10 am. Which suits?",
    name3: "Sofia Rossi",
    phone: "0431 555 290",
    workRows: [
      {
        id: "1",
        fact3: "Order received 8:12 am",
        line: "17 Albermarle Street, Newtown · Hot water system leaking at the base",
        title: "Jack Morrison",
        divider: false,
      },
      {
        id: "2",
        fact3: "Order received 7:48 am",
        line: "3/41 Wardell Road, Dulwich Hill · Toilet cistern runs constantly",
        title: "Amy Tran",
        divider: true,
      },
      {
        id: "3",
        fact3: "Order received Mon 4:40 pm",
        line: "88 Marion Street, Leichhardt · Kitchen mixer tap dripping",
        title: "Chloe Davies",
        divider: true,
      },
      {
        id: "4",
        fact3: "Rang us Mon 4:55 pm",
        line: "22 Frederick Street, Ashfield · Replace the kitchen tap",
        title: "Karen Whitfield",
        divider: true,
      },
    ],
    count: 4,
    workRows2: [
      {
        id: "1",
        fact3: "Texted Mon 3:10 pm",
        line: "5/212 Enmore Road, Enmore · Blocked shower drain",
        title: "Sofia Rossi",
      },
    ],
    count2: 1,
    workRows3: [
      {
        id: "1",
        fact3: "Texted Fri, called Mon",
        line: "2/9 Livingstone Road, Petersham · Gas cooktop burner won't light",
        title: "Mohammed Aziz",
      },
    ],
    count3: 1,
    workRows4: [
      {
        id: "1",
        fact3: "Agreed Thu 10 Dec, 12 to 2 pm",
        line: "104 Illawarra Road, Marrickville · Leak under the bathroom vanity",
        title: "Grace O'Neill",
        divider: false,
      },
      {
        id: "2",
        fact3: "Agreed Wed 9 Dec, before 7 am",
        line: "301 King Street, Newtown · No hot water at the kitchen sink",
        title: "Leo Marchetti, Corner Bakehouse",
        divider: true,
      },
    ],
    count4: 2,
  },
} satisfies Record<string, Partial<VisitsTextedViewProps>>;
