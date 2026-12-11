// The sample data of VisitsEmailedView's frames (design/apps/trade.figcraft#38263), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { VisitsEmailedViewProps } from "./visits-emailed.tsx";

export const fixture = {
  /** Frame 38263. */
  main: {
    pageCount: "7",
    detail: "0418 555 902 · 2/9 Livingstone Road, Petersham",
    name: "Mohammed Aziz",
    note: "Gas cooktop burner won't light",
    workOrderNumber: "Belle & Hart BH‑11893",
    meta: "Fri 4 Dec, 10:12 am · Delivered",
    text: "Hi Mohammed, it's Jo from Marsh Plumbing & Gas. Belle & Hart Real Estate asked us to fix your gas cooktop. Can we come Mon 7 Dec between 10 am and 12 pm?",
    timelineEntries: [
      {
        id: "1",
        meta: "Jo Marsh · Mon 7 Dec, 9:05 am",
        what: "Called 0418 555 902, no answer",
        hasBody: false,
      },
      {
        id: "2",
        body: "Hi Tom, we can't reach Mohammed Aziz about the gas cooktop at 2/9 Livingstone Road, Petersham. We texted Mohammed on Fri 4 Dec at 10:12 am and called on Mon 7 Dec at 9:05 am, with no answer. Could you ask Mohammed to ring us on 02 9555 0142, or send us another number or a time we can get in? The job is on hold until we hear from you.",
        meta: "Jo Marsh · Today, 11:20 am",
        what: "Emailed Tom Petrakis at Belle & Hart Real Estate",
        hasBody: true,
      },
    ],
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
    count3: 2,
    workRows4: [
      {
        id: "1",
        fact3: "Tom Petrakis emailed today",
        line: "2/9 Livingstone Road, Petersham · Gas cooktop burner won't light",
        title: "Mohammed Aziz",
      },
    ],
    count4: 1,
  },
} satisfies Record<string, Partial<VisitsEmailedViewProps>>;
