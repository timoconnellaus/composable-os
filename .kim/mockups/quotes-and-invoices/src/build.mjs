#!/usr/bin/env node
// Writes the quote and invoice mockups (the plan: .kim/plans/2026-12-22-quote-and-invoice-screens.md).
// Each page is one responsive document, checked at 1280 and 390 wide, in the Tradies theme and the
// app's real shell, with the people and jobs the other Tradies mockups use.
//
//   node .kim/mockups/quotes-and-invoices/src/build.mjs
//
// These are mockups for the owner to agree, not screens: nothing here is imported by the app.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  actions,
  badge,
  button,
  card,
  checkbox,
  esc,
  fact,
  field,
  group,
  htmlPage,
  iconButton,
  icons,
  input,
  pageHeader,
  recordHeader,
  recordTabs,
  select,
  sheet,
  sideCard,
  staffPage,
  stats,
  sums,
  textarea,
  timeline,
} from "./parts.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..");

// --- The business and its documents ---------------------------------------------------------

const MARSH = {
  from: "Marsh Plumbing & Gas",
  fromLines:
    "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
};
const BANK = "bank transfer to Marsh Plumbing & Gas, BSB 062 000, account 1234 5678";

const hotWaterQuote = sheet({
  ...MARSH,
  kind: "Quote",
  under: "Draft · 8 December 2026",
  pairs: [
    [
      ["Quote for", "Marcus Bell\n9 Holden Street\nAshfield NSW 2131"],
      ["Valid until", "22 December 2026"],
    ],
    [
      ["Site", "9 Holden Street\nAshfield"],
      ["Work", "Replace the hot water unit"],
    ],
  ],
  lines: [
    ["315 L electric hot water unit, supplied", "1 at $1,480.00", "$1,480.00"],
    ["Tempering valve and fittings", "1 at $165.00", "$165.00"],
    ["Labour, plumber and apprentice", "3 hours at $150.00 an hour", "$450.00"],
    ["Old unit removed and taken away", "1 at $180.00", "$180.00"],
  ],
  totals: [
    ["Subtotal", "$2,275.00"],
    ["GST 10%", "$227.50"],
    ["Total, including GST", "$2,502.50", "strong"],
    ["30% deposit when you accept", "$750.75"],
  ],
  closing:
    "The price includes taking the old unit away. Power to the unit must be off on the day.",
});

const bathroomQuote = (under) =>
  sheet({
    ...MARSH,
    kind: "Quote",
    under,
    pairs: [
      [
        ["Quote for", "Grace Tan\n18 Liberty Street\nStanmore NSW 2048"],
        ["Valid until", "16 December 2026"],
      ],
      [
        ["Site", "18 Liberty Street\nStanmore"],
        ["Work", "Plumbing for the main bathroom renovation"],
      ],
    ],
    lines: [
      ["Old bath, vanity and toilet taken out", "1 at $880.00", "$880.00"],
      ["Rough-in for the shower, vanity and toilet", "1 at $2,350.00", "$2,350.00"],
      ["Fit-off: shower mixer and rail, vanity taps, toilet suite", "1 at $1,620.00", "$1,620.00"],
      ["Floor waste and puddle flange", "2 at $95.00", "$190.00"],
      ["Labour, plumber", "8 hours at $110.00 an hour", "$880.00"],
      ["Compliance certificate", "1 at $280.00", "$280.00"],
    ],
    totals: [
      ["Subtotal", "$6,200.00"],
      ["GST 10%", "$620.00"],
      ["Total, including GST", "$6,820.00", "strong"],
      ["30% deposit when you accept", "$2,046.00"],
    ],
    closing:
      "Tiling and waterproofing are by your builder. We need two days in the house, a week apart.",
  });

const TRAP_LINES = [
  ["1,000 L grease trap, supplied", "1 at $2,150.00", "$2,150.00"],
  ["Old trap removed and taken away", "1 at $320.00", "$320.00"],
  ["Waste line, 50 mm PVC", "6 m at $45.00 a metre", "$270.00"],
  ["Labour, plumber and apprentice", "8 hours at $150.00 an hour", "$1,200.00"],
];
const TRAP_VARIATION = ["Variation: 2 m more waste line to reach the new trap", "2 m at $45.00 a metre", "$90.00"];
const BAKEHOUSE = "Corner Bakehouse\nLeo Marchetti\n301 King Street\nNewtown NSW 2042\nABN 44 613 208 771";

