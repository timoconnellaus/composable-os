// The sample data of WorkOrderOverLimitView's frames (design/apps/trade.figcraft#31218), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { WorkOrderOverLimitViewProps } from "./work-order-over-limit.tsx";

export const fixture = {
  /** Frame 31218. */
  main: {
    subtitle: "Waiting on agency · 6/30 Stanmore Road, Stanmore · Inner West WO‑48177",
    title: "Hot water unit past repair, replace",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: true,
        hasCount: false,
      },
      {
        id: "2",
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
    label6: "From Marcus Reid, Fri 4 Dec",
    fromPropertyManager: "No hot water at 6/30 Stanmore Rd since Thursday. Please attend.",
    label7: "What Sam found, Mon 7 Dec",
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
    count2: "Job report and invoice",
    detail: "2026-12-04",
    name: "Lucy Fraser",
    note: "Works from home. Text first.",
    detail2: "2026-12-04",
    name2: "Helen Zhou",
    note2: "Also owns 17 Albermarle Street, Newtown",
    detail3: "Mon, Sam",
    name3: "6/30 Stanmore Road, Stanmore",
    note3: "2 earlier jobs here",
    detail4: "Asked Mon",
    label: "From Marcus Reid, Fri 4 Dec",
    label2: "What Sam found, Mon 7 Dec",
    detail5: "0439 555 410",
    detail6: "Pays through Inner West Property Co",
    detail7: "Unit in the laundry cupboard. Visitor parking at the rear.",
  },
  /** Frame 31769. */
  mainPhone: {
    detail: "0439 555 410",
    detail2: "Pays through Inner West Property Co",
    detail3: "Unit in the laundry cupboard. Visitor parking at the rear.",
    detail4: "Asked Mon",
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
    count2: "Job report and invoice",
    detail5: "0439 555 410",
    name: "Lucy Fraser",
    note: "Works from home. Text first.",
    detail6: "Pays through Inner West Property Co",
    name2: "Helen Zhou",
    note2: "Also owns 17 Albermarle Street, Newtown",
    detail7: "Unit in the laundry cupboard. Visitor parking at the rear.",
    name3: "6/30 Stanmore Road, Stanmore",
    note3: "2 earlier jobs here",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: true,
        hasCount: false,
      },
      {
        id: "2",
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
    subtitle: "Waiting on agency · 6/30 Stanmore Road, Stanmore · Inner West WO‑48177",
    title: "Hot water unit past repair, replace",
    label6: "From Marcus Reid, Fri 4 Dec",
    label7: "What Sam found, Mon 7 Dec",
  },
} satisfies Record<string, Partial<WorkOrderOverLimitViewProps>>;
