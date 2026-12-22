#!/usr/bin/env node
// Reads the app's shell (top bar, slices, side menu, tabs) out of the Tradies mockups the code
// drew (.kim/mockups/trade, design/tools/mockups.mjs) and saves it as shell.json, so the
// hand-drawn mockups here wear the real shell and theme. Run again when the shell changes:
//
//   node .kim/mockups/quotes-and-invoices/src/extract-shell.mjs
//
// Needs Playwright (the install's).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url));
const TRADE = join(HERE, "../../trade");
const page = (browser, file) =>
  browser.newPage({ viewport: { width: 1280, height: 800 } }).then(async (p) => {
    await p.goto(`file://${join(TRADE, file)}`);
    return p;
  });

const browser = await chromium.launch();
const shell = { topbar: {}, phoneSlices: {}, sidebar: {}, icons: {} };

// The Jobs slice: its top bar and side menu from the desk mockup, the slices row from the phone's.
const jobs = await page(browser, "agency-invoice/invoices-to-send.html");
const jobsPhone = await page(browser, "agency-invoice/one-invoice-to-send-phone.html");
const people = await page(browser, "agencies/one-agency-with-overdue-invoices.html");
const peoplePhone = await page(browser, "agencies/one-agency-with-overdue-invoices-phone.html");
const plus = await page(browser, "customer-jobs/customer-jobs.html");

const FILE_TEXT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-file-text" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path><path d="M10 9H8"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg>';

const topRows = (p) =>
  p.evaluate(() => [...document.querySelector("#frame > div").children].map((c) => c.outerHTML));
// The desk page's top bar keeps its slices in the bar; the phone's page hides them there and
// shows them in a row of their own. One responsive page needs both, so the desk bar's slices
// take the phone bar's classes.
const topbar = (desk, phone) =>
  desk.evaluate((phoneBar) => {
    const bar = document.querySelector("#frame > div > div").cloneNode(true);
    const from = new DOMParser().parseFromString(phoneBar, "text/html").body.firstElementChild;
    bar.firstElementChild.children[2].className = from.firstElementChild.children[2].className;
    return bar.outerHTML;
  }, phone);
shell.topbar.jobs = await topbar(jobs, (await topRows(jobsPhone))[0]);
shell.phoneSlices.jobs = (await topRows(jobsPhone))[1];
shell.topbar.people = await topbar(people, (await topRows(peoplePhone))[0]);
shell.phoneSlices.people = (await topRows(peoplePhone))[1];

/** The side menu with one item current. Jobs gets a Quotes item above Invoices (proposed). */
const sidebar = (p, current, addQuotes) =>
  p.evaluate(
    ({ current, addQuotes, FILE_TEXT }) => {
      const side = document.querySelector("#frame > div > div:nth-child(2) > div:first-child").cloneNode(true);
      const buttons = () => [...side.querySelectorAll('[data-sidebar="menu-button"]')];
      const label = (b) => b.querySelector("span").textContent;
      if (addQuotes) {
        const invoices = buttons().find((b) => label(b) === "Invoices");
        const quotes = invoices.cloneNode(true);
        quotes.querySelector("span").textContent = "Quotes";
        quotes.querySelector("svg").outerHTML = FILE_TEXT;
        invoices.before(quotes);
      }
      const on = buttons().find((b) => b.dataset.active === "true");
      for (const b of buttons()) {
        if (label(b) === current) b.className = on.className;
        else if (b === on) b.className = buttons().find((x) => x !== on && label(x) !== current).className;
        b.dataset.active = String(label(b) === current);
      }
      return side.outerHTML;
    },
    { current, addQuotes, FILE_TEXT },
  );
shell.sidebar.quotes = await sidebar(jobs, "Quotes", true);
shell.sidebar.invoices = await sidebar(jobs, "Invoices", true);
shell.sidebar.people = await sidebar(people, "People", false);

// The tabs under the top bar: the bar, and one tab current and one not.
shell.tabs = await jobs.evaluate(() => {
  const nav = document.querySelector("nav").parentElement.cloneNode(true);
  const [on, off] = [...nav.querySelectorAll('[role="tab"]')].map((b) => {
    b.removeAttribute("id");
    b.querySelector('[data-slot="tabs-trigger-label"]').textContent = "§";
    return b.outerHTML;
  });
  nav.querySelector('[role="tablist"]').innerHTML = "<!--TABS-->";
  return { bar: nav.outerHTML, on, off };
});

const icon = (p, name) => p.evaluate((n) => document.querySelector(`svg.lucide-${n}`).outerHTML, name);
shell.icons.chevronLeft = await icon(people, "chevron-left");
shell.icons.ellipsis = await icon(people, "ellipsis");
shell.icons.plus = await icon(plus, "plus");
shell.icons.fileText = FILE_TEXT;
shell.css = await jobs.evaluate(() =>
  [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute("href").replace("../../", "../")),
);

await browser.close();
writeFileSync(join(HERE, "shell.json"), `${JSON.stringify(shell, null, 1)}\n`);
console.log("shell.json written");