const trapQuote = sheet({
  ...MARSH,
  kind: "Quote",
  under: "Q‑0038 · 23 November 2026",
  pairs: [
    [
      ["Quote for", BAKEHOUSE],
      ["Valid until", "7 December 2026"],
    ],
    [
      ["Site", "301 King Street\nNewtown"],
      ["Work", "Replace the grease trap and waste line"],
    ],
  ],
  lines: TRAP_LINES,
  totals: [
    ["Subtotal", "$3,940.00"],
    ["GST 10%", "$394.00"],
    ["Total, including GST", "$4,334.00", "strong"],
    ["30% deposit when you accept", "$1,300.20"],
  ],
  closing: "The kitchen's water is off from 6 am to about 2 pm on the first day.",
});

const trapInvoice = (under, closing) =>
  sheet({
    ...MARSH,
    kind: "Tax invoice",
    under,
    pairs: [
      [
        ["Bill to", BAKEHOUSE],
        ["Quote", "Q‑0038\nAccepted 25 November 2026"],
      ],
      [
        ["Site", "301 King Street\nNewtown"],
        ["Work done", "Thu 3 and Fri 4 Dec 2026\nSam Okafor\nGrease trap and waste line replaced"],
      ],
    ],
    lines: [...TRAP_LINES, TRAP_VARIATION],
    totals: [
      ["Subtotal", "$4,030.00"],
      ["GST 10%", "$403.00"],
      ["Total, including GST", "$4,433.00"],
      ["Less deposit paid on INV‑1036", "−$1,300.20"],
      ["Amount due", "$3,132.80", "strong"],
    ],
    closing,
  });

// --- Page pieces ----------------------------------------------------------------------------

const QUOTE_TABS = ["To send", "Sent", "Accepted", "Not accepted"];
const INVOICE_TABS = ["To send", "Unpaid", "Paid"];
const newQuote = button("New quote", { variant: "default", icon: icons.plus });

/** A list with one row open beside it. On a phone `phone` says which of the two shows. */
const split = ({ list, detail, phone }) =>
  `<div class="qi-split"><div class="qi-list ${phone === "detail" ? "qi-hide-phone" : ""}">${list}</div><div class="qi-detail ${phone === "list" ? "qi-hide-phone" : ""}">${detail}</div></div>`;

/** On a phone an open row is its own page: the way back, its title and one line about it. */
const phoneHeader = (back, title, sub) => recordHeader({ back, title, sub, extra: "border-b border-border desk:hidden" });

// --- Quotes ---------------------------------------------------------------------------------

const quotesToSend = staffPage({
  area: "jobs",
  menu: "quotes",
  tabs: QUOTE_TABS,
  tab: "To send",
  body:
    pageHeader("Quotes to send", 2, newQuote) +
    split({
      phone: "list",
      list: group(
        "Quotes ready to send",
        [
          {
            title: "Replace the hot water unit",
            sub: "9 Holden Street, Ashfield · Marcus Bell",
            facts: ["$2,502.50, 30% deposit"],
            open: true,
          },
          {
            title: "Re-pipe the laundry in copper",
            sub: "5 Terrace Road, Dulwich Hill · Sofia Reyes",
            facts: ["$1,870.00, no deposit"],
          },
        ],
        { stacked: true },
      ),
      detail:
        fact("Email to", "marcus.bell@mail.example") +
        fact("Deposit", "$750.75, which is 30% of the total. Marcus is asked for it on accepting.") +
        hotWaterQuote +
        actions(button("Change the quote"), button("Send quote to Marcus Bell", { variant: "default" })),
    }),
});

