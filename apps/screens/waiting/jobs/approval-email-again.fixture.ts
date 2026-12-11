// The sample data of ApprovalEmailAgainView's frames (design/apps/trade.figcraft#32705), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { ApprovalEmailAgainViewProps } from "./approval-email-again.tsx";

export const fixture = {
  /** Frame 32705. */
  main: {
    detail: "2026-12-04",
    detail2: "2026-12-04",
    detail3: "Mon, Sam",
    detail4: "Asked Mon and today",
    cost: 184000,
    currency: "AUD",
    diff: 134000,
    limit: 50000,
    person: "Marcus Reid",
    when: "2026-12-07T14:15:00+11:00",
    timeZone: "Australia/Sydney",
    again: "today, 9:10 am",
    timelineEntries: [
      {
        id: "1",
        body: "Hi Marcus, the hot water unit at 6/30 Stanmore Road is rusted through at the base and can't be repaired. A new 250 L electric unit with a tempering valve, fitted, is $1,840.00 including GST. Photos attached. OK to go ahead?",
        meta: "Jo Marsh · Mon 7 Dec, 2:15 pm · with Sam's 4 photos",
        what: "Emailed Marcus Reid to approve $1,840.00, over the $500 limit",
      },
      {
        id: "2",
        body: "Hi Marcus, following up on the hot water unit at 6/30 Stanmore Road. Lucy Fraser has had no hot water since Thursday. A new 250 L electric unit with a tempering valve, fitted, is $1,840.00 including GST against the $500 limit. We can fit it tomorrow if it is approved today. OK to go ahead?",
        meta: "Jo Marsh · Today, 9:10 am · with Sam's 4 photos",
        what: "Emailed Marcus Reid again about the $1,840.00",
      },
    ],
    label: "From Marcus Reid, Fri 4 Dec",
    fromPropertyManager: "No hot water at 6/30 Stanmore Rd since Thursday. Please attend.",
    label2: "What Sam found, Mon 7 Dec",
    whatTechnicianFound:
      "Unit rusted through at the base, about 14 years old. Not worth repairing. A new 250 L electric unit with a tempering valve, fitted, is $1,840.00 including GST.",
    workRows: [
      {
        id: "1",
        fact1: "Looked and quoted",
        fact2: "45 min",
        fact3: "4 photos",
        line: "Sam Okafor · Van 1",
        title: "Mon 7 Dec, 10:30 to 11:15 am",
      },
    ],
    count: 1,
    workRows2: [
      {
        id: "1",
        fact3: "Work not done yet",
        line: "Photos and notes to Marcus Reid",
        title: "Job report",
        divider: false,
      },
      {
        id: "2",
        fact3: "Job report not sent yet",
        line: "To Helen Zhou, care of Inner West Property Co",
        title: "Invoice",
        divider: true,
      },
    ],
    count2: 3,
    detail5: "Newtown · 02 9555 0170",
    name: "Inner West Property Co",
    note: "4 open work orders · pays in about 21 days",
    detail6: "0411 555 207",
    name2: "Marcus Reid",
    detail7: "0439 555 410",
    name3: "Lucy Fraser",
    note2: "Works from home. Text first.",
    detail8: "Pays through Inner West Property Co",
    name4: "Helen Zhou",
    note3: "Also owns 17 Albermarle Street, Newtown",
    detail9: "Unit in the laundry cupboard. Visitor parking at the rear.",
    name5: "6/30 Stanmore Road, Stanmore",
    note4: "2 earlier jobs here",
    subtitle: "6/30 Stanmore Road, Stanmore · Inner West WO‑48177",
    title4: "Hot water unit past repair, replace",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: true,
        hasCount: false,
      },
      {
        id: "2",
        countValue: "1",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "1",
      },
      {
        id: "3",
        label: "Job report",
        active: false,
        hasCount: false,
      },
      {
        id: "4",
        label: "Invoice",
        active: false,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
  },
} satisfies Record<string, Partial<ApprovalEmailAgainViewProps>>;
