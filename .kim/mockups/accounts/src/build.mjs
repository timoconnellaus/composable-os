#!/usr/bin/env node
// Writes the mockups for the accounts screens (stage 61 step 7, stage 104 piece S9): setting up
// what goes to the accounting system, and what was sent. Each page is one responsive document,
// checked at 1280 and 390 wide, in the Tradies theme and the app's real shell. `parts.mjs`,
// `shell.json` and `mockup.css` are the quote and invoice mockups' own
// (.kim/mockups/quotes-and-invoices on branch cloud/quote-invoice-screens), copied so this folder
// builds on its own until that branch is on main.
//
//   node .kim/mockups/accounts/src/build.mjs
//
// These are mockups for the owner to agree, not screens: nothing here is imported by the app.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  badge,
  button,
  card,
  esc,
  field,
  group,
  htmlPage,
  input,
  pageHeader,
  select,
  shell,
} from "./parts.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..");

// No item of the side menu is this page yet: where it sits is a choice for the owner.
shell.sidebar.accounts = shell.sidebar.people.replace(/data-active="true"/g, 'data-active="false"');
const page = (tab, body) =>
  `<div id="root"><div id="frame" data-skin="web" class="qi-frame"><div class="flex flex-col items-start bg-background w-full qi-frame">${shell.topbar.people}${shell.phoneSlices.people}<div class="flex items-start min-h-0 flex-1 self-stretch">${shell.sidebar.accounts}<div class="flex flex-col items-start min-w-0 flex-1 self-stretch">${pageHeader("Accounts", null)}<div class="flex flex-col items-start self-stretch">${shell.tabs.bar.replace(
    "<!--TABS-->",
    ["Sent to your accounts", "Set up"]
      .map((t) => (t === tab ? shell.tabs.on : shell.tabs.off).replace("§", esc(t)))
      .join(""),
  )}</div><div class="flex flex-col gap-6 items-start min-w-0 self-stretch desk:px-6 phone:px-4 py-5" style="max-width:60rem">${body}</div></div></div></div></div></div>`;

const note = (text) => `<p class="text-sm text-muted-foreground self-stretch">${esc(text)}</p>`;
const line = (label, control, hint) =>
  `<div class="flex desk:gap-4 desk:items-center self-stretch phone:flex-col phone:gap-1.5 phone:items-stretch"><div class="flex flex-col gap-0.5 min-w-0 flex-1"><span class="text-sm text-foreground">${esc(label)}</span>${hint ? `<span class="text-xs text-muted-foreground">${esc(hint)}</span>` : ""}</div><div class="desk:w-72 shrink-0">${control}</div></div>`;
const missing = (label) =>
  select(label).replace('data-slot="select-trigger"', 'data-slot="select-trigger" aria-invalid="true"');

// --- Set up -----------------------------------------------------------------------------------

const setUp = page(
  "Set up",
  [
    card(
      "Your accounting system",
      `<div class="flex gap-3 items-center self-stretch phone:flex-wrap"><div class="flex flex-col gap-0.5 min-w-0 flex-1"><span class="text-sm font-medium text-foreground">Marsh Plumbing &amp; Gas, in Xero</span><span class="text-xs text-muted-foreground">Connected by Jo Marsh on 1 December 2026. Its accounts are locked up to 30 November 2026.</span></div>${badge("Connected")}${button("Change")}</div>` +
        note(
          "This is not accounting or tax advice. We send what was invoiced and paid here to the accounts you choose below. Check the accounts and tax rates with your accountant.",
        ),
    ),
    card(
      "Where each thing goes",
      [
        note("Each list is read from your accounting system, so the names are the ones your bookkeeper uses."),
        line("Invoice lines", select("200 Sales"), "Work and materials on an invoice."),
        line("GST on invoices", select("GST on income, 10%")),
        line("Paid by bank transfer", select("090 Business account")),
        line("Paid by cash", missing("Choose an account"), "Nothing paid by cash is sent until you choose."),
        line("Paid on the card machine", select("090 Business account")),
        line("Paid by card online", select("610 Card clearing"), "Card money waits here until the payout reaches your bank."),
      ].join(""),
    ),
    card(
      "When it starts",
      [
        field("Send invoices issued from", input("1 December 2026"), {
          hint: "Earlier invoices are not sent, so nothing your bookkeeper already entered is counted twice. This date can't be changed once the first invoice is sent.",
        }),
        `<div class="flex flex-col gap-1 self-stretch"><span class="text-sm font-medium text-foreground">You check each day first</span><span class="text-sm text-muted-foreground">For the first 14 days, nothing is sent until you have looked at the day and approved it. You have approved 3 days. After 14, invoices and payments are sent as they happen.</span></div>`,
        `<div class="flex gap-2 items-center self-stretch">${button("Save", { variant: "default" })}${button("Stop sending")}</div>`,
      ].join(""),
    ),
  ].join(""),
);

// --- Sent to your accounts --------------------------------------------------------------------

const approve = `<div class="flex flex-col gap-2 items-start self-stretch"><div class="flex flex-wrap gap-2 items-center self-stretch"><span class="shrink-0 text-sm font-medium text-foreground">Monday 21 December is ready to check</span>${badge("3")}<span class="flex-1"></span>${button("Approve and send", { variant: "default", size: "sm" })}</div>${note("Nothing from this day is sent until you approve it. This is day 4 of the 14 you check.")}</div>`;

const sent = page(
  "Sent to your accounts",
  [
    group("Can't be sent yet", [
      {
        title: "Payment of $450.00 on invoice INV-0042",
        warn: "Choose an account for cash",
        sub: "Dana Whitlock, paid by cash on 21 December",
        facts: ["Waiting since 21 Dec", "Set up"],
      },
      {
        title: "Invoice INV-0044, $2,502.50",
        warn: "Xero refused it: the invoice number is already used",
        sub: "Marcus Bell, replace the hot water unit",
        facts: ["Waiting since 22 Dec", "Try again · Don't send"],
      },
    ]),
    approve,
    group("Monday 21 December", [
      { title: "Invoice INV-0043, $1,870.00", sub: "Grace Tan, bathroom rough-in, to 200 Sales", facts: ["Invoice", "Not sent yet"] },
      { title: "Payment of $561.00 on invoice INV-0043", sub: "Grace Tan, deposit by bank transfer, to 090 Business account", facts: ["Payment", "Not sent yet"] },
      { title: "Grace Tan", sub: "A new customer in your accounts", facts: ["Customer", "Not sent yet"] },
    ]),
    group("Friday 18 December", [
      { title: "Invoice INV-0041, $385.00", sub: "Priya Nair, blocked drain, to 200 Sales", facts: ["Invoice", "Sent 19 Dec, 9:02 am"] },
      { title: "Payment of $385.00 on invoice INV-0041", sub: "Priya Nair, on the card machine, to 090 Business account", facts: ["Payment", "Sent 19 Dec, 9:02 am"] },
      { title: "Credit note CN-0003, $120.00", sub: "Tom Ridley, call-out charged twice, to 200 Sales", facts: ["Credit note", "Sent 19 Dec, 9:03 am"] },
    ]),
  ].join(""),
);

for (const [file, title, body, what] of [
  ["set-up.html", "Accounts, set up", setUp, "A settings page: the accounting system, where each thing goes, when it starts"],
  ["sent-to-your-accounts.html", "Accounts, sent", sent, "A list page: what can't be sent, the day to check, and what was sent"],
]) {
  writeFileSync(join(OUT, file), htmlPage({ title, brand: "tradies", body, note: what }));
}
