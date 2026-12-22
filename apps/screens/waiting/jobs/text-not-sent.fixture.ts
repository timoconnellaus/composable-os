// The sample data of TextNotSentView's frames (design/apps/trade.figcraft#75941), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { TextNotSentViewProps } from "./text-not-sent.tsx";

export const fixture = {
  /** Frame 75941. */
  main: {
    pageCount: "7",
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
        fact3: "Agreed Wed 9 Dec, before 7 am",
        line: "301 King Street, Newtown · No hot water at the kitchen sink",
        title: "Leo Marchetti, Corner Bakehouse",
      },
    ],
    count4: 1,
    title8: "Leak under the bathroom vanity",
    description:
      "104 Illawarra Road, Marrickville · Cooks River M‑2284 · booked Thu 10 Dec, 12 to 2 pm, Priya, with M‑2270",
    phone: "0447 555 126",
    time: "2026-12-08T09:14:00+11:00",
    timeZone: "Australia/Sydney",
    person: "Nadia Haddad",
    name: "Grace O'Neill",
    how: "Tenant · text to 0447 555 126, not delivered",
    who: "Grace O'Neill",
    words:
      "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
  },
} satisfies Record<string, Partial<TextNotSentViewProps>>;
