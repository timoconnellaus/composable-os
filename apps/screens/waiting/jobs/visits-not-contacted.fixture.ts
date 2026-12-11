// The sample data of VisitsNotContactedView's frames (design/apps/trade.figcraft#36812), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { VisitsNotContactedViewProps } from "./visits-not-contacted.tsx";

export const fixture = {
  /** Frame 36812. */
  main: {
    pageCount: "8",
    detail: "0412 555 018 · 3/41 Wardell Road, Dulwich Hill",
    name: "Amy Tran",
    note: "Toilet cistern runs constantly",
    workOrderNumber: "Cooks River M‑2291",
    timeToOffer: "Wed 9 Dec, 8 to 10 am",
    person: "Dale",
    suburb: "Dulwich Hill",
    secondTimeToOffer: "Thu 10 Dec, 12 to 2 pm",
    person2: "Priya",
    suburb2: "Marrickville",
    time: 12,
    name2: "Amy Tran",
    text: "Hi Amy, it's Jo from Marsh Plumbing & Gas. Cooks River Realty asked us to fix your toilet cistern. Can we come Wed 9 Dec between 8 and 10 am, or Thu 10 Dec between 12 and 2 pm?",
    to: "Amy Tran, 0412 555 018",
    workRows: [
      {
        id: "1",
        fact3: "Order received 8:12 am",
        line: "17 Albermarle Street, Newtown · Hot water system leaking at the base",
        title: "Jack Morrison",
        state: "default",
        divider: false,
      },
      {
        id: "2",
        fact3: "Order received 7:48 am",
        line: "3/41 Wardell Road, Dulwich Hill · Toilet cistern runs constantly",
        title: "Amy Tran",
        state: "open",
        divider: true,
      },
      {
        id: "3",
        fact3: "Order received Mon 4:40 pm",
        line: "88 Marion Street, Leichhardt · Kitchen mixer tap dripping",
        title: "Chloe Davies",
        state: "default",
        divider: true,
      },
      {
        id: "4",
        fact3: "Rang us Mon 4:55 pm",
        line: "22 Frederick Street, Ashfield · Replace the kitchen tap",
        title: "Karen Whitfield",
        state: "default",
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
} satisfies Record<string, Partial<VisitsNotContactedViewProps>>;
