// The sample data of WorkOrderFromEmailView's frames (design/apps/trade.figcraft#15904), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { WorkOrderFromEmailViewProps } from "./work-order-from-email.tsx";

export const fixture = {
  /** Frame 15904. */
  main: {
    workRows: [
      {
        id: "1",
        fact1: "Inner West WO‑48213",
        fact2: "Limit $500",
        fact3: "Order emailed today 8:12 am",
        line: "17 Albermarle Street, Newtown",
        name: "Jack Morrison",
        title: "Hot water system leaking at the base",
        state: "open",
        divider: false,
      },
      {
        id: "2",
        fact1: "Cooks River M‑2291",
        fact2: "Limit $350",
        fact3: "Order emailed today 7:48 am",
        line: "3/41 Wardell Road, Dulwich Hill",
        name: "Amy Tran",
        title: "Toilet cistern runs constantly",
        state: "default",
        divider: true,
      },
      {
        id: "3",
        fact1: "Belle & Hart BH‑11907",
        fact2: "Limit $300",
        fact3: "Order typed in Mon 4:40 pm",
        line: "88 Marion Street, Leichhardt",
        name: "Chloe Davies",
        title: "Kitchen mixer tap dripping",
        state: "default",
        divider: true,
      },
    ],
    count: "Order received",
    workRows2: [
      {
        id: "1",
        attention: "Tenant not answering",
        fact1: "Belle & Hart BH‑11893",
        fact2: "Limit $450",
        fact3: "Tenant texted Fri, called Mon",
        line: "2/9 Livingstone Road, Petersham",
        name: "Mohammed Aziz",
        title: "Gas cooktop burner won't light",
        divider: false,
        hasAttention: true,
      },
      {
        id: "2",
        fact1: "Inner West WO‑48190",
        fact2: "Limit $400",
        fact3: "Tenant texted Mon 3:10 pm",
        line: "5/212 Enmore Road, Enmore",
        name: "Sofia Rossi",
        title: "Blocked shower drain",
        divider: true,
        hasAttention: false,
      },
    ],
    count2: 2,
    workRows3: [
      {
        id: "1",
        fact1: "Cooks River M‑2284",
        fact2: "Limit $300",
        fact3: "Tenant agreed Thu 12 to 2 pm",
        line: "104 Illawarra Road, Marrickville",
        name: "Grace O'Neill",
        title: "Leak under the bathroom vanity",
      },
    ],
    count3: 1,
    workRows4: [
      {
        id: "1",
        attention: "Approval asked 4 days ago",
        fact1: "Cooks River M‑2279",
        fact2: "Limit $350",
        fact3: "$620.00 quoted, agency asked Fri",
        line: "12 Constitution Road, Dulwich Hill",
        name: "Daniel Kim",
        title: "Burst flexi hose, vanity water damaged",
        divider: false,
        hasAttention: true,
      },
      {
        id: "2",
        fact1: "Inner West WO‑48177",
        fact2: "Limit $500",
        fact3: "$1,840.00 quoted, agency asked Mon",
        line: "6/30 Stanmore Road, Stanmore",
        name: "Lucy Fraser",
        title: "Hot water unit past repair, replace",
        divider: true,
        hasAttention: false,
      },
    ],
    count4: 2,
    workRows5: [
      {
        id: "1",
        fact1: "Belle & Hart BH‑11885",
        fact2: "Limit $300",
        fact3: "Visit Wed 9 Dec, 8 to 10 am · Sam",
        line: "88 Marion Street, Leichhardt",
        name: "Chloe Davies",
        title: "Blocked kitchen sink",
        divider: false,
      },
      {
        id: "2",
        fact1: "Cooks River M‑2270",
        fact2: "Limit $250",
        fact3: "Visit Thu 10 Dec, 12 to 2 pm · Priya",
        line: "104 Illawarra Road, Marrickville",
        name: "Grace O'Neill",
        title: "Replace shower head and arm",
        divider: true,
      },
    ],
    count5: 2,
    workRows6: [
      {
        id: "1",
        fact1: "Cooks River M‑2266",
        fact2: "Limit $250",
        fact3: "Work done Mon by Dale · $185.00",
        line: "3/41 Wardell Road, Dulwich Hill",
        name: "Amy Tran",
        title: "Garden tap leaking at the wall",
        divider: false,
      },
      {
        id: "2",
        fact1: "Inner West WO‑48152",
        fact2: "Limit $300",
        fact3: "Job report sent Fri · $214.50",
        line: "17 Albermarle Street, Newtown",
        name: "Jack Morrison",
        title: "Running toilet, inlet valve replaced",
        divider: true,
      },
    ],
    count6: 2,
    description: "Emailed by Inner West Property Co, today 8:12 am",
    fields3: [
      {
        id: "1",
        fields: [
          {
            id: "1",
          },
          {
            id: "2",
          },
        ],
        hasDescription: false,
      },
      {
        id: "2",
        fields: [
          {
            id: "3",
          },
          {
            id: "4",
          },
        ],
        hasDescription: true,
      },
    ],
  },
} satisfies Record<string, Partial<WorkOrderFromEmailViewProps>>;
