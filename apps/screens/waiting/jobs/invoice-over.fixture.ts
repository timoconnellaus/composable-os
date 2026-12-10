// The sample data of InvoiceOverView's frames (design/apps/trade.figcraft#60649), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { InvoiceOverViewProps } from "./invoice-over.tsx";

export const fixture = {
  /** Frame 60649. */
  main: {
    subtitle: "6/30 Stanmore Road, Stanmore · Inner West WO‑48177",
    title: "Hot water unit past repair, replace",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: false,
        hasCount: false,
      },
      {
        id: "2",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "2",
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
        active: true,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
    emailTo: "accounts@innerwest.example, copy to Marcus Reid",
    from: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "INV‑1046 · 10 December 2026",
    title2: "Tax invoice",
    billTo: "Helen Zhou\nc/- Inner West Property Co\n215 King Street\nNewtown NSW 2042",
    agencysWorkOrder: "WO‑48177\nMarcus Reid",
    property: "6/30 Stanmore Road\nStanmore",
    workDone: "Wed 9 Dec 2026\nSam Okafor\nHot water unit replaced",
    currency: "AUD",
    moneyLines: [
      {
        id: "1",
        amount: 109000,
        detail: "1 at $1,090.00",
        what: "Electric hot water unit 250 L",
        kind: "line",
      },
      {
        id: "2",
        amount: 14500,
        detail: "1 at $145.00",
        what: "Tempering valve 15 mm",
        kind: "line",
      },
      {
        id: "3",
        amount: 6000,
        detail: "1 at $60.00, the old one had failed",
        what: "Pressure limiting valve 500 kPa",
        kind: "line",
      },
      {
        id: "4",
        amount: 33000,
        detail: "3 hours at $110.00 an hour",
        what: "Labour, plumber",
        kind: "line",
      },
      {
        id: "5",
        amount: 10773,
        detail: "1 at $107.73",
        what: "Old unit taken away",
        kind: "line",
      },
      {
        id: "6",
        amount: 173273,
        what: "Subtotal",
        kind: "subtotal",
      },
      {
        id: "7",
        amount: 17327,
        what: "GST 10%",
        kind: "subtotal",
      },
      {
        id: "8",
        amount: 190600,
        what: "Total, including GST",
        kind: "total",
      },
    ],
    paperTexts: [
      {
        id: "1",
        text: "Marcus Reid approved $1,840.00 on 8 December 2026, over the $500 limit on WO‑48177.",
        kind: "body",
      },
      {
        id: "2",
        text: "Due 9 January 2027, 30 days from the invoice date. Pay by bank transfer to Marsh Plumbing & Gas, BSB 062 000, account 1234 5678, quoting INV‑1046.",
        kind: "muted",
      },
    ],
    timelineEntries: [
      {
        id: "1",
        meta: "Marcus Reid, by email · Tue 8 Dec, 9:40 am",
        what: "Marcus Reid approved $1,840.00, over the $500 limit",
      },
      {
        id: "2",
        meta: "Sam Okafor · Wed 9 Dec, 12:25 pm · 6 photos",
        what: "Sam Okafor fitted the new unit and a pressure limiting valve",
      },
    ],
  },
  /** Frame 61021. */
  approved: {
    subtitle: "6/30 Stanmore Road, Stanmore · Inner West WO‑48177",
    title: "Hot water unit past repair, replace",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: false,
        hasCount: false,
      },
      {
        id: "2",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "2",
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
        active: true,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
    timelineEntries: [
      {
        id: "1",
        meta: "Marcus Reid, by email · Tue 8 Dec, 9:40 am",
        what: "Marcus Reid approved $1,840.00, over the $500 limit",
      },
      {
        id: "2",
        meta: "Sam Okafor · Wed 9 Dec, 12:25 pm · 6 photos",
        what: "Sam Okafor fitted the new unit and a pressure limiting valve",
      },
    ],
    from: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "INV‑1046 · 10 December 2026",
    title2: "Tax invoice",
    billTo: "Helen Zhou\nc/- Inner West Property Co\n215 King Street\nNewtown NSW 2042",
    agencysWorkOrder: "WO‑48177\nMarcus Reid",
    property: "6/30 Stanmore Road\nStanmore",
    workDone: "Wed 9 Dec 2026\nSam Okafor\nHot water unit replaced",
    currency: "AUD",
    moneyLines: [
      {
        id: "1",
        amount: 109000,
        detail: "1 at $1,090.00",
        what: "Electric hot water unit 250 L",
        kind: "line",
      },
      {
        id: "2",
        amount: 14500,
        detail: "1 at $145.00",
        what: "Tempering valve 15 mm",
        kind: "line",
      },
      {
        id: "3",
        amount: 33000,
        detail: "3 hours at $110.00 an hour",
        what: "Labour, plumber",
        kind: "line",
      },
      {
        id: "4",
        amount: 10773,
        detail: "1 at $107.73",
        what: "Old unit taken away",
        kind: "line",
      },
      {
        id: "5",
        amount: 167273,
        what: "Subtotal",
        kind: "subtotal",
      },
      {
        id: "6",
        amount: 16727,
        what: "GST 10%",
        kind: "subtotal",
      },
      {
        id: "7",
        amount: 184000,
        what: "Total, including GST",
        kind: "total",
      },
    ],
    emailTo: "accounts@innerwest.example, copy to Marcus Reid",
    paperTexts: [
      {
        id: "1",
        text: "Marcus Reid approved $1,840.00 on 8 December 2026, over the $500 limit on WO‑48177.",
        kind: "body",
      },
      {
        id: "2",
        text: "Due 9 January 2027, 30 days from the invoice date. Pay by bank transfer to Marsh Plumbing & Gas, BSB 062 000, account 1234 5678, quoting INV‑1046.",
        kind: "muted",
      },
    ],
    approved: true,
  },
} satisfies Record<string, Partial<InvoiceOverViewProps>>;