const quoteSent = staffPage({
  area: "jobs",
  menu: "quotes",
  tabs: QUOTE_TABS,
  tab: "Sent",
  body:
    `<div class="phone:hidden self-stretch">${pageHeader("Sent quotes", 4, newQuote)}</div>` +
    phoneHeader(
      "Sent quotes",
      "Plumbing for the main bathroom renovation",
      "18 Liberty Street, Stanmore · Grace Tan",
    ) +
    split({
      phone: "detail",
      list:
        group(
          "Quotes that expire this week",
          [
            {
              title: "Replace the gas cooktop connection",
              warn: "Expires Fri 11 Dec",
              sub: "Q‑0040 · 77 Addison Road, Marrickville · Daniel Ferro",
              facts: ["$484.00, sent Fri 27 Nov"],
            },
          ],
          { stacked: true },
        ) +
        group(
          "Quotes with more than a week left",
          [
            {
              title: "Plumbing for the main bathroom renovation",
              sub: "Q‑0042 · 18 Liberty Street, Stanmore · Grace Tan",
              facts: ["$6,820.00, sent Wed 2 Dec"],
              open: true,
            },
            {
              title: "Clear and relay the stormwater drain",
              sub: "Q‑0043 · 3 Garners Avenue, Marrickville · Ahmed Rahimi",
              facts: ["$3,157.00, sent Mon 7 Dec"],
            },
            {
              title: "Fit a backflow valve",
              sub: "Q‑0044 · 301 King Street, Newtown · Corner Bakehouse",
              facts: ["$638.00, sent Mon 7 Dec"],
            },
          ],
          { stacked: true },
        ),
      detail:
        fact(
          "Q‑0042 to Grace Tan",
          "$6,820.00 · plumbing for the main bathroom renovation at 18 Liberty Street, Stanmore",
        ) +
        timeline([["Quote Q‑0042 emailed to Grace Tan", "Jo Marsh · Wed 2 Dec, 4:10 pm · valid until Wed 16 Dec"]]) +
        bathroomQuote("Q‑0042 · 2 December 2026") +
        actions(button("Withdraw the quote"), button("Change and send again")),
    }),
});

const quoteAccepted = staffPage({
  area: "jobs",
  menu: "quotes",
  tabs: QUOTE_TABS,
  tab: "Accepted",
  body:
    `<div class="phone:hidden self-stretch">${pageHeader("Accepted quotes", 3, newQuote)}</div>` +
    phoneHeader("Accepted quotes", "Replace the grease trap and waste line", "301 King Street, Newtown · Corner Bakehouse") +
    split({
      phone: "detail",
      list:
        group(
          "Deposits not paid",
          [
            {
              title: "Install a rainwater tank pump",
              sub: "Q‑0039 · 26 Ewart Street, Dulwich Hill · Ivy Chen",
              facts: ["$587.40 deposit, accepted Fri 4 Dec"],
            },
          ],
          { stacked: true },
        ) +
        group(
          "Visits to book",
          [
            {
              title: "Replace two toilet suites",
              sub: "Q‑0037 · 8 Juliett Street, Enmore · Noor Aziz",
              facts: ["$1,496.00, accepted Mon 7 Dec"],
            },
          ],
          { stacked: true },
        ) +
        group(
          "Final invoices to make",
          [
            {
              title: "Replace the grease trap and waste line",
              sub: "Q‑0038 · 301 King Street, Newtown · Corner Bakehouse",
              facts: ["$3,132.80 left to invoice"],
              open: true,
            },
          ],
          { stacked: true },
        ),
      detail:
        fact(
          "Q‑0038 to Corner Bakehouse",
          "$4,334.00 · replace the grease trap and waste line at 301 King Street, Newtown",
        ) +
        timeline([
          ["Quote Q‑0038 emailed to Leo Marchetti", "Jo Marsh · Mon 23 Nov, 11:40 am · valid until Mon 7 Dec"],
          ["Leo Marchetti accepted the quote", "Wed 25 Nov, 9:14 am · name typed on the quote's page"],
          ["Deposit invoice INV‑1036 sent to Leo Marchetti", "Wed 25 Nov, 9:14 am · $1,300.20, 30% of the quote"],
          ["Deposit paid by card", "Wed 25 Nov, 9:20 am · $1,300.20"],
          ["Leo Marchetti approved a variation", "Thu 3 Dec, 10:05 am · $99.00 for 2 m more waste line"],
          ["Work done", "Sam Okafor · Fri 4 Dec, 3:30 pm"],
        ]) +
        stats([
          ["Quoted", "$4,433.00", "With the $99.00 variation"],
          ["Invoiced", "$1,300.20", "Deposit, paid"],
          ["Left to invoice", "$3,132.80", "Final invoice not made"],
        ]) +
        trapQuote +
        actions(button("Open the job"), button("Make the final invoice", { variant: "default" })),
    }),
});

// --- The editor (a quote and an invoice share it) -------------------------------------------

