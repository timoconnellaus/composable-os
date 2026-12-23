// The shared parts' markup, as the code draws it in .kim/mockups/trade (the class strings are the
// library's, copied from those pages), so a mockup here is made of the same buttons, badges, rows
// and sheets. Nothing in this file is product code: it only writes HTML for the mockups.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const shell = JSON.parse(readFileSync(join(HERE, "shell.json"), "utf8"));

export const esc = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const svg = (name, body, cls = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-${name} ${cls}" aria-hidden="true">${body}</svg>`;
export const icons = {
  ...shell.icons,
  chevronDown: svg("chevron-down", '<path d="m6 9 6 6 6-6"></path>', "size-4 opacity-50"),
  x: svg("x", '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'),
  lock: svg(
    "lock",
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    "size-3.5 shrink-0 text-muted-foreground",
  ),
  download: svg(
    "download",
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" x2="12" y1="15" y2="3"></line>',
  ),
  check: svg("check", '<path d="M20 6 9 17l-5-5"></path>'),
};

// --- Buttons and badges ---------------------------------------------------------------------

const BUTTON =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--button-radius,var(--radius-md))] text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";
const VARIANT = {
  default: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline:
    "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
  ghost: "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
};
// A button is 36 px high at a desk and 44 on a phone (U10); `qi-act` in mockup.css does that.
const SIZE = {
  default: "px-4 has-[>svg]:px-3 qi-act",
  sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5 qi-act-sm",
  icon: "size-9 w-9 shrink-0 qi-act-icon",
};

/** A Button: variant default (the one main action), outline or ghost. */
export const button = (label, { variant = "outline", size = "default", icon = "", extra = "" } = {}) =>
  `<button type="button" data-slot="button" data-variant="${variant}" data-size="${size}" class="${BUTTON} ${VARIANT[variant]} ${SIZE[size]} ${extra}">${icon}${esc(label)}</button>`;
export const iconButton = (icon, label) =>
  `<button type="button" data-slot="button" data-variant="outline" data-size="icon" aria-label="${esc(label)}" class="${BUTTON} ${VARIANT.outline} ${SIZE.icon}">${icon}</button>`;

const BADGE =
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3";
const BADGE_VARIANT = {
  secondary: "focus-visible:ring-ring/50 bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
  destructive:
    "bg-button-destructive-bg text-white focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 [a&]:hover:bg-destructive/90",
};
export const badge = (label, variant = "secondary") =>
  `<span data-slot="badge" data-variant="${variant}" class="${BADGE} ${BADGE_VARIANT[variant]}">${esc(label)}</span>`;

// --- The shell ------------------------------------------------------------------------------

/** The tabs under the top bar: `tabs` are labels, `current` the one shown. */
export const tabsBar = (tabs, current) =>
  shell.tabs.bar.replace(
    "<!--TABS-->",
    tabs.map((t) => (t === current ? shell.tabs.on : shell.tabs.off).replace("§", esc(t))).join(""),
  );

/**
 * A staff page inside the app's shell. `area` picks the top bar and slices row ("jobs" or
 * "people"), `menu` the side menu's current item ("quotes", "invoices" or "people").
 */
export const staffPage = ({ area, menu, tabs, tab, body, overlay = "" }) =>
  `<div id="root"><div id="frame" data-skin="web" class="qi-frame"><div class="flex flex-col items-start bg-background w-full qi-frame">${shell.topbar[area]}${shell.phoneSlices[area]}<div class="flex items-start min-h-0 flex-1 self-stretch">${shell.sidebar[menu]}<div class="flex flex-col items-start min-w-0 flex-1 self-stretch">${tabs ? `<div class="flex flex-col items-start self-stretch">${tabsBar(tabs, tab)}</div>` : ""}<div class="flex flex-col items-start min-w-0 self-stretch">${body}</div></div></div></div></div></div>${overlay}`;