const HEAD = ["Description", "Quantity", "Unit", "Unit price", "GST", "Amount", ""];
const cell = (label, control) => `<div class="qi-cell"><span class="qi-cell-label">${label}</span>${control}</div>`;

/** A line staff typed: every part of it can be changed. */
const typedLine = ([what, qty, unit, price, amount]) =>
  `<div class="qi-line">${cell("Description", input(what, { label: "Description" }))}${cell("Quantity", input(qty, { align: "text-right", label: "Quantity" }))}${cell("Unit", input(unit, { label: "Unit" }))}${cell("Unit price", input(price, { align: "text-right", label: "Unit price" }))}${cell("GST", select("10%", { label: "GST" }))}${cell("Amount", `<span class="qi-fixed qi-right">${amount}</span>`)}<button type="button" class="qi-remove" aria-label="Remove ${esc(what)}">${icons.x}</button></div>`;

/** A line the job wrote: read here, changed on the job, and taken off the invoice whole. */
const jobLine = ([what, qty, unit, price, amount]) =>
  `<div class="qi-line">${cell("Description", `<span class="qi-fixed">${esc(what)}</span><span class="qi-from">${icons.lock}From the job</span>`)}${cell("Quantity", `<span class="qi-fixed qi-right">${qty}</span>`)}${cell("Unit", `<span class="qi-fixed">${unit}</span>`)}${cell("Unit price", `<span class="qi-fixed qi-right">${price}</span>`)}${cell("GST", `<span class="qi-fixed qi-right">10%</span>`)}${cell("Amount", `<span class="qi-fixed qi-right">${amount}</span>`)}<button type="button" class="qi-remove" aria-label="Take ${esc(what)} off the invoice">${icons.x}</button></div>`;

const linesCard = (lines, totals) =>
  card(
    "",
    `<div class="flex flex-wrap gap-3 items-center self-stretch"><h2 class="min-w-0 flex-1 text-sm font-medium text-foreground">Lines</h2><div class="shrink-0">${select("Prices typed without GST", { label: "How prices are typed" })}</div></div><div class="qi-lines"><div class="qi-line qi-line-head">${HEAD.map((h) => `<span>${h}</span>`).join("")}</div>${lines}</div><div class="flex flex-wrap gap-2 items-center self-stretch">${button("Add from the price list", { icon: icons.plus })}${button("Add a line", { icon: icons.plus })}</div><div class="qi-sum">${sums(totals)}</div>`,
  );

const editor = ({ menu, tabs, tab, back, title, sub, customer, lines, totals, terms, note, save }) =>
  staffPage({
    area: "jobs",
    menu,
    tabs,
    tab,
    body:
      recordHeader({
        back,
        title,
        state: badge("Draft"),
        sub,
        actions: `<div class="qi-desk-only gap-2">${button("Cancel")}${button(save, { variant: "default" })}</div>`,
        extra: "border-b border-border",
      }) +
      `<div class="qi-stack">${customer}${linesCard(lines, totals)}<div class="qi-columns">${terms}${card("Note to the customer", textarea(note, "Note to the customer"))}</div><div class="qi-phone-only self-stretch">${actions(button("Cancel"), button(save, { variant: "default" }))}</div></div>`,
  });

const writeQuote = editor({
  menu: "quotes",
  tabs: QUOTE_TABS,
  tab: "To send",
  back: "Quotes to send",
  title: "Quote for Marcus Bell",
  sub: "Replace the hot water unit · 9 Holden Street, Ashfield",
  save: "Save quote",
  customer: card(
    "Customer and job",
    `<div class="qi-grid">${field("Customer", select("Marcus Bell"))}${field("Site", input("9 Holden Street, Ashfield NSW 2131"), { optional: true })}${field("Work", input("Replace the hot water unit"))}${field("Customer's reference", input("", { placeholder: "Their order or job number" }), { optional: true })}</div>`,
  ),
  lines: [
    ["315 L electric hot water unit, supplied", "1", "each", "$1,480.00", "$1,480.00"],
    ["Tempering valve and fittings", "1", "each", "$165.00", "$165.00"],
    ["Labour, plumber and apprentice", "3", "hour", "$150.00", "$450.00"],
    ["Old unit removed and taken away", "1", "each", "$180.00", "$180.00"],
  ]
    .map(typedLine)
    .join(""),
  totals: [
    ["Subtotal", "$2,275.00"],
    ["GST 10%", "$227.50"],
    ["Total, including GST", "$2,502.50", "strong"],
  ],
  terms: card(
    "Deposit and expiry",
    `<div class="qi-grid">${field("Deposit", select("30% of the total"), { hint: "$750.75, asked for when Marcus accepts" })}${field("Valid until", select("Tue 22 Dec 2026"), { hint: "14 days from today" })}</div>`,
  ),
  note: "The price includes taking the old unit away. Power to the unit must be off on the day.",
});

const changeInvoice = editor({
  menu: "invoices",
  tabs: INVOICE_TABS,
  tab: "To send",
  back: "Invoices to send",
  title: "Invoice for Corner Bakehouse",
  sub: "Final invoice for quote Q‑0038 · 301 King Street, Newtown",
  save: "Save invoice",
  customer: card(
    "Customer and job",
    `<div class="qi-grid">${field("Customer", select("Corner Bakehouse"))}${field("Contact", select("Leo Marchetti"), { optional: true })}${field("Site", input("301 King Street, Newtown NSW 2042"), { optional: true })}${field("Customer's reference", input("PO 2291"), { optional: true })}</div>`,
  ),
  lines: [
      ["1,000 L grease trap, supplied", "1", "each", "$2,150.00", "$2,150.00"],
      ["Old trap removed and taken away", "1", "each", "$320.00", "$320.00"],
      ["Waste line, 50 mm PVC", "6", "m", "$45.00", "$270.00"],
      ["Labour, plumber and apprentice", "8", "hour", "$150.00", "$1,200.00"],
      ["Variation: 2 m more waste line to reach the new trap", "2", "m", "$45.00", "$90.00"],
    ]
      .map(jobLine)
      .join(""),
  totals: [
    ["Subtotal", "$4,030.00"],
    ["GST 10%", "$403.00"],
    ["Total, including GST", "$4,433.00"],
    ["Less deposit paid on INV‑1036", "−$1,300.20"],
    ["Amount due", "$3,132.80", "strong"],
  ],
  terms: card(
    "Payment",
    `${field("Payment terms", select("7 days from the invoice date"), { hint: "Due Tue 15 Dec 2026 if it is sent today" })}<div class="flex flex-col gap-2.5 self-stretch">${checkbox("Card, by the link in the email", true)}${checkbox("Bank transfer to the account on the invoice", true)}${checkbox("Corner Bakehouse may pay in parts", false)}</div>`,
  ),
  note: "Thanks, Leo. The trap's first pump-out is due in March.",
});

// --- Invoices -------------------------------------------------------------------------------

const finalInvoice = staffPage({
  area: "jobs",
  menu: "invoices",
  tabs: INVOICE_TABS,
  tab: "To send",
  body:
    `<div class="phone:hidden self-stretch">${pageHeader("Invoices to send", 5)}</div>` +
    phoneHeader("Invoices to send", "Grease trap and waste line replaced", "301 King Street, Newtown · Corner Bakehouse") +
    split({
      phone: "detail",
      list:
        group(
          "Invoices ready to send",
          [
            {
              title: "Grease trap and waste line replaced",
              sub: "301 King Street, Newtown · Corner Bakehouse, customer",
              facts: ["$3,132.80 after the $1,300.20 deposit"],
              open: true,
            },
            {
              title: "Running toilet, inlet valve replaced",
              sub: "17 Albermarle Street · Inner West WO‑48152",
              facts: ["$214.50, within the $300 limit"],
            },
            {
              title: "Kitchen sink mixer replaced",
              sub: "14 Gordon Street, Petersham · Tom Nair, customer",
              facts: ["$412.50, card link in the email"],
            },
            {
              title: "Gas heater serviced",
              sub: "7 Renwick Street, Marrickville · Wendy Liu, customer",
              facts: ["$198.00, card link in the email"],
            },
          ],
          { stacked: true },
        ) +
        group(
          "Invoices waiting on a job report",
          [
            {
              title: "Garden tap leaking at the wall",
              sub: "3/41 Wardell Road · Cooks River M‑2266",
              facts: ["$185.00, job report not sent"],
            },
          ],
          { stacked: true },
        ),
      detail:
        fact("Email to", "accounts@cornerbakehouse.example, copy to Leo Marchetti") +
        fact(
          "Quote Q‑0038",
          "$4,334.00, accepted by Leo Marchetti on Wed 25 Nov. Leo approved a variation of $99.00 on Thu 3 Dec. The $1,300.20 deposit was paid on Wed 25 Nov.",
        ) +
        trapInvoice(
          "Draft · 8 December 2026",
          `Due 15 December 2026, 7 days from the invoice date. Pay by card with the link in the email, or by ${BANK}, quoting the invoice number.`,
        ) +
        actions(button("Change the invoice"), button("Send invoice to Corner Bakehouse", { variant: "default" })),
    }),
});