/** A whole document: the stylesheets the drawn mockups share, then this folder's few additions. */
export const htmlPage = ({ title, brand, body, note }) =>
  `<!doctype html>
<html lang="en"${brand ? ` data-brand="${brand}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="screen" content="${esc(note)}">
${shell.css.map((href) => `<link rel="stylesheet" href="${href}">`).join("\n")}
<link rel="stylesheet" href="mockup.css">
</head>
<body data-ready="1">
${body}
</body>
</html>
`;

// --- Page headers ---------------------------------------------------------------------------

/** A list page's header: its title, its count and its one action. */
export const pageHeader = (title, count, action = "") =>
  `<header data-slot="page-header" class="z-10 grid shrink-0 gap-2 border-b bg-background px-[max(1rem,calc((100%-var(--page-max,80rem))/2))] py-3 sm:px-[max(1.5rem,calc((100%-var(--page-max,80rem))/2))] self-stretch"><div class="flex min-w-0 flex-wrap items-center gap-2"><div class="flex min-w-0 flex-[1_1_10rem] items-center gap-2"><h1 class="min-w-0 font-heading text-xl tracking-tight break-words outline-none sm:text-2xl" data-page-title="true">${esc(title)}</h1>${count == null ? "" : `<span data-slot="page-count" class="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">${count}</span>`}</div>${action}</div></header>`;

/** A record's header: the way back, its name and state, one line about it, its actions. */
export const recordHeader = ({ back, title, state = "", sub, actions = "", extra = "" }) =>
  `<header class="flex flex-col gap-2 desk:px-6 py-3 items-start bg-background phone:px-4 self-stretch ${extra}"><a class="flex gap-1 items-center">${icons.chevronLeft.replace('class="', 'class="size-4 shrink-0 text-muted-foreground ')}<span class="shrink-0 text-sm text-muted-foreground">${esc(back)}</span></a><div class="flex gap-3 items-center self-stretch phone:flex-wrap"><div class="flex flex-col gap-0.5 items-start min-w-0 flex-1 qi-grow"><div class="flex flex-wrap gap-2 items-center self-stretch"><h1 class="min-w-0 desk:font-heading desk:text-xl tracking-tight text-foreground phone:text-lg phone:font-semibold">${esc(title)}</h1>${state ? `<div class="flex items-center shrink-0">${state}</div>` : ""}</div><span class="self-stretch text-sm text-muted-foreground">${esc(sub)}</span></div>${actions ? `<div class="flex gap-2 items-center shrink-0 qi-actions">${actions}</div>` : ""}</div></header>`;

/** A record's own tabs, each with its count. */
export const recordTabs = (tabs, current) =>
  `<div class="flex desk:px-6 desk:items-center bg-background border-b border-border overflow-hidden phone:px-4 self-stretch qi-scroll"><div class="flex gap-4 items-center shrink-0">${tabs
    .map(([label, count]) => {
      const on = label === current;
      const tab = (on ? shell.tabs.on : shell.tabs.off).replace("§", esc(label)).replace('disabled:opacity-50"', 'disabled:opacity-50 p-0"');
      return `<div data-active="${on}" class="flex gap-1.5 items-center w-fit h-9">${tab}${count == null ? "" : `<div class="flex px-1.5 items-center shrink-0 bg-muted rounded-full"><span class="shrink-0 text-xs text-muted-foreground">${count}</span></div>`}</div>`;
    })
    .join("")}</div></div>`;

// --- Lists ----------------------------------------------------------------------------------

export const groupHeading = (label, count, after = "") =>
  `<div class="flex flex-wrap gap-2 items-center"><span class="shrink-0 text-sm font-medium text-foreground">${esc(label)}</span>${count == null ? "" : badge(String(count))}${after ? `<span class="text-xs text-muted-foreground">${esc(after)}</span>` : ""}</div>`;

/**
 * A row of a list: its title, a warning in red if it has one, what it is, and up to two facts.
 * `stacked` draws it as on a phone at any width (a list beside its open row); `open` marks the
 * row whose detail is showing.
 */
export const row = ({ title, warn, sub, facts = [], open = false }, index, stacked) =>
  `<div${stacked ? ' data-breakpoint="phone"' : ""} class="flex flex-col items-start ${open ? "bg-muted" : "hover:bg-muted/50"} self-stretch">${index ? '<div class="h-px shrink-0 self-stretch bg-border"></div>' : ""}<div class="flex desk:gap-4 px-4 desk:py-3 desk:items-center self-stretch phone:flex-col phone:gap-2.5 phone:pt-3 phone:pb-3.5 phone:items-start"><div class="flex flex-col gap-0.5 items-start desk:min-w-0 desk:flex-1 phone:self-stretch"><span class="self-stretch text-sm font-medium text-foreground">${esc(title)}</span><div class="flex desk:gap-2 desk:items-center self-stretch phone:flex-col phone:gap-0.5 phone:items-start">${warn ? `<span class="desk:shrink-0 text-xs font-medium text-destructive">${esc(warn)}</span>` : ""}<span class="desk:min-w-0 desk:flex-1 desk:min-w-6 text-xs text-muted-foreground desk:truncate phone:self-stretch">${esc(sub)}</span></div></div><div class="flex flex-wrap gap-x-3 gap-y-0.5 items-center self-stretch desk:hidden">${facts.map((f) => `<span class="shrink-0 max-w-full text-xs text-muted-foreground">${esc(f)}</span>`).join("")}</div>${facts
    .map(
      (f, i) =>
        `<span class="${i < facts.length - 1 ? "shrink-0 min-w-23" : "w-47 shrink-0"} text-[13px] leading-4.5 text-muted-foreground truncate phone:hidden">${esc(f)}</span>`,
    )
    .join("")}</div></div>`;

export const group = (label, rows, { stacked = false, after = "" } = {}) =>
  `<div class="flex flex-col gap-2 items-start self-stretch">${groupHeading(label, rows.length, after)}<div class="flex flex-col items-start self-stretch bg-card border border-border rounded-md overflow-hidden">${rows.map((r, i) => row(r, i, stacked)).join("")}</div></div>`;

// --- Detail panels --------------------------------------------------------------------------

/** A short fact above a sheet: a small label and what it says. */
export const fact = (label, value) =>
  `<div class="flex flex-col gap-0.5 items-start self-stretch"><dt class="text-xs text-muted-foreground">${esc(label)}</dt><dd class="self-stretch text-sm text-foreground whitespace-pre-line">${esc(value)}</dd></div>`;

/** What happened to a document, oldest first: what, then who and when. */
export const timeline = (events) =>
  `<div class="flex flex-col items-start self-stretch">${events
    .map(
      ([what, when]) =>
        `<div class="flex gap-3 items-start self-stretch"><div class="flex flex-col pt-1.5 items-center w-2.25 shrink-0"><div class="h-2.25 shrink-0 w-2.25 border-[1.5px] rounded-full bg-background border-muted-foreground"></div></div><div class="flex flex-col gap-0.5 pb-4 items-start min-w-0 flex-1"><span class="self-stretch text-sm text-foreground">${esc(what)}</span><span class="self-stretch text-xs text-muted-foreground">${esc(when)}</span></div></div>`,
    )
    .join("")}</div>`;

/** The buttons under a panel: side by side at a desk, full width and stacked on a phone. */
export const actions = (...buttons) =>
  `<div class="flex gap-2 desk:justify-end items-start self-stretch phone:flex-col qi-actions-row">${buttons.join("")}</div>`;

// --- The document sheet (a quote or an invoice as the customer reads it) --------------------

/** Rows of sums: `[label, amount, "strong"]`, the strong one under a rule. */
export const sums = (rows) =>
  rows
    .map(
      ([label, amount, weight]) =>
        `<div class="flex gap-4 items-start self-stretch ${weight === "strong" ? "qi-total" : "py-1.5"}"><span class="min-w-0 flex-1 text-sm ${weight === "strong" ? "font-semibold text-foreground" : "text-muted-foreground"}">${esc(label)}</span><span class="shrink-0 text-sm text-right tabular-nums ${weight === "strong" ? "font-semibold text-foreground" : "text-foreground"}">${esc(amount)}</span></div>`,
    )
    .join("");

const pair = ([label, value]) =>
  `<div class="flex flex-col gap-0.5 items-start min-w-0 flex-1 qi-pair"><dt class="text-xs text-muted-foreground">${esc(label)}</dt><dd class="self-stretch text-sm text-foreground whitespace-pre-line">${esc(value)}</dd></div>`;

/**
 * The sheet: who it is from, what it is, pairs of facts two to a row, its lines, its totals
 * (`[label, amount, "strong" | "muted" | undefined]`) and its closing words.
 */
export const sheet = ({ from, fromLines, kind, under, pairs, lines, totals, closing }) =>
  `<div class="flex flex-col desk:px-10 desk:pt-10 desk:pb-11 items-start bg-card border border-border rounded-[4px] shadow-sm overflow-hidden light phone:px-5 phone:pt-5 phone:pb-6 self-stretch"><div class="flex flex-col desk:gap-6 items-start self-stretch phone:gap-4"><div class="flex flex-col items-start self-stretch"><div class="flex desk:flex-wrap desk:gap-x-6 desk:gap-y-4 items-start phone:flex-col phone:gap-3 self-stretch"><div class="flex flex-col gap-0.5 items-start desk:min-w-0 desk:flex-1 desk:min-w-50 phone:self-stretch"><h4 class="self-stretch text-base font-semibold text-foreground">${esc(from)}</h4><span class="self-stretch text-xs text-muted-foreground whitespace-pre-line">${esc(fromLines)}</span></div><div class="flex flex-col gap-0.5 desk:items-end desk:shrink-0 desk:max-w-full phone:items-start"><span class="text-xl font-semibold text-foreground">${esc(kind)}</span><span class="text-[13px] leading-4.5 text-muted-foreground">${esc(under)}</span></div></div></div>${pairs
    .map((two) => `<div class="flex gap-6 items-start self-stretch qi-pairs">${two.map(pair).join("")}</div>`)
    .join("")}<div class="flex flex-col items-start self-stretch">${lines
    .map(
      ([what, how, amount]) =>
        `<div class="flex gap-4 items-start self-stretch py-1.5"><div class="flex flex-col gap-px items-start min-w-0 flex-1"><span class="self-stretch text-sm text-foreground">${esc(what)}</span>${how ? `<span class="self-stretch text-xs text-muted-foreground">${esc(how)}</span>` : ""}</div><span class="shrink-0 text-sm text-foreground text-right tabular-nums">${esc(amount)}</span></div>`,
    )
    .join("")}${sums(totals)}</div><span class="self-stretch text-[13px] leading-4.5 text-muted-foreground whitespace-pre-line">${esc(closing)}</span></div></div>`;

// --- Fields ---------------------------------------------------------------------------------

const LABEL =
  "items-center text-sm font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 group/field-label peer/field-label flex w-fit gap-2 leading-snug group-data-[disabled=true]/field:opacity-50";
const INPUT =
  "w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 self-stretch qi-control";
const SELECT =
  "flex w-fit max-w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[placeholder]:text-muted-foreground *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground self-stretch qi-control";

export const input = (value, { placeholder = "", align = "", label = "" } = {}) =>
  `<input data-slot="input" data-size="default" class="${INPUT} ${align}" value="${esc(value)}" placeholder="${esc(placeholder)}"${label ? ` aria-label="${esc(label)}"` : ""}>`;
export const select = (value, { label = "" } = {}) =>
  `<button type="button" role="combobox" aria-expanded="false" data-state="closed" data-slot="select-trigger" data-size="default" class="${SELECT}"${label ? ` aria-label="${esc(label)}"` : ""}><span data-slot="select-value" class="qi-clip">${esc(value)}</span>${icons.chevronDown}</button>`;
export const textarea = (value, label = "") =>
  `<textarea data-slot="textarea" rows="3" class="${INPUT} qi-textarea"${label ? ` aria-label="${esc(label)}"` : ""}>${esc(value)}</textarea>`;

/** A labelled field: its label, its control, and a line under it when there is something to say. */
export const field = (label, control, { hint = "", optional = false, extra = "" } = {}) =>
  `<div role="group" data-slot="field" class="group/field flex w-full flex-col [&>*]:w-full [&>.sr-only]:w-auto min-w-0 flex-1 gap-1.5 ${extra}"><label data-slot="field-label" class="${LABEL}">${esc(label)}${optional ? '<span class="text-xs text-muted-foreground" style="font-weight:400">(optional)</span>' : ""}</label>${control}${hint ? `<span class="text-xs text-muted-foreground">${esc(hint)}</span>` : ""}</div>`;

/** A Checkbox with its label. */
export const checkbox = (label, checked) =>
  `<label class="flex gap-2 items-start text-sm text-foreground qi-check"><span role="checkbox" aria-checked="${checked}" data-state="${checked ? "checked" : "unchecked"}" class="qi-box">${checked ? icons.check : ""}</span><span>${label}</span></label>`;

// --- Cards ----------------------------------------------------------------------------------

/** A number card on a record's overview: what it counts, the number, one line under it. */
export const stats = (cards) =>
  `<ul class="flex flex-wrap gap-3 items-start self-stretch">${cards
    .map(
      ([label, value, under]) =>
        `<div class="group flex flex-col gap-0.5 px-4 py-3 items-start bg-button-outline-bg border border-button-outline-border rounded-md shadow-xs overflow-hidden hover:bg-button-outline-hover-bg flex-1 min-w-35"><span class="flex items-start self-stretch overflow-hidden"><span class="min-w-0 flex-1 text-sm text-muted-foreground">${esc(label)}</span></span><span class="self-stretch text-2xl font-semibold tracking-tight tabular-nums text-foreground group-hover:text-accent-foreground">${esc(value)}</span><span class="self-stretch text-xs text-muted-foreground">${esc(under)}</span></div>`,
    )
    .join("")}</ul>`;

/** A card beside a record: a small label, the main line, a line under it and an action. */
export const sideCard = ({ label, main, lines = [], action = "" }) =>
  `<div class="flex gap-3 items-start px-3.5 py-3 bg-card border border-border rounded-md self-stretch"><div class="flex flex-col gap-0.5 items-start min-w-0 flex-1"><span class="text-xs text-muted-foreground">${esc(label)}</span><span class="self-stretch text-sm font-medium text-foreground">${esc(main)}</span>${lines.map((l) => `<span class="self-stretch text-[13px] leading-4.5 text-muted-foreground">${esc(l)}</span>`).join("")}</div>${action}</div>`;

/** A plain card with a heading, for a group of fields or a step on a customer's page. */
export const card = (heading, body, extra = "") =>
  `<section class="flex flex-col gap-4 p-5 items-start self-stretch bg-card border border-border rounded-md qi-card ${extra}">${heading ? `<h2 class="text-sm font-medium text-foreground">${esc(heading)}</h2>` : ""}${body}</section>`;