// --- The customer, as staff see them --------------------------------------------------------

const customer = staffPage({
  area: "people",
  menu: "people",
  tabs: ["People", "Agencies"],
  tab: "People",
  body:
    recordHeader({
      back: "People",
      title: "Corner Bakehouse",
      state: badge("$286.00 overdue", "destructive"),
      sub: "Newtown · 02 9555 0177 · payment terms 7 days",
      actions: button("New quote", { variant: "default", size: "sm", extra: "qi-act" }) + iconButton(icons.ellipsis, "More"),
    }) +
    recordTabs([["Overview"], ["Jobs", 3], ["Quotes and invoices", 6], ["History"]], "Overview") +
    `<div class="flex items-start self-stretch phone:flex-col"><div class="flex flex-col gap-6 desk:px-6 pt-4 pb-6 items-start min-w-0 flex-1 phone:px-4 phone:self-stretch">${
      stats([
        ["Quotes waiting", "$638.00", "1 quote, valid until Mon 21 Dec"],
        ["Unpaid invoices", "$286.00", "1 invoice"],
        ["Overdue invoices", "$286.00", "1 invoice, 4 days overdue"],
      ]) +
      group("Overdue invoices", [
        {
          title: "Blocked floor waste cleared",
          warn: "4 days overdue",
          sub: "INV‑1029 · 301 King Street",
          facts: ["$286.00", "Due Fri 4 Dec"],
        },
      ]) +
      group("Invoices to send", [
        {
          title: "Grease trap and waste line replaced",
          sub: "Final invoice for Q‑0038 · 301 King Street",
          facts: ["$3,132.80", "$1,300.20 deposit paid"],
        },
      ]) +
      group("Quotes waiting on Corner Bakehouse", [
        {
          title: "Fit a backflow valve",
          sub: "Q‑0044 · 301 King Street",
          facts: ["$638.00", "Valid until Mon 21 Dec"],
        },
      ]) +
      group("Open jobs", [
        {
          title: "Replace the grease trap and waste line",
          sub: "Q‑0038 · 301 King Street",
          facts: ["Work done Fri 4 Dec"],
        },
      ])
    }</div><aside class="flex flex-col gap-4 desk:pl-4 desk:pr-6 pt-4 desk:pb-6 items-start desk:w-88 desk:shrink-0 self-stretch desk:border-l desk:border-border phone:px-4 phone:order-first">${
      sideCard({
        label: "Contact",
        main: "Leo Marchetti",
        lines: ["0412 555 019", "leo@cornerbakehouse.example"],
        action: button("Call", { size: "sm", extra: "qi-act" }),
      }) +
      sideCard({
        label: "Invoices go to",
        main: "accounts@cornerbakehouse.example",
        lines: ["Copy to Leo Marchetti"],
      }) +
      sideCard({
        label: "Payment terms",
        main: "7 days from the invoice date",
        lines: ["Paid in about 9 days over the last 12 months"],
      }) +
      sideCard({
        label: "Site",
        main: "301 King Street, Newtown",
        lines: ["The grease trap is in the rear lane"],
      })
    }</aside></div>`,
});

// --- The pages a customer opens from the email ----------------------------------------------

const publicPage = ({ title, sub, body }) =>
  `<div class="qi-public"><div class="qi-narrow"><div class="qi-masthead"><span class="text-base font-semibold text-foreground">Marsh Plumbing &amp; Gas</span><span class="text-sm text-muted-foreground">02 9555 0142 · office@marshplumbing.example</span></div><div class="flex flex-wrap gap-3 items-center"><div class="flex flex-col gap-0.5 min-w-0 flex-1 qi-grow"><h1 class="font-heading text-2xl tracking-tight text-foreground">${esc(title)}</h1><span class="text-sm text-muted-foreground">${esc(sub)}</span></div>${button("Download PDF", { icon: icons.download })}</div>${body}</div></div>`;

const customersQuote = publicPage({
  title: "Quote Q‑0042",
  sub: "$6,820.00 including GST · valid until Wed 16 Dec 2026",
  body:
    bathroomQuote("Q‑0042 · 2 December 2026") +
    card(
      "Accept this quote",
      `<span class="text-sm text-muted-foreground">A deposit of $2,046.00 is due when you accept. The rest is invoiced when the work is done.</span>${checkbox('I agree to the <a class="qi-link">quote terms of Marsh Plumbing &amp; Gas</a>', true)}<div class="flex gap-3 items-start self-stretch">${field("First name", input("Grace"))}${field("Last name", input("Tan"), { optional: true })}</div>${actions(button("Decline"), button("Accept quote", { variant: "default" }))}`,
    ),
});

const customersQuoteAccepted = publicPage({
  title: "Quote Q‑0042",
  sub: "You accepted this quote on Tue 8 Dec 2026",
  body:
    card(
      "Pay the deposit",
      `<div class="qi-owing">${sums([
        ["Quote total, including GST", "$6,820.00"],
        ["Deposit due now on invoice INV‑1048", "$2,046.00", "strong"],
      ])}</div>${actions(button("Pay $2,046.00 by card", { variant: "default" }))}<span class="text-[13px] leading-4.5 text-muted-foreground">Or pay by ${BANK}, quoting INV‑1048.</span>`,
    ) + bathroomQuote("Q‑0042 · accepted 8 December 2026"),
});

const customersInvoice = publicPage({
  title: "Tax invoice INV‑1047",
  sub: "$3,132.80 due Tue 15 Dec 2026",
  body:
    card(
      "Pay this invoice",
      `<div class="qi-owing">${sums([
        ["Total, including GST", "$4,433.00"],
        ["Deposit paid on Wed 25 Nov", "−$1,300.20"],
        ["Amount due", "$3,132.80", "strong"],
      ])}</div>${actions(button("Pay $3,132.80 by card", { variant: "default" }))}<span class="text-[13px] leading-4.5 text-muted-foreground">Or pay by ${BANK}, quoting INV‑1047.</span>`,
    ) +
    trapInvoice(
      "INV‑1047 · 8 December 2026",
      `Due 15 December 2026, 7 days from the invoice date. Pay by card on this page, or by ${BANK}, quoting INV‑1047.`,
    ),
});

// --- Write them -----------------------------------------------------------------------------

const TRADIES = "Tradies";
const pages = [
  ["quotes-to-send", "Quotes to send, one open", TRADIES, quotesToSend, "A queue beside its open row (a day's-work screen). On a phone: the list."],
  ["write-a-quote", "Write a quote", TRADIES, writeQuote, "An editor, wide. A quote and an invoice share it."],
  ["quote-waiting-on-the-customer", "A quote waiting on the customer", TRADIES, quoteSent, "A queue beside its open row. On a phone: the open quote."],
  ["quote-accepted", "An accepted quote", TRADIES, quoteAccepted, "A queue beside its open row. On a phone: the open quote."],
  ["final-invoice-to-send", "A final invoice after a deposit", TRADIES, finalInvoice, "The Invoices queue already drawn (design/apps/trade.figcraft), with an invoice that came from a quote. On a phone: the open invoice."],
  ["change-an-invoice", "Change an invoice", TRADIES, changeInvoice, "The same editor, with lines the job wrote."],
  ["customer", "One customer", TRADIES, customer, "A record page, as the agency's page is drawn."],
  ["customers-quote", "The quote as the customer opens it", "", customersQuote, "A public page, narrow, in the business's own look, not the staff app's."],
  ["customers-quote-accepted", "The quote after the customer accepts", "", customersQuoteAccepted, "A public page, narrow."],
  ["customers-invoice", "The invoice as the customer opens it", "", customersInvoice, "A public page, narrow."],
];
for (const [file, title, brand, body, note] of pages) {
  writeFileSync(join(OUT, `${file}.html`), htmlPage({ title, brand, body, note: `hand-drawn mockup · ${note}` }));
}
console.log(`${pages.length} mockups written to ${OUT}`);
