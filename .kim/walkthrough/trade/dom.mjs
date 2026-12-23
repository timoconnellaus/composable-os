// Screens the walkthrough needs that no trade mock-up page draws yet. Each is an existing page
// redrawn in a browser by build.mjs: the functions below run inside the page, in order, and use
// only parts the pages already have (rows, fields, cards, buttons), so nothing is styled by hand.
//
// `helpers` sets up window.H in the page. `pages` holds the bodies of the pages a screen `uses`.

export function helpers(pages) {
  const norm = (s) => (s || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  const H = {};
  H.norm = norm;
  H.texts = (root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const out = [];
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  };
  // Change words wherever they are written under root (a page writes most things twice, for desk and phone).
  H.put = (find, to, root = document.body) => {
    let n = 0;
    for (const t of H.texts(root)) {
      if (norm(t.nodeValue).includes(norm(find))) {
        t.nodeValue = norm(t.nodeValue).replace(norm(find), to);
        n++;
      }
    }
    if (!n) throw new Error(`no words "${find}"`);
  };
  H.puts = (pairs, root) => {
    for (const [find, to] of pairs) H.put(find, to, root);
  };
  // The deepest elements whose words are exactly these.
  H.all = (words, root = document.body) => {
    const hit = [...root.querySelectorAll("*")].filter((el) => norm(el.textContent) === norm(words));
    return hit.filter((el) => !hit.some((o) => o !== el && el.contains(o)));
  };
  H.el = (words, root = document.body, nth = 0) => {
    const el = H.all(words, root)[nth];
    if (!el) throw new Error(`no element "${words}"`);
    return el;
  };
  H.up = (el, test) => {
    let x = el;
    while (x && !test(x)) x = x.parentElement;
    if (!x) throw new Error("nothing above matches");
    return x;
  };
  // Another page's body, to take parts from.
  H.other = (src) => {
    if (!(src in pages)) throw new Error(`page not in uses: ${src}`);
    const d = document.createElement("div");
    d.innerHTML = pages[src];
    return d;
  };
  // A list is groups (a heading with a count, then a card of rows). Every row after a card's first starts with a line.
  const isCard = (x) => x.className.includes("overflow-hidden") && x.className.includes("border-border");
  const isRow = (x) => x.parentElement && isCard(x.parentElement);
  H.row = (words, root = document.body, nth = 0) => H.up(H.el(words, root, nth), isRow);
  H.group = (heading, root = document.body, nth = 0) => H.el(heading, root, nth).parentElement.parentElement;
  H.rows = (group) => [...group.children[1].children];
  H.fixLines = (group) => {
    const rows = H.rows(group);
    const line = document.createElement("div");
    line.className = "h-px shrink-0 self-stretch bg-border";
    rows.forEach((r, i) => {
      const has = r.firstElementChild.className.includes("h-px");
      if (i === 0 && has) r.firstElementChild.remove();
      if (i > 0 && !has) r.prepend(line.cloneNode(true));
    });
    group.querySelector("[data-slot=badge]").textContent = String(rows.length);
  };
  // A red word in front of a row's second line, as "Tenant not answering" is drawn.
  H.flag = (row, word, like) => {
    const second = row.querySelector(".text-xs").parentElement.closest("div.flex");
    const red = like.cloneNode(true);
    red.textContent = word;
    const line = H.up(row.querySelector("span.text-sm.font-medium"), (x) => x.tagName === "DIV").children[1];
    line.prepend(red);
    return second;
  };
  // Tabs and the menu mark their current item with an attribute.
  H.tab = (words) => {
    const tab = H.up(H.el(words), (x) => x.getAttribute("role") === "tab");
    for (const t of tab.parentElement.querySelectorAll("[role=tab]")) {
      t.dataset.state = t === tab ? "active" : "inactive";
      t.setAttribute("aria-selected", String(t === tab));
    }
  };
  H.menu = (words) => {
    for (const b of document.querySelectorAll("[data-slot=sidebar-menu-button]")) b.dataset.active = String(norm(b.textContent) === words);
  };
  // A label's own words, without the "(optional)" a form draws after them.
  H.label = (l) => norm(l.firstChild?.nodeValue || l.textContent);
  H.field = (label, root = document.body) => {
    const l = [...root.querySelectorAll("[data-slot=field-label]")].find((x) => H.label(x) === norm(label));
    return H.up(l ?? H.el(label, root), (x) => x.dataset.slot === "field");
  };
  H.value = (label, value, root) => {
    const f = H.field(label, root);
    const input = f.querySelector("input");
    const area = f.querySelector("textarea");
    const select = f.querySelector("[data-slot=select-trigger]");
    if (input) input.setAttribute("value", value);
    else if (area) area.textContent = value;
    else {
      select.removeAttribute("data-placeholder");
      (select.querySelector("[data-slot=select-value]") || select.firstChild).textContent = value;
    }
  };
  window.H = H;
}

// ---- Flow 1 ----

// The typed-in work order, filled in, with the Urgent switch on.
export function typedUrgent() {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  const sw = H.other("jobs-settings/jobs-settings").querySelector("[role=switch]").parentElement.cloneNode(true);
  H.texts(sw).forEach((t) => (t.nodeValue = "Urgent"));
  H.field("What is wrong", sheet).after(sw);
}

// A form to fill in starts empty (the owner, 2026-12-22): a recording types in it, picks from its
// lists and turns its switch on. forms.js does what the marks here say.
//   spec: { selects: { label: { hint, options: [words], fills?: { label: value } } } }
export function toFillIn(spec) {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  for (const [label, s] of Object.entries(spec.selects)) {
    const trigger = H.field(label, sheet).querySelector("[data-slot=select-trigger]");
    trigger.dataset.placeholder = "";
    trigger.querySelector("[data-slot=select-value]").textContent = s.hint;
    trigger.dataset.wtSelect = JSON.stringify({ options: s.options, fills: s.fills });
    trigger.setAttribute("aria-label", label);
  }
  for (const field of sheet.querySelectorAll("[data-slot=field]")) {
    const input = field.querySelector("input,textarea");
    if (!input) continue;
    input.setAttribute("autocomplete", "off");
    input.dataset.wtIn = H.label(field.querySelector("[data-slot=field-label]"));
    if (input.tagName === "TEXTAREA") input.textContent = "";
    else input.setAttribute("value", "");
  }
  // The agency's usual limit is only known once the agency is picked.
  if (Object.values(spec.selects).some((s) => s.fills)) for (const e of H.field("Spending limit", sheet).querySelectorAll("[data-slot=field-description]")) {
    e.dataset.wtLater = "";
    e.hidden = true;
  }
  for (const b of sheet.querySelectorAll("[role=switch]")) {
    b.parentElement.dataset.wtSwitch = "";
    b.setAttribute("aria-checked", "false");
    for (const x of [b, ...b.querySelectorAll("[data-state]")]) x.dataset.state = "unchecked";
  }
  for (const group of sheet.querySelectorAll("[role=radiogroup]")) {
    const dot = group.querySelector("[data-slot=radio-group-indicator]");
    for (const row of group.children) {
      row.dataset.wtRadio = "";
      row.style.cursor = "pointer";
      row.className = row.className.replace("bg-accent border-2 border-foreground", "bg-card border border-border");
      const radio = row.querySelector("[role=radio]");
      radio.setAttribute("aria-checked", "false");
      radio.dataset.state = "unchecked";
      const mark = dot.cloneNode(true);
      mark.dataset.wtDot = "";
      mark.hidden = true;
      radio.replaceChildren(mark);
    }
  }
}

// The office's New transfer, empty: who is with a van and what it holds wait for the choice they
// come from.
export function transferToFillIn() {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  for (const label of ["From", "To", "Part", "How many"])
    for (const e of H.field(label, sheet).querySelectorAll("[data-slot=field-description]")) {
      e.dataset.wtAfter = label === "How many" ? "Part" : label;
      e.hidden = true;
    }
}

// The crew app's New transfer part way through: the place not chosen yet, and only some of the parts.
//   spec.group: the words over the parts. spec.choose: the place still to choose ("To").
//   spec.parts: [[name, how many]], the parts added so far. spec.button: [its words, the words now]
export function transferSoFar(spec) {
  const name = (words) => H.norm(words);
  if (spec.choose) {
    const row = H.up(H.el(spec.choose), (x) => x.tagName === "BUTTON");
    const [, place, person] = [...row.querySelectorAll("[dir=auto]")];
    place.textContent = "Choose";
    person.remove();
    // Nothing is ticked in the list of places while nothing is chosen.
    for (const b of document.querySelectorAll('[aria-selected="true"], [aria-checked="true"]')) b.querySelector("svg")?.remove();
  }
  const heading = H.el(spec.group).parentElement;
  const count = heading.children[1];
  const rows = [...document.querySelectorAll('[aria-label^="Increase"]')].map((b) => {
    const steps = b.parentElement;
    const row = H.up(steps, (x) => x.parentElement.parentElement?.style.alignSelf === "stretch" && x.parentElement.className.includes("r-overflow-"));
    return { row, steps };
  });
  const card = rows[0].row.parentElement;
  let left = 0;
  for (const { row, steps } of rows) {
    const part = spec.parts.find(([words]) => name(row.textContent).startsWith(name(words)));
    if (!part) {
      row.remove();
      continue;
    }
    left++;
    const n = steps.querySelector("[role=slider] [dir=auto]");
    n.textContent = String(part[1]);
    n.dataset.wtCount = "";
    steps.firstElementChild.dataset.wtStep = "-1";
    steps.lastElementChild.dataset.wtStep = "1";
    steps.lastElementChild.dataset.wtPart = part[0];
  }
  if (left !== spec.parts.length) throw new Error("a part is not on the page");
  count.textContent = String(left);
  if (!left) {
    count.remove();
    card.parentElement.remove();
  }
  H.put(...spec.button);
}

// The crew app's Add a part, opened from New transfer: the parts of the place they come from.
//   spec.from: "Van 1". spec.parts: [[name, how many it has]], when not Van 1's own.
//   spec.added: the parts tapped so far. spec.say: what each of them says ("1 to send").
export function partForTransfer(spec) {
  H.put("Parts used", "New transfer");
  H.put("Replace toilet inlet valve · from Van 1", `From ${spec.from}`);
  const section = (words) => H.up(H.el(words), (x) => x.style.alignSelf === "stretch");
  // What was used on jobs has no place on a transfer.
  // A second line for a part that has none, copied from one counted in lengths.
  const spare = H.all("Lengths")[0].cloneNode(true);
  const recent = section("Recently used from Van 1");
  const usual = recent.nextElementSibling;
  const all = section("All parts in Van 1");
  if (spec.parts) {
    const from = document.createElement("div");
    from.innerHTML = usual.outerHTML + all.nextElementSibling.outerHTML;
    const rows = [...from.children].flatMap((s) => [...s.firstElementChild.children]);
    const card = all.nextElementSibling.firstElementChild;
    card.replaceChildren(...spec.parts.map(([words, n]) => {
      const row = rows.find((r) => H.norm(r.textContent).startsWith(words));
      if (!row) throw new Error(`no part "${words}"`);
      const last = [...row.querySelectorAll("[dir=auto]")].at(-1);
      last.textContent = String(n);
      return row;
    }));
    H.put("All parts in Van 1", `Parts in ${spec.from}`);
  }
  recent.remove();
  usual.remove();
  const card = all.nextElementSibling.firstElementChild;
  for (const row of card.children) {
    const [name, line] = [...row.querySelectorAll("[dir=auto]")];
    row.dataset.wtPick = H.norm(name.textContent);
    if (!spec.added.includes(row.dataset.wtPick)) continue;
    const has = line && !/^\d+$/.test(H.norm(line.textContent));
    const note = has ? line : spare.cloneNode(true);
    note.textContent = has ? `${H.norm(line.textContent)} · ${spec.say}` : spec.say;
    if (!has) name.after(note);
  }
}

// An exception not filled in yet: what the page says about Pat's Friday waits for the choice it
// comes from (forms.js, data-wt-after).
export function exceptionToFillIn() {
  const later = (e, name) => {
    e.dataset.wtAfter = name;
    e.hidden = true;
  };
  later(H.el("Pat usually doesn't work Fridays."), "Day");
  later(H.el("4 h paid"), "Finishes");
  later(H.up(H.el("Who is told"), (x) => H.norm(x.textContent).includes("That day only.")), "Finishes");
  const button = H.up(H.el("Add exception and tell Pat"), (x) => x.tagName === "BUTTON");
  const until = button.cloneNode(false);
  until.textContent = "Add exception";
  until.dataset.wtUntil = "Who";
  button.before(until);
  later(button, "Who");
}

// A quote or an invoice starts with no items: each one is added from the list and the sums follow.
//   spec: { deposit?: per cent, paid?: dollars, limit?: dollars,
//           sums: [[words now on the page, which sum, how it is said?, nth?]], when?: [[words, "over" | "notover" | "some" | "none", up?]],
//           leaveOut?: [the words on a button to leave out] }
export function itemsToAdd(spec) {
  const isLine = (x) => x.className === "flex flex-col items-start self-stretch";
  const first = H.up(H.el("Subtotal"), isLine);
  const box = first.parentElement;
  const lines = [...box.children].slice(0, [...box.children].indexOf(first));
  for (const line of lines) {
    const [name] = H.texts(line);
    line.dataset.wtLine = name.nodeValue;
    line.dataset.wtPrice = line.querySelector(".text-right").textContent.replace(/[$,]/g, "");
    line.hidden = true;
  }
  const holder = document.createElement("div");
  holder.className = "self-stretch py-1.5";
  // A button with words on it: the last outline button can be an icon's, which is square.
  const like = [...document.querySelectorAll("button[data-slot=button][data-variant=outline]")].filter((b) => H.norm(b.textContent)).at(-1).cloneNode(false);
  like.removeAttribute("disabled");
  like.dataset.wtAdd = "";
  like.textContent = "Add an item";
  holder.append(like);
  first.before(holder);
  box.dataset.wtItems = JSON.stringify({ deposit: spec.deposit, paid: spec.paid, limit: spec.limit });
  for (const [words, which, say, nth] of spec.sums) {
    const hits = H.all(words);
    const e = nth == null ? hits : [hits[nth]];
    if (!e.length || !e[0]) throw new Error(`no sum "${words}"`);
    for (const x of e) {
      x.dataset.wtSum = which;
      if (say) x.dataset.wtSay = say;
      const at = which === "under" ? spec.limit : which === "balance" || which === "over" ? 0 : which === "deposit" && spec.paid != null ? spec.paid : 0;
      const m = `$${at.toFixed(2)}`;
      x.textContent = say ? say.replace("{}", m) : m;
    }
  }
  for (const [words, when, up] of spec.when ?? []) {
    let e = words.startsWith("css:") ? document.querySelector(words.slice(4)) : H.el(words);
    for (let i = 0; i < (up ?? 0); i++) e = e.parentElement;
    e.dataset.wtWhen = when;
    if (when === "over" || when === "some") e.hidden = true;
  }
  // The button that changes a finished one has no place while the items are being added.
  for (const words of spec.leaveOut ?? []) for (const e of H.all(words)) e.closest("button").remove();
}

// The approved amount in dollars and cents, beside a total that is adding up.
export function approvedWithCents() {
  H.el("$1,840").textContent = "$1,840.00";
}

// The Work orders list with that work order added: urgent, so first in its group.
export function listUrgent() {
  const group = H.group("Order received");
  const row = H.row("Hot water system leaking at the base").cloneNode(true);
  H.puts(
    [
      ["Hot water system leaking at the base", "No hot water since last night"],
      ["Jack Morrison", "Rosa Delgado"],
      ["17 Albermarle Street, Newtown", "9/14 Cavendish Street, Stanmore"],
      ["Inner West WO\u201148213", "Inner West WO\u201148230"],
      ["Order emailed today 8:12 am", "Order typed in today 9:05 am"],
    ],
    row,
  );
  H.flag(row, "Urgent", H.el("Tenant not answering"));
  group.children[1].prepend(row);
  H.fixLines(group);
  for (const c of document.querySelectorAll("[data-slot=page-count]")) c.textContent = "13";
}

// The agency just typed in: no work orders yet, and nothing owed.
export function listAgency() {
  const group = H.group("Agencies with nothing overdue");
  const row = H.row("Belle & Hart Real Estate").cloneNode(true);
  H.puts(
    [
      ["Belle & Hart Real Estate", "Harbourline Property Management"],
      ["Leichhardt \u00b7 Olivia Grant, Tom Petrakis", "Renee Walsh"],
      ["3 open work orders", "No work orders yet"],
      ["Owes $851.50", "Owes $0.00"],
      ["Pays in about 9 days, terms 14 days", "Terms 30 days"],
    ],
    row,
  );
  group.children[1].append(row);
  H.fixLines(group);
  group.querySelector("[data-slot=badge]").textContent = "3";
  for (const c of document.querySelectorAll("[data-slot=page-count]")) c.textContent = "4";
}

// Customer jobs: every way a customer's job is priced, in the order the office meets them.
export function customerJobs() {
  const first = H.group("Not contacted");
  const list = first.parentElement;
  const like = H.row("Replace the kitchen tap");
  const red = H.other("work-orders/work-orders").querySelector("span.text-destructive");
  const groups = window.JOBS ?? [
    ["New enquiries", [
      ["Sewer backing up in the back yard", "Hui Min Tan", "27 Terry Street, Tempe", "Rang today 8:40 am", "Call-out, then by the hour", "Urgent"],
      ["Replace the kitchen tap", "Karen Whitfield", "22 Frederick Street, Ashfield", "Rang Mon 4:55 pm", "Fixed price, $285.00"],
    ]],
    ["To quote", [["Replace the hot water unit with a heat pump", "Dimitri Kostas", "8 Cecily Street, Lilyfield", "Sam looked Mon", "Quote to write"]]],
    ["Quote sent", [["Repipe the laundry in copper", "Angela Russo", "61 Renwick Street, Leichhardt", "Sent Thu 3 Dec, opened", "$2,310.00, no answer yet"]]],
    ["To book", [["New gas point for the cooktop", "Marcus Lee", "5 Hopetoun Street, Camperdown", "Accepted Mon", "$1,180.00, deposit paid"]]],
    ["Visit booked", [
      ["No hot water at the kitchen sink", "Leo Marchetti, Corner Bakehouse", "301 King Street, Newtown", "Wed 9 Dec, Sam", "Call-out, then by the hour"],
      ["Bathroom renovation, plumbing", "Fiona Walsh", "33 Albert Street, Petersham", "Stage 2 of 3 on Thu", "$3,360.00 of $8,400.00 paid"],
    ]],
    ["Work done, to invoice", [
      ["Kitchen sink mixer replaced", "Tom Nair", "14 Gordon Street, Petersham", "Work done Mon by Priya", "$412.50, by the hour"],
      ["Gas heater serviced", "Wendy Liu", "7 Renwick Street, Marrickville", "Work done Mon by Sam", "$198.00, fixed price"],
    ]],
  ];
  const made = groups.map(([heading, rows]) => {
    const g = first.cloneNode(true);
    H.put("Not contacted", heading, g);
    g.children[1].replaceChildren(
      ...rows.map(([title, who, where, when, price, flag]) => {
        const r = like.cloneNode(true);
        H.puts([["Replace the kitchen tap", title], ["Karen Whitfield", who], ["22 Frederick Street, Ashfield", where], ["Rang Mon 4:55 pm", when], ["To ring back and book", price]], r);
        if (flag) H.flag(r, flag, red);
        return r;
      }),
    );
    return g;
  });
  list.replaceChildren(...made);
  made.forEach(H.fixLines);
  for (const c of document.querySelectorAll("[data-slot=page-count]")) c.textContent = "9";
}

// The list before Hui Min Tan's job is added.
export function beforeHuiMin() {
  const row = H.row("Sewer backing up in the back yard");
  const group = row.parentElement.parentElement;
  row.remove();
  H.fixLines(group);
  for (const c of document.querySelectorAll("[data-slot=page-count]")) c.textContent = "8";
}

export function newCustomerJob() {
  const from = H.other("work-orders/new-work-order-typed-in");
  const sheet = from.querySelector("[data-slot=item-sheet]");
  document.body.append(from.querySelector("[data-slot=sheet-overlay]"), sheet);
  H.puts([["New work order", "New customer job"], ["Add work order", "Add customer job"]], sheet);
  const fields = H.field("Agency", sheet).parentElement;
  const who = H.el("Tenant", sheet).closest("fieldset[aria-labelledby]");
  H.put("Tenant", "Customer", who);
  const mobile = H.field("Tenant's mobile", sheet);
  H.put("Tenant's mobile", "Mobile", mobile);
  H.field("Agency", sheet).remove();
  H.field("Property manager", sheet).parentElement.remove();
  const limit = H.field("Spending limit", sheet);
  limit.remove();
  const address = H.field("Property", sheet);
  H.put("Property", "Address", address);
  const work = H.field("What is wrong", sheet);
  H.put("What is wrong", "The work", work);
  const hint = work.querySelector("[placeholder]");
  hint.setAttribute("placeholder", "As the customer described it");
  const type = address.cloneNode(true);
  H.put("Address", "Type of work", type);
  // The three ways to price, as the crew choice is drawn on Book a visit.
  const price = address.cloneNode(true);
  H.put("Address", "Price", price);
  const radios = H.other("book-a-visit/book-a-visit").querySelector("[role=radiogroup]");
  H.puts(
    [
      ["Priya Shah, Van 3", "Call-out, then by the hour"],
      ["At this address then for M\u20112270, replace shower head and arm. M\u20112284 joins that visit: 45 min more.", "$95.00, then $110.00 an hour"],
      ["Dale Nguyen, Van 2", "Fixed price"],
      ["Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.", "One price, agreed before the visit"],
      ["Sam Okafor, Van 1", "Quote first"],
      ["Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.", "The customer accepts before work starts"],
    ],
    radios,
  );
  price.querySelector("[data-slot=select-trigger]").replaceWith(radios);
  const sw = H.other("jobs-settings/jobs-settings").querySelector("[role=switch]").parentElement.cloneNode(true);
  H.texts(sw).forEach((t) => (t.nodeValue = "Urgent"));
  fields.replaceChildren(who, mobile, address, work, sw, type, price);
}

// A quote to send, drawn as an invoice to send is.
export function quoteToSend() {
  const from = H.other("customer-jobs/customer-jobs");
  H.menu("Work orders");
  document.querySelector("[data-slot=tabs]").replaceWith(from.querySelector("[data-slot=tabs]"));
  const heads = [...document.querySelectorAll("[data-slot=page-header]")];
  const theirs = [...from.querySelectorAll("[data-slot=page-header]")];
  heads.forEach((h, i) => h.replaceWith(theirs[i] ?? theirs[0].cloneNode(true)));
  for (const c of document.querySelectorAll("[data-slot=page-count]")) c.textContent = "9";
  // The phone's copy of the list is not shown at this width.
  H.group("Invoices ready to send").parentElement.remove();
  const toQuote = H.group("Invoices ready to send");
  H.rows(toQuote).slice(1).forEach((r) => r.remove());
  H.fixLines(toQuote);
  H.puts(
    [
      ["Invoices ready to send", "To quote"],
      ["Running toilet, inlet valve replaced", "Replace the hot water unit with a heat pump"],
      ["17 Albermarle Street \u00b7 Inner West WO\u201148152", "8 Cecily Street, Lilyfield \u00b7 Dimitri Kostas"],
      ["$214.50, within the $300 limit", "Sam looked Mon, quote not sent"],
      ["Invoices waiting on a job report", "Quote sent"],
      ["Garden tap leaking at the wall", "Repipe the laundry in copper"],
      ["3/41 Wardell Road \u00b7 Cooks River M\u20112266", "61 Renwick Street, Leichhardt \u00b7 Angela Russo"],
      ["$185.00, job report not sent", "$2,310.00, sent Thu 3 Dec, opened"],
      ["Email to", "Text and email to"],
      ["accounts@innerwest.example, copy to Hannah Lim", "Dimitri Kostas, 0418 555 233 and dimitri.kostas@example.com"],
      ["Spending limit on WO\u201148152", "Deposit"],
      ["$300. This invoice is $85.50 under it. The job report went to Hannah Lim on Fri 4 Dec.", "10% when the quote is accepted, $462.00. The balance when the work is done."],
      ["Tax invoice", "Quote"],
      ["INV\u20111042 \u00b7 8 December 2026", "Q\u20110214 \u00b7 8 December 2026"],
      ["Bill to", "Quote for"],
      ["Agency's work order", "Valid until"],
      ["Work done", "The work"],
      ["Call-out and first half hour", "Heat pump hot water unit, 250 L"],
      ["$95.00", "$3,150.00"],
      ["30 minutes at $110.00 an hour", "6 hours at $110.00 an hour"],
      ["$55.00", "$660.00"],
      ["Cistern inlet valve", "Tempering valve and fittings"],
      ["1 at $38.00", "1 at $210.00"],
      ["$38.00", "$210.00"],
      ["Flexi hose 300 mm", "Take away the old unit"],
      ["1 at $7.00", "1 at $180.00"],
      ["$7.00", "$180.00"],
      ["$195.00", "$4,200.00"],
      ["$19.50", "$420.00"],
      ["$214.50", "$4,620.00"],
      ["Change the invoice", "Change the quote"],
      ["Send invoice to Inner West Property Co", "Send quote to Dimitri Kostas"],
    ],
  );
  const dd = (dt) => H.el(dt).parentElement.querySelector("dd");
  dd("Quote for").textContent = "Dimitri Kostas\n8 Cecily Street\nLilyfield NSW 2040";
  dd("Valid until").textContent = "7 January 2027";
  dd("Property").textContent = "8 Cecily Street\nLilyfield";
  dd("The work").textContent = "Replace the gas hot water unit with a 250 L heat pump";
  // The deposit and the balance, under the total.
  const subtotal = H.up(H.el("Subtotal"), (x) => x.className.includes("self-stretch") && x.querySelector(".text-right") && x.className.includes("flex-col"));
  const total = H.up(H.el("Total, including GST"), (x) => x.parentElement === subtotal.parentElement);
  const deposit = subtotal.cloneNode(true);
  H.puts([["Subtotal", "Deposit when you accept, 10%"], ["$4,200.00", "$462.00"]], deposit);
  const balance = subtotal.cloneNode(true);
  H.puts([["Subtotal", "Balance when the work is done"], ["$4,200.00", "$4,158.00"]], balance);
  total.after(deposit, balance);
  const terms = H.all("Due 7 January 2027, 30 days from the invoice date. Pay by bank transfer to Marsh Plumbing & Gas, BSB 062 000, account 1234 5678, quoting INV\u20111042.")[0];
  terms.textContent = "A fixed price, including GST. Work that is not listed is priced as a variation and starts only when you accept it. Accept by the link in this message.";
}

// The Customer jobs list after the quote went: the job is under Quote sent, with undo.
export function quoteSent() {
  const row = H.row("Replace the hot water unit with a heat pump");
  H.puts([["Sam looked Mon", "Sent today 9:20 am"], ["Quote to write", "$4,620.00, no answer yet"]], row);
  const from = H.group("To quote");
  const to = H.group("Quote sent");
  to.children[1].prepend(row);
  from.remove();
  H.fixLines(to);
  const toast = H.other("work-orders/tenant-texted-with-undo").querySelector("[data-sonner-toaster]").parentElement;
  H.put("Text sent to Jack Morrison", "Quote sent to Dimitri Kostas", toast);
  document.body.append(toast);
}

// A quoted job under way: paid in stages, with a variation the customer has not accepted yet.
// It is the work order's own page, where asking an agency to go over its limit is drawn.
export function quotedJob() {
  H.tab("Customer jobs");
  for (const head of document.querySelectorAll("header")) {
    if (!head.textContent.includes("Hot water unit past repair")) continue;
    H.puts([["Work orders", "Customer jobs"], ["Hot water unit past repair, replace", "Bathroom renovation, plumbing"]], head);
  }
  for (const s of H.all("Waiting on agency \u00b7 6/30 Stanmore Road, Stanmore \u00b7 Inner West WO\u201148177")) s.textContent = "Waiting on customer \u00b7 33 Albert Street, Petersham \u00b7 Fiona Walsh";
  // The steps a quoted job goes through.
  const steps = [["Order", "Enquiry", "Mon 16 Nov"], ["Access", "Quote", "Wed 18 Nov"], ["First visit", "Accepted", "Fri 20 Nov"], ["Approval", "Work", "Stage 2 of 3"], ["Work", "Finished"], ["Report", "Invoice"], ["Invoice", "Paid"]];
  for (const mark of H.all("Approval")) {
    const bar = H.up(mark, (x) => H.all("Order", x).length > 0);
    const found = steps.map(([old]) => H.all(old, bar)[0]);
    steps.forEach(([, label, when], i) => {
      if (!found[i]) return;
      const sub = found[i].nextElementSibling;
      found[i].textContent = label;
      if (sub && when) sub.textContent = when;
    });
  }
  for (const b of H.all("Waiting on agency")) b.textContent = "Waiting on customer";
  for (const s of H.all("6/30 Stanmore Road, Stanmore \u00b7 Inner West WO\u201148177")) s.textContent = "33 Albert Street, Petersham \u00b7 Fiona Walsh";
  H.puts([
    ["Asked Marcus Reid on Mon 7 Dec, 2:15 pm. No answer yet.", "Asked Fiona Walsh on Mon 7 Dec, 2:15 pm. No answer yet. The shower waste is not replaced until she accepts."],
    ["Emailed Marcus Reid to approve $1,840.00, over the $500 limit", "Texted Fiona Walsh to accept $620.00 on top of the quote"],
    ["with Sam's 4 photos", "with Priya's 2 photos"],
    ["Hi Marcus, the hot water unit at 6/30 Stanmore Road is rusted through at the base and can't be repaired. A new 250 L electric unit with a tempering valve, fitted, is $1,840.00 including GST. Photos attached. OK to go ahead?", "Hi Fiona, the old shower waste is cracked at the slab edge and has to be replaced before the tiler starts. That is $620.00 including GST on top of your quote. Photos and the link to accept are in the email."],
    ["Second email to Marcus Reid, property manager at Inner West Property Co", "Second text to Fiona Walsh"],
    ["WO\u201148177: $1,840.00 to approve at 6/30 Stanmore Road", "Variation 1: $620.00 to accept at 33 Albert Street"],
    ["Hi Marcus, following up on the hot water unit at 6/30 Stanmore Road. Lucy Fraser has had no hot water since Thursday. A new 250 L electric unit with a tempering valve, fitted, is $1,840.00 including GST against the $500 limit. We can fit it tomorrow if it is approved today. OK to go ahead?", "Hi Fiona, following up on the cracked shower waste. Replacing it is $620.00 including GST on top of your quote. The tiler is booked for Friday, so we need your answer by Wednesday to keep that day."],
    ["With Sam's 4 photos", "With Priya's 2 photos"],
    ["Email Marcus Reid", "Text Fiona Walsh"],
    ["What is wrong", "The work"],
    ["From Marcus Reid, Fri 4 Dec", "From the quote, accepted Fri 20 Nov"],
    ["No hot water at 6/30 Stanmore Rd since Thursday. Please attend.", "Plumbing for the bathroom renovation: strip out, rough-in, fit-off. $8,400.00 including GST, paid in three stages."],
    ["What Sam found, Mon 7 Dec", "What Priya found, Mon 7 Dec"],
    ["Unit rusted through at the base, about 14 years old. Not worth repairing. A new 250 L electric unit with a tempering valve, fitted, is $1,840.00 including GST.", "Shower waste cracked at the slab edge. It has to be replaced before the floor is tiled. $620.00 including GST."],
    ["Mon 7 Dec, 10:30 to 11:15 am", "Mon 7 Dec, 7 to 11 am"],
    ["Sam Okafor \u00b7 Van 1", "Priya Shah \u00b7 Van 3"],
    ["Looked and quoted", "Rough-in"],
    ["45 min", "4 h"],
    ["4 photos", "2 photos"],
    ["People on this work order", "People on this job"],
  ]);
  for (const f of H.all("$500")) H.put("Spending limit", "Quote", f.parentElement);
  H.puts([["Spending limit", "Variation 1"], ["Quoted to fix", "Variation"], ["Over by", "New total"], ["$500", "$8,400"], ["$1,840", "$620"], ["$1,340", "$9,020"]]);
  // The bar under the three figures compares a quote with a limit; a variation has none.
  for (const f of H.all("$8,400")) f.parentElement.parentElement.nextElementSibling.remove();
  for (const s of H.all("$9,020")) s.className = H.el("$8,400").className;
  // Payments in stages, where the job report and invoice were.
  const stages = [
    ["Deposit, 10%", "When the quote was accepted", "$840.00, paid Fri 20 Nov"],
    ["After the rough-in, 30%", "Invoice INV\u20111031", "$2,520.00, paid Tue 8 Dec"],
    ["When the work is done, 60%", "Not invoiced yet", "$5,040.00"],
    ["Variation 1", "Not accepted yet", "$620.00"],
  ];
  for (const heading of H.all("Job report and invoice")) {
    const pay = heading.parentElement.parentElement;
    const like = H.rows(pay)[0];
    pay.children[1].replaceChildren(
      ...stages.map(([title, sub, amount]) => {
        const r = like.cloneNode(true);
        H.puts([["Job report", title], ["Photos and notes to Marcus Reid", sub], ["Work not done yet", amount]], r);
        return r;
      }),
    );
    heading.textContent = "Payments";
    H.fixLines(pay);
  }
  // The people: a customer and an address, no agency, tenant or landlord.
  for (const label of ["Agency", "Tenant", "Landlord"]) {
    for (const el of H.all(label)) {
      let card = H.up(el, (x) => /(^| )flex( |$)/.test(x.className) && x.className.includes("gap-3") && !x.className.includes("flex-col"));
      while (card.parentElement.children.length === 1) card = card.parentElement;
      card.remove();
    }
  }
  H.puts([
    ["Property manager", "Customer"],
    ["Marcus Reid", "Fiona Walsh"],
    ["0411 555 207", "0402 555 671"],
    ["6/30 Stanmore Road, Stanmore", "33 Albert Street, Petersham"],
    ["Unit in the laundry cupboard. Visitor parking at the rear.", "Side gate. Dog in the yard, ring first."],
    ["2 earlier jobs here", "1 earlier job here"],
  ]);
}

// ---- Flow 13 ----

// Jobs settings with the choices a business of any trade makes: its trade and its word for the
// people who do the work, whether other businesses order work from it, quotes, and out-of-hours prices.
export function jobsSettingsForEveryTrade() {
  const section = (title) => [...document.querySelectorAll("h2")].find((h) => H.norm(h.textContent) === title).parentElement;
  const sentenceLike = H.up(H.el("A visit's window is"), (x) => x.className.includes("py-1"));
  const switchLike = H.up(H.el("Text them again when the plumber is on the way."), (x) => x.className.includes("py-1"));
  const sentence = (before, value, after = "") => {
    const r = sentenceLike.cloneNode(true);
    H.put("A visit's window is", before, r);
    for (const v of r.querySelectorAll("[data-slot=select-value]")) {
      v.textContent = value;
      v.parentElement.style.width = "auto";
    }
    const tail = H.el("long.", r);
    if (after) tail.textContent = after;
    else tail.remove();
    return r;
  };
  const toggle = (words, note) => {
    const r = switchLike.cloneNode(true);
    H.put("Text them again when the plumber is on the way.", words, r);
    if (note) {
      const n = H.el("The text gives the day, the window and the plumber's name.").cloneNode(true);
      n.textContent = note;
      r.append(n);
    }
    return r;
  };
  const make = (title, rows) => {
    const sec = section("Visits").cloneNode(true);
    sec.querySelector("h2").textContent = title;
    sec.children[1].replaceChildren(...rows);
    return sec;
  };
  section("Work orders").before(
    make("The business", [sentence("Our trade is", "Plumbing and gas"), sentence("The person who does the work is called a", "plumber")]),
  );
  section("Work orders").children[1].prepend(toggle("Other businesses order work from us.", "Agencies, by work order. Strata managers, builders and insurers can be added."));
  section("Visits").children[1].prepend(sentence("First ask for a time by", "text"));
  section("Job reports and invoices").before(
    make("Quotes", [
      sentence("A quote is valid for", "30 days"),
      sentence("Ask for a deposit of", "10%", "when a quote is accepted."),
      toggle("A bigger job can be paid in stages, set on its quote."),
      toggle("Work that is not on the quote waits until the customer accepts it."),
    ]),
  );
  // Saved messages are edited on their own page (the owner, 2026-12-22). That page is drawn with
  // the message writer, in the message-composer branch; this row is the way to it.
  const saved = toggle("Saved messages", "Texts the team starts from, such as offering two times or running late.");
  saved.querySelector("[role=switch]")?.remove();
  saved.dataset.name = "saved messages";
  saved.style.cursor = "pointer";
  const count = document.createElement("span");
  count.className = "text-sm text-muted-foreground";
  count.style.marginLeft = "auto";
  count.textContent = "6 \u203A";
  (saved.firstElementChild ?? saved).append(count);
  section("Visits").after(make("Texts", [saved]));
  section("Prices").children[1].append(
    sentence("Out of hours, the call-out costs", "$180.00"),
    sentence("Out of hours, a plumber's labour costs", "$165.00", "an hour."),
    sentence("Out of hours is", "after 5 pm, weekends and public holidays"),
  );
}

// A business with no work from agencies: an electrician. No Work orders tab, one list called Jobs.
export function electricianRows() {
  window.JOBS = [
    ["New enquiries", [
      ["Power out in half the house", "Greg Hollis", "12 Wattle Street, Bexley", "Rang today 7:15 am", "Call-out, then by the hour", "Urgent"],
      ["Fit two ceiling fans", "Mei Ling Chow", "4/9 Harrow Road, Kogarah", "Web form Mon", "Fixed price, $390.00"],
    ]],
    ["To quote", [["Switchboard upgrade and safety switches", "Paul Sorensen", "31 Queen Victoria Street, Bexley", "Kim looked Mon", "Quote to write"]]],
    ["Quote sent", [["Wire the granny flat", "Tania Haddad", "18 Forest Road, Arncliffe", "Sent Thu 3 Dec, opened", "$6,930.00, no answer yet"]]],
    ["To book", [["Car charger in the garage", "Arjun Mehta", "7 Gloucester Road, Hurstville", "Accepted Mon", "$1,980.00, deposit paid"]]],
    ["Visit booked", [["Downlights through the house, 22", "Sophie Brandt", "55 Stoney Creek Road, Bexley", "Thu 10 and Fri 11 Dec", "$2,640.00, deposit paid"]]],
    ["Work done, to invoice", [
      ["Oven circuit replaced", "Luca Ferraro", "2 Bayview Street, Arncliffe", "Work done Mon by Kim", "$318.00, by the hour"],
      ["Smoke alarms tested, 4", "Carss Park Preschool", "80 Carwar Avenue, Carss Park", "Work done Mon by Ali", "$220.00, fixed price"],
    ]],
  ];
}
export function jobsWithoutWorkOrders() {
  const strip = H.up(document.querySelector("[data-slot=tabs]"), (x) => x.tagName === "NAV" || x.className.includes("border-b"));
  strip.remove();
  H.puts([["Marsh Plumbing & Gas", "Bright Spark Electrical"], ["Jo Marsh", "Kim Tran"], ["JM", "KT"]]);
  for (const b of document.querySelectorAll("[data-slot=sidebar-menu-button]")) {
    if (H.norm(b.textContent) === "Work orders") H.put("Work orders", "Jobs", b);
    if (H.norm(b.textContent) === "Properties") b.remove();
  }
  for (const h of document.querySelectorAll("[data-page-title]")) h.textContent = "Jobs";
  H.put("New customer job", "New job");
}

// ---- Flow 2 ----

// Booking whole days for a bigger job: the same panel, with days where the window was.
export function bookDays() {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  const grace = H.el("Grace O'Neill", sheet);
  const told = H.up(H.el("Nadia Haddad", sheet), (x) => x.parentElement.contains(grace));
  told.remove();
  H.puts(
    [
      ["Book a visit for Grace O'Neill", "Book days for Fiona Walsh"],
      ["104 Illawarra Road, Marrickville \u00b7 Leak under the bathroom vanity \u00b7 Cooks River M\u20112284", "33 Albert Street, Petersham \u00b7 Bathroom renovation, plumbing \u00b7 stage 2 of 3"],
      ["Plumbing repair", "Bathroom fit-off"],
      ["Window", "Days"],
      ["Thu 10 Dec, 12 to 2 pm", "Thu 10 and Fri 11 Dec"],
      ["Grace agreed this by text today at 8:41 am.", "Agreed by text on Mon."],
      ["At this address then for M\u20112270, replace shower head and arm. M\u20112284 joins that visit: 45 min more.", "Did the rough-in here on Mon. Free both days."],
      ["Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.", "Free on Fri. 4 visits on Thu would have to move."],
      ["Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.", "Free both days."],
      ["45 min", "2 days"],
      ["Grace O'Neill", "Fiona Walsh"],
      ["Tenant \u00b7 text to 0447 555 126", "Customer \u00b7 text to 0402 555 671"],
      ["Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.", "Hi Fiona, you're booked: Marsh Plumbing & Gas will be at 33 Albert Street on Thu 10 and Fri 11 Dec, from 7 am each day, to fit off the bathroom. Reply here if you need to change it."],
      ["Book visit and tell Grace and Nadia", "Book 2 days and tell Fiona"],
    ],
    sheet,
  );
}

// ---- Flow 6 ----

// The last invoice of a quoted job: the quote's lines, with the deposit already paid taken off.
// spec.sent: the screen after it has been sent.
export function quotedInvoice(spec) {
  if (spec?.sent) {
    H.puts([
      ["Running toilet, inlet valve replaced", "Hot water unit replaced with a heat pump"],
      ["17 Albermarle Street \u00b7 Inner West WO\u201148152", "8 Cecily Street, Lilyfield \u00b7 Dimitri Kostas, customer"],
      ["$214.50, due 7 January 2027", "$4,158.00, due 29 December 2026"],
      ["Invoice INV\u20111042 emailed to accounts at Inner West Property Co, copy to Hannah Lim", "Invoice INV\u20111049 emailed to Dimitri Kostas, with a text to 0418 555 233"],
      ["Jo Marsh \u00b7 Today, 10:32 am \u00b7 due 7 January 2027", "Jo Marsh \u00b7 Today, 10:32 am \u00b7 due 29 December 2026"],
      ["Invoice INV\u20111042 sent to Inner West Property Co", "Invoice INV\u20111049 sent to Dimitri Kostas"],
    ]);
  } else {
    H.group("Invoices ready to send").parentElement.remove();
    H.puts([
      ["Running toilet, inlet valve replaced", "Hot water unit replaced with a heat pump"],
      ["17 Albermarle Street \u00b7 Inner West WO\u201148152", "8 Cecily Street, Lilyfield \u00b7 Dimitri Kostas, customer"],
      ["$214.50, within the $300 limit", "$4,158.00 after the deposit"],
      ["accounts@innerwest.example, copy to Hannah Lim", "dimitri.kostas@example.com, with a text to 0418 555 233"],
      ["Spending limit on WO\u201148152", "Quote Q\u20110214"],
      ["$300. This invoice is $85.50 under it. The job report went to Hannah Lim on Fri 4 Dec.", "$4,620.00, accepted Wed 9 Dec. No variations. The deposit of $462.00 was paid by card the same day."],
      ["Send invoice to Inner West Property Co", "Send invoice to Dimitri Kostas"],
    ]);
  }
  // The invoice itself reads the same on both.
  H.puts([
    ["INV\u20111042 \u00b7 8 December 2026", "INV\u20111049 \u00b7 15 December 2026"],
    ["Agency's work order", "Quote"],
    ["Call-out and first half hour", "Heat pump hot water unit, 250 L"],
    ["$95.00", "$3,150.00"],
    ["30 minutes at $110.00 an hour", "6 hours at $110.00 an hour"],
    ["$55.00", "$660.00"],
    ["Cistern inlet valve", "Tempering valve and fittings"],
    ["1 at $38.00", "1 at $210.00"],
    ["$38.00", "$210.00"],
    ["Flexi hose 300 mm", "Take away the old unit"],
    ["1 at $7.00", "1 at $180.00"],
    ["$7.00", "$180.00"],
    ["$195.00", "$4,200.00"],
    ["$19.50", "$420.00"],
    ["$214.50", "$4,620.00"],
  ]);
  const dd = (dt) => H.el(dt).parentElement.querySelector("dd");
  dd("Bill to").textContent = "Dimitri Kostas\n8 Cecily Street\nLilyfield NSW 2040";
  dd("Quote").textContent = "Q\u20110214\nAccepted 9 December 2026";
  dd("Property").textContent = "8 Cecily Street\nLilyfield";
  dd("Work done").textContent = "Mon 14 Dec 2026\nSam Okafor\nGas hot water unit replaced with a 250 L heat pump";
  const subtotal = H.up(H.el("Subtotal"), (x) => x.className.includes("self-stretch") && x.querySelector(".text-right") && x.className.includes("flex-col"));
  const total = H.up(H.el("Total, including GST"), (x) => x.parentElement === subtotal.parentElement);
  const paid = subtotal.cloneNode(true);
  H.puts([["Subtotal", "Deposit paid 9 December 2026"], ["$4,200.00", "$462.00"]], paid);
  const owing = total.cloneNode(true);
  H.puts([["Total, including GST", "To pay"], ["$4,620.00", "$4,158.00"]], owing);
  total.after(paid, owing);
  const terms = H.all("Due 7 January 2027, 30 days from the invoice date. Pay by bank transfer to Marsh Plumbing & Gas, BSB 062 000, account 1234 5678, quoting INV\u20111042.")[0];
  terms.textContent = "Due 29 December 2026, 14 days from the invoice date. Pay by card from the link in the email, or by bank transfer to Marsh Plumbing & Gas, BSB 062 000, account 1234 5678, quoting INV\u20111049.";
}

// The deposit on one quote (the owner, 2026-12-22): it starts from the business's usual deposit
// in Jobs settings and can be changed here to another per cent, a dollar amount, or none. Over a
// state's limit for home building work it warns and still sends, because the limit depends on the job.
//   spec: { value, amount, balance, hint, warn, open: [choices], row: the words on the quote's deposit line }
export function quoteDeposit(spec) {
  const settings = H.other("jobs-settings/jobs-settings");
  const like = H.up(H.el("A visit's window is", settings), (x) => x.className.includes("py-1"));
  for (const label of [...document.querySelectorAll("dt")].filter((e) => H.norm(e.textContent) === "Deposit")) {
    const was = label.nextElementSibling;
    const row = like.cloneNode(true);
    H.put("A visit's window is", spec.lead ?? "Ask for a deposit of", row);
    H.el("long.", row).textContent = spec.tail ?? `when the quote is accepted, ${spec.amount}.`;
    const trigger = row.querySelector("[role=combobox]") ?? row.querySelector("button");
    for (const v of row.querySelectorAll("[data-slot=select-value]")) v.textContent = spec.value;
    trigger.style.width = "auto";
    trigger.dataset.name = "deposit on this quote";
    const box = document.createElement("dd");
    box.className = "flex flex-col gap-1 self-stretch";
    box.append(row);
    const note = (words, strong) => {
      const p = document.createElement("p");
      p.className = strong ? "text-sm text-foreground" : "text-sm text-muted-foreground";
      p.textContent = words;
      box.append(p);
    };
    if (spec.hint) note(spec.hint);
    if (spec.warn) {
      const w = document.createElement("div");
      w.setAttribute("role", "status");
      w.dataset.name = "deposit over the limit";
      // The design system's warning box, as the Alert part's warning draws it.
      w.className = "flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-sm self-stretch";
      w.style.cssText = "background:var(--warning-bg);border-color:var(--warning-border);color:var(--warning-foreground)";
      w.innerHTML = `<span class="font-medium"></span><span></span>`;
      w.children[0].textContent = spec.warn[0];
      w.children[1].textContent = spec.warn[1];
      box.append(w);
    }
    if (spec.open) {
      const wrap = trigger.parentElement;
      const holder = document.createElement("span");
      holder.style.cssText = "position:relative;display:inline-flex";
      trigger.before(holder);
      holder.append(trigger);
      const menu = document.createElement("div");
      menu.setAttribute("role", "listbox");
      menu.dataset.name = "deposit choices";
      menu.className = "absolute z-50 flex flex-col rounded-md border border-border bg-popover text-popover-foreground p-1 shadow-md text-sm";
      menu.style.cssText = "top:calc(100% + 4px);left:0;min-width:15rem";
      for (const [words, side] of spec.open) {
        const o = document.createElement("button");
        o.type = "button";
        o.setAttribute("role", "option");
        o.className = `flex items-center justify-between gap-6 rounded-sm px-2 py-1.5 text-left hover:bg-accent ${words === spec.value ? "bg-accent" : ""}`;
        o.innerHTML = `<span></span><span class="text-xs text-muted-foreground"></span>`;
        o.children[0].textContent = words;
        o.children[1].textContent = side ?? "";
        menu.append(o);
      }
      holder.append(menu);
      void wrap;
    }
    was.replaceWith(box);
  }
  if (spec.row) {
    for (const e of H.all("Deposit when you accept, 10%")) e.textContent = spec.row[0];
    H.puts([["$462.00", spec.row[1]], ["$4,158.00", spec.row[2]]]);
    if (!spec.row[1]) for (const e of H.all(spec.row[0])) H.up(e, (x) => x.querySelector(".text-right")).remove();
  }
}

// ---- Every form ----

// The rule the owner asked for on 22 December, the same on every form (it matches the gym CRM
// mock-ups, where the rule is being written down for all products): each field says "required" or
// "optional" in small grey words beside its label, and a person who is added has a First name
// (required) and a Last name (optional), never one Name field.
//   need:   { label: "required" | "optional" | "none" }, the one list for every form
//   people: [{ field: the one name field's label, title: the words over the two names, titleNeed?, pair?: [label, label] }]
//           pair puts two fields side by side after the names, to keep the form's height.
export function formMarks(spec) {
  const mark = (label, need) => {
    const s = document.createElement("span");
    s.className = "text-xs text-muted-foreground";
    s.style.fontWeight = "400";
    // Only an optional field is marked (the owner, 2026-12-22); a required one has no mark.
    if (need !== "optional") return;
    s.textContent = "(optional)";
    label.append(s);
  };
  const labels = (words) => [...document.querySelectorAll("[data-slot=field-label]")].filter((l) => H.norm(l.firstChild?.nodeValue ?? l.textContent) === words);
  const over = spec.pages?.[spec.src] ?? {};
  const needs = { ...spec.need, ...over.need };
  // A form that asks for the two names already: its boxes get the ids the recordings type into.
  for (const words of ["First name", "Last name"])
    for (const l of labels(words)) {
      l.dataset.marked = "";
      const input = l.closest("[data-slot=field]")?.querySelector("input");
      if (!input || input.id.endsWith("-name")) continue;
      input.id = `${input.id || "person"}-${words.replace(" ", "-").toLowerCase()}`;
      l.setAttribute("for", input.id);
    }
  for (const person of spec.people ?? []) {
    const optional = (over.optionalPeople ?? []).includes(person.field);
    for (const label of labels(person.field)) {
      const field = label.closest("[data-slot=field]");
      // A person picked from a list is not being added: that field keeps its one label.
      if (!field.querySelector("input[data-slot=input]")) continue;
      const row = field.parentElement;
      const twoCol = row.children.length === 2 && row.className.includes("gap-3") && !row.className.includes("flex-col");
      const first = field;
      const last = field.cloneNode(true);
      const setLabel = (f, words, need) => {
        const l = f.querySelector("[data-slot=field-label]");
        l.textContent = words;
        l.dataset.marked = "";
        mark(l, need);
        const input = f.querySelector("input");
        const id = `${input.id || "person"}-${words.replace(" ", "-").toLowerCase()}`;
        input.id = id;
        l.setAttribute("for", id);
        input.setAttribute("placeholder", "");
      };
      const whole = (first.querySelector("input").getAttribute("value") || "").trim();
      // The family name is the last word: "Hui Min Tan" is Hui Min, then Tan.
      const cut = whole.lastIndexOf(" ");
      setLabel(first, "First name", optional ? "optional" : "required");
      setLabel(last, "Last name", "optional");
      first.querySelector("input").setAttribute("value", cut < 0 ? whole : whole.slice(0, cut));
      last.querySelector("input").setAttribute("value", cut < 0 ? "" : whole.slice(cut + 1));
      const title = label.cloneNode(false);
      title.removeAttribute("for");
      title.textContent = person.title;
      title.dataset.people = "";
      const names = document.createElement("div");
      names.className = "flex gap-3 items-start self-stretch";
      for (const f of [first, last]) f.className = f.className.replace("self-stretch", "min-w-0 flex-1").replace(/\bw-full\b(?= flex-col)/, "w-full");
      const block = document.createElement("div");
      block.className = "flex flex-col gap-1.5 self-stretch";
      if (twoCol) {
        const other = [...row.children].find((c) => c !== field);
        row.before(block);
        names.append(first, last);
        block.append(title, names);
        other.className = other.className.replace("min-w-0 flex-1", "self-stretch");
        row.replaceWith(other);
        block.after(other);
      } else {
        field.before(block);
        names.append(first, last);
        block.append(title, names);
      }
      if (person.pair) {
        const [a, b] = person.pair.map((words) => labels(words)[0].closest("[data-slot=field]"));
        const pair = document.createElement("div");
        pair.className = "flex gap-3 items-start self-stretch";
        a.before(pair);
        for (const f of [a, b]) {
          f.className = f.className.replace("self-stretch", "min-w-0 flex-1");
          pair.append(f);
        }
      }
    }
  }
  // Every label left on the page is marked from the one list, so the same field reads the same
  // on every form. A label the list does not know stops the build.
  for (const l of document.querySelectorAll("[data-slot=field-label]")) {
    if (l.querySelector("span.text-xs, [data-slot=field-optional]") || "marked" in l.dataset) continue;
    l.dataset.marked = "";
    const words = H.norm(l.textContent);
    if ("people" in l.dataset) continue;
    const need = needs[words] ?? Object.entries(needs).find(([k]) => (k.endsWith("*") && words.startsWith(k.slice(0, -1))) || (k.startsWith("*") && words.endsWith(k.slice(1))))?.[1];
    if (!need) throw new Error(`no required or optional mark for the field "${words}"`);
    if (need !== "none") mark(l, need);
  }
  // A rarely used optional field that is empty waits behind a small link, so the form starts short.
  for (const [words, link] of Object.entries(spec.later ?? {})) {
    for (const l of labels(words)) {
      const field = l.closest("[data-slot=field]");
      const input = field.querySelector("input, textarea");
      const value = field.querySelector("[data-slot=select-value]");
      const filled = input ? (input.getAttribute("value") || input.textContent || "").trim() : value ? !("placeholder" in value.dataset) && H.norm(value.textContent) : true;
      if (filled) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "self-start text-sm font-medium text-foreground underline-offset-4 hover:underline";
      b.textContent = `+ ${link}`;
      field.replaceWith(b);
    }
  }
  // The button is always active: what is missing is said at its field when the button is pressed.
  if ((spec.active ?? []).includes(spec.src)) for (const b of document.querySelectorAll("button[disabled]")) b.removeAttribute("disabled");
  // Two fields side by side whose label no longer fits on one line go one under the other.
  for (const l of document.querySelectorAll("[data-slot=field-label]")) {
    const row = l.closest("[data-slot=field]")?.parentElement;
    if (!row || row.children.length !== 2 || !/\bflex\b/.test(row.className) || row.className.includes("flex-col")) continue;
    if (l.offsetHeight === 0 || l.offsetHeight < 30) continue;
    row.className = row.className.replace("items-start", "") + " flex-col";
    for (const f of row.children) f.className = f.className.replace("min-w-0 flex-1", "self-stretch");
  }
}

// What every field on every form says. "*" at the end matches a label that starts that way.
export const FORMS = {
  people: [
    { field: "Tenant", title: "Tenant" },
    { field: "Customer", title: "Customer" },
    { field: "Property manager", title: "Property manager" },
    { field: "Landlord", title: "Landlord" },
  ],
  need: {
    // A work order
    Agency: "required",
    "Property manager": "optional",
    "Agency's number": "optional",
    Property: "required",
    "What is wrong": "required",
    "Tenant's mobile": "required",
    "Spending limit": "optional",
    // A customer job
    Mobile: "required",
    Address: "required",
    "The work": "required",
    "Type of work": "required",
    Price: "required",
    // Arranging a time and booking
    "Time to offer": "required",
    "Second time to offer": "optional",
    Window: "required",
    Days: "required",
    Length: "required",
    "*'s mobile": "required",
    Reason: "required",
    // Over the limit, the report, getting paid
    "Amount to approve": "required",
    "What to tell *": "required",
    Recommendations: "optional",
    "Amount paid": "required",
    "Date paid": "required",
    "How it was paid": "required",
    // An agency, a property
    "Agency name": "required",
    Suburb: "optional",
    "Payment terms": "required",
    "Usual spending limit": "required",
    "Accounts email": "required",
    "Property manager's mobile": "optional",
    "Property manager's email": "required",
    "Getting in": "optional",
    // Stock
    From: "required",
    To: "required",
    Part: "required",
    "How many": "required",
    "Place to count": "required",
    "Counted by": "required",
    // The team
    Who: "required",
    Day: "required",
    Starts: "required",
    Finishes: "required",
    "Unpaid break": "optional",
    Where: "optional",
    Kind: "required",
    "First day": "required",
    "Last day": "required",
    Cover: "optional",
  },
  // Optional and rarely used: behind "+ Add ..." until it has something in it.
  later: {
    "Second time to offer": "Add a second time",
    "Property manager's mobile": "Add mobile",
    "Getting in": "Add access notes",
    Recommendations: "Add recommendations",
    Cover: "Add who covers",
    Suburb: "Add suburb",
  },
  active: ["job-report/no-photo-of-the-finished-work", "transfers/refused-the-van-does-not-have-that-many"],
  // A property can be the owner's own home, so nobody on it has to be named.
  pages: {
    "properties/new-property": { optionalPeople: ["Landlord", "Tenant"], need: { Agency: "optional", "Tenant's mobile": "optional" } },
  },
};

// ---- Texts ----

// Wherever a screen writes or shows a text, the page's own bubbles and text box give way to the
// shared message writer (the owner, 2026-12-22): the conversation with that person, oldest first,
// and the box to write the next text under it. The parts are drawn by the message writer's own
// code (messages/message-writer.js), loaded by build.mjs before this runs.
//   spec.me, spec.business: who is writing. spec.saved: the saved messages the bookmark offers.
export function messageWriter(spec) {
  const first = (name) => name.split(" ")[0];
  const text = (e) => H.norm(e?.textContent ?? "");
  const isBubble = (e) => e.matches?.("div.flex-col") && e.children.length === 2 && /\bw-66\b/.test(e.firstElementChild.className) && e.lastElementChild.matches("span.text-xs");
  const isDraft = (e) => e.matches?.("div.flex-col") && /^(Second text|Text) to /.test(text(e.firstElementChild)) && e.children.length >= 2;
  const isCall = (e) => e.matches?.("div.flex") && e.children.length === 2 && /rounded-full/.test(e.firstElementChild.firstElementChild?.className ?? "") && /^(Called|Rang)/.test(text(e.lastElementChild));
  const isFailed = (e) => e.matches?.("[role=alert], div.grid") && /did not send/.test(text(e));
  const isActions = (e) => e.matches?.("div.flex") && [...e.querySelectorAll("button")].some((b) => /^Book /.test(text(b)));
  let n = 0;
  App.S.chats = {};
  const places = [...document.querySelectorAll("div")].filter((c) => [...c.children].some((k) => isBubble(k) || isDraft(k)));
  for (const place of places) {
    const kids = [...place.children];
    const draftEl = kids.find(isDraft);
    const to = draftEl ? text(draftEl.firstElementChild).replace(/^(Second text|Text) to /, "") : "";
    // Who it is with: the name in the panel's head, or in the draft's label.
    const headName = text(place.querySelector("span.text-sm.font-medium"));
    const name = (to.split(",")[0] || headName).trim();
    const mobile = (text(place).match(/0\d{3} \d{3} \d{2,3}/) ?? [""])[0];
    const msgs = [];
    let blocked = "";
    let above = "";
    let quoted = false;
    const gone = [];
    for (const k of kids) {
      if (isBubble(k)) {
        const out = /\bitems-end\b/.test(k.className);
        const [when, status] = text(k.lastElementChild).split(" · ");
        // A text quoted with only its sender under it (in a sheet) keeps that line and gets no box.
        if (!/\d [ap]m$/.test(when)) quoted = true;
        const [day, time] = when.includes(", ") ? when.split(", ") : ["Today", when];
        const m = { dir: out ? "out" : "in", day, time, text: text(k.firstElementChild) };
        if (out) Object.assign(m, { kind: "hand", by: spec.me, status: status ?? "Delivered" });
        msgs.push(m);
        gone.push(k);
      } else if (isCall(k)) {
        const [what, who] = [...k.lastElementChild.children].map(text);
        const day = (who.match(/· (.+),/) ?? [])[1] ?? "Today";
        msgs.push({ note: `${what} · ${who.replace(" · ", ", ")}`, day });
        gone.push(k);
      } else if (isFailed(k)) {
        const why = text(k.lastElementChild).split(". ")[0] + ".";
        const last = msgs.findLast((m) => m.dir === "out");
        if (last) Object.assign(last, { status: "Not sent", why });
        blocked = `Fix ${first(name)}'s mobile number, or call instead.`;
        gone.push(k);
      } else if (blocked && k.matches("[data-slot=field]")) gone.push(k);
      else if (k === draftEl) gone.push(k);
      else if (isActions(k)) {
        const book = [...k.querySelectorAll("button")].find((b) => /^Book /.test(text(b)));
        const agreed = text(book).replace(/^Book /, "");
        book.textContent = "Book the visit";
        book.dataset.size = "sm";
        book.className = KIT.cls["button/default/sm"];
        above = `<div class="mt-next" data-name="book the time agreed"><span>${P.esc(first(name))} agreed ${P.esc(agreed)}</span>${book.outerHTML}</div>`;
        gone.push(k);
      }
    }
    // The draft, with the details the box knows written as details.
    let draft = "";
    const details = {};
    if (draftEl && !blocked) {
      draft = text(draftEl.children[1]).replace(/(\w{3} \d+ \w{3}) between (\d+(?: [ap]m)?) and (\d+ [ap]m)/g, "$1 $2 to $3");
      const put = (key, group, v) => {
        if (!v || !draft.includes(v)) return;
        details[key] = { group, v };
        draft = draft.replace(new RegExp(`(^|[^\\w{])${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w}])`), `$1{${key}}`);
      };
      put("first name", "The person", first(name));
      put("asked by", "The job", (draft.match(/\. ([^.]+?) asked us to/) ?? [])[1]);
      const times = [...place.querySelectorAll("[data-slot=field] [role=combobox], [data-slot=field] button")].map((b) => text(b).replace(", ", " ")).filter((t) => /\d [ap]m$/.test(t));
      put("first time", "The job", times[0]);
      put("second time", "The job", times[1]);
      put("my name", "The business", spec.me);
      put("business", "The business", spec.business);
    }
    const key = `c${n++}`;
    App.S.chats[key] = { person: { name, mobile }, msgs, draft, details, saved: spec.saved, blocked };
    // A draft with its own button under it is sent from the box; a sheet keeps its own button.
    const ownSend = draftEl && [...draftEl.querySelectorAll("button")].find((b) => /^Send text/.test(text(b)));
    const box = document.createElement("div");
    box.className = "wt-chat self-stretch";
    if (quoted) box.innerHTML = MW.thread(App.S.chats[key]);
    else box.innerHTML = MW.chat(key, { head: false, above, send: !draftEl || ownSend ? "Send" : "", blockedAction: `<button type="button" data-slot="button" data-variant="outline" data-size="sm" class="${KIT.cls["button/outline/sm"]}">Fix the number</button>` });
    gone[0].before(box);
    for (const k of gone) k.remove();
  }
  // The phone app's pages: a label, the text in a box, and a button under them.
  for (const label of [...document.querySelectorAll("div[dir=auto]")].filter((e) => !e.children.length && /^Text to /.test(text(e)))) {
    const [name, mobile] = text(label).replace(/^Text to /, "").split(" · ");
    const outer = label.parentElement.parentElement;
    const button = outer.nextElementSibling;
    let draft = text(label.nextElementSibling);
    const details = {};
    const put = (key, group, v) => {
      if (!v || !draft.includes(v)) return;
      details[key] = { group, v };
      draft = draft.replace(v, `{${key}}`);
    };
    put("first name", "The person", first(name));
    put("business", "The business", spec.business);
    put("arrival time", "The job", (draft.match(/about (\d+:\d+ [ap]m)/) ?? [])[1]);
    const key = `c${n++}`;
    const msgs = [...(spec.history?.[name] ?? [])];
    // A text the press already sent (Start driving sends "on the way") is in the conversation, not the box.
    if (spec.sent) {
      msgs.push({ dir: "out", kind: "auto", from: spec.sent.from, day: "Today", time: spec.sent.time, text: MW.fill(draft, details), status: "Delivered" });
      draft = "";
    }
    App.S.chats[key] = { person: { name, mobile }, msgs, draft, details, saved: spec.saved, blocked: "" };
    const box = document.createElement("div");
    box.className = "wt-chat";
    box.style.alignSelf = "stretch";
    box.innerHTML = MW.chat(key, { head: false, send: "Send" });
    outer.replaceWith(box);
    if (button?.querySelector("button") && /^Send text/.test(text(button))) button.remove();
  }
  if (!n) throw new Error("no text on this screen");
}

export const TEXTS = {
  me: "Jo",
  business: "Marsh Plumbing & Gas",
  // What the customer has already been sent, on the technician's phone.
  history: {
    "Margaret Doyle": [
      { dir: "out", kind: "auto", from: "Visit booked", day: "Thu 3 Dec", time: "2:10 pm", text: "Marsh Plumbing & Gas: Your gas heater service is booked for Tue 8 Dec 9 to 11 am at 15 Crystal Street.", status: "Delivered" },
      { dir: "out", kind: "auto", from: "The day before", day: "Mon 7 Dec", time: "4:00 pm", text: "Marsh Plumbing & Gas: We'll see you tomorrow between 9 and 11 am for your gas heater service. Reply here if that no longer suits.", status: "Delivered" },
      { dir: "in", day: "Mon 7 Dec", time: "4:22 pm", text: "Thanks. The side gate is unlocked and the heater is in the lounge." },
    ],
    "Chloe Davies": [
      { dir: "out", kind: "auto", from: "Visit booked", day: "Mon 7 Dec", time: "5:05 pm", text: "Marsh Plumbing & Gas: Your visit for the kitchen mixer tap is booked for Tue 8 Dec 8 to 10 am at 88 Marion Street.", status: "Delivered" },
    ],
  },
  saved: [{ name: "Offer two times" }, { name: "Offer another time" }, { name: "Confirm the time" }, { name: "Running late" }],
};

// ---- Directions on the phone ----

// Start driving does not open maps (the owner, 2026-12-23, after a day the other way): the press
// sends the "on the way" text and stays in the app. Directions are a small map icon beside the address.

// The day's first screen, set to the visit the next screens show.
export function startDriveTo() {
  H.puts([
    ["First visit \u00b7 arrive by 6:27 am", "Next visit \u00b7 arrive by 8:00 am"],
    ["301 King Street, Newtown", "88 Marion Street, Leichhardt"],
    ["No hot water at the kitchen sink", "Blocked kitchen sink"],
    ["Window before 7 am \u00b7 12 min drive", "Window 8 to 10 am \u00b7 8 min drive"],
    ["Customer", "Tenant"],
    ["Leo Marchetti", "Chloe Davies"],
    ["0420 555 384", "0405 555 334"],
    ["Start driving to 301 King Street", "Start driving to 88 Marion Street"],
  ]);
}

// The first time only: which maps app, asked over the screen and remembered on this phone.
export function whichMaps() {
  const frame = document.getElementById("frame");
  frame.style.position = "relative";
  const row = (name) => `<button type="button" style="all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;width:100%;padding:16px;border-top:1px solid var(--border);font-size:17px;font-weight:500;cursor:pointer"><span>${name}</span><span style="color:var(--muted-foreground)">\u203A</span></button>`;
  const sheet = document.createElement("div");
  sheet.dataset.name = "which maps app";
  sheet.style.cssText = "position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;background:rgba(0,0,0,.4)";
  sheet.innerHTML = `<div role="dialog" aria-label="Open directions in" style="background:var(--background);color:var(--foreground);border-radius:20px 20px 0 0;padding:20px 16px 24px;display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif"><div style="font-size:20px;font-weight:700">Open directions in</div><div style="font-size:15px;color:var(--muted-foreground);margin:4px 0 14px">88 Marion Street, Leichhardt</div><div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--card)">${["Google Maps", "Apple Maps", "Waze"].map(row).join("").replace("border-top:1px solid var(--border);", "")}</div><div style="font-size:14px;color:var(--muted-foreground);margin-top:14px">You can change this in Account.</div></div>`;
  frame.append(sheet);
}

// A plain stand-in for the maps app, which is not ours to draw.
export function mapsStandIn() {
  const frame = document.getElementById("frame");
  frame.innerHTML = `<div data-name="the maps app, a stand-in" style="flex:1;display:flex;flex-direction:column;background:#e6e8eb;color:#1f2328;font-family:Inter,system-ui,sans-serif"><button type="button" style="all:unset;box-sizing:border-box;align-self:flex-start;margin:10px 12px;padding:6px 12px;border-radius:999px;background:#1f2328;color:#fff;font-size:13px;font-weight:600;cursor:pointer">\u2039 Back to Marsh Plumbing</button><div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-top:1px dashed #b4b9c0;border-bottom:1px dashed #b4b9c0;margin:0 12px;text-align:center"><div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#5c636b">Maps app</div><div style="font-size:15px;color:#5c636b">Directions to</div><div style="font-size:22px;font-weight:700">88 Marion Street, Leichhardt</div><div style="font-size:17px">8 min \u00b7 arrive 8:00 am</div></div><div style="padding:14px 12px;font-size:13px;color:#5c636b;text-align:center">Stand-in for Google Maps, Apple Maps or Waze</div></div>`;
}

// On the way: the text already sent, Arrived as the next press, and the map icon beside the address.
export function onTheWay() {
  const arrived = H.other("crew-app-my-day/arrived-at-a-visit");
  const main = H.up(H.el("Start visit", arrived), (x) => x.tagName === "BUTTON").parentElement.cloneNode(true);
  H.put("Start visit", "Arrived", main);
  const b = main.querySelector("button");
  b.removeAttribute("disabled");
  b.removeAttribute("aria-disabled");
  const chat = document.querySelector(".wt-chat");
  chat.after(main);
  // The map icon, beside the address, as the built visit screen has it (jobs-native-my-day).
  const address = H.el("88 Marion Street, Leichhardt");
  const line = document.createElement("div");
  line.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;align-self:stretch";
  address.before(line);
  const again = document.createElement("button");
  again.type = "button";
  again.dataset.name = "directions";
  again.setAttribute("aria-label", "Open directions in maps");
  again.style.cssText = "all:unset;box-sizing:border-box;flex-shrink:0;width:48px;height:48px;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);border-radius:12px;background:var(--card);cursor:pointer";
  again.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
  line.append(address, again);
}

// ---- A phone screen, drawn from the phone app's own parts ----

// The one-person business has no phone screens on main. These are drawn here in the phone app's
// look: every size, weight, colour, radius and padding is read from the parts of the page this
// runs on (crew-app-transfer/transfers), so nothing is styled by eye.
//   spec: { back, over, title, sub, sections: [{ head, count, rows: [{ t, s: [], right, chev, tick, red, small }] }],
//           note, primary, secondary, done }
export function phoneScreen(spec) {
  const css = (el, props) => {
    const c = getComputedStyle(el);
    return props.map((p) => `${p.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${c[p]}`).join(";");
  };
  const TEXT = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "color", "letterSpacing"];
  const BOX = ["backgroundColor", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];
  const title = H.el("Transfers");
  const head = H.el("Transfers to receive");
  const count = head.nextElementSibling ?? head;
  const rowTitle = H.el("Warehouse to Van 1");
  const rowSub = H.el("3 parts, 7 items");
  let row = rowTitle;
  while (!row.parentElement.textContent.includes("2 PVC trap 50 mm")) row = row.parentElement;
  const card = row.parentElement;
  const chevron = row.querySelector("svg")?.outerHTML ?? "";
  const button = [...document.querySelectorAll("button")].find((b) => H.norm(b.textContent) === "New transfer");
  const label = button.querySelector("div[dir=auto]") ?? button;
  const s = {
    title: css(title, TEXT),
    head: css(head, TEXT),
    count: css(count, TEXT),
    rowTitle: css(rowTitle, TEXT),
    rowSub: css(rowSub, TEXT),
    card: css(card, BOX) + ";overflow:hidden;flex-shrink:0",
    // A row's padding and the line between rows sit on inner parts of the app's row, so they are set here to match.
    row: "padding:12px 16px",
    line: "border-top:1px solid var(--border)",
    button: css(button, [...BOX, "minHeight", "height"]),
    label: css(label, TEXT),
  };
  const sub = `${s.rowSub};font-size:17px;line-height:22px`;
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const rows = (list) =>
    list
      .map((r, i) => {
        const right = r.right ? `<span style="${s.rowTitle};font-size:${r.big ? "17px" : "17px"};white-space:nowrap">${esc(r.right)}</span>` : r.tick ? `<span style="${s.rowTitle}">\u2713</span>` : r.chev ? chevron : "";
        const over = r.o ? `<span style="${s.rowSub}">${esc(r.o)}${r.need === "optional" ? ` <span style="opacity:.7">(optional)</span>` : ""}</span>` : "";
        // A form that starts empty, for a recording that fills it in: `input` is a field to type in,
        // `pick` a row that takes its answer when pressed, `choose` one of a set where the pressed one is ticked.
        if (r.input) return `<label style="${s.row};${i ? s.line : ""};display:flex;flex-direction:column;gap:2px;cursor:text">${over}<input aria-label="${esc(r.o)}" autocomplete="off" value="" ${r.say ? `data-say="${esc(r.say)}"` : ""} oninput="var e=this.parentElement.querySelector('[data-err]');if(e)e.style.display='none'" style="all:unset;${s.rowTitle};width:100%;min-height:22px">${r.say ? `<span data-err role="alert" style="${s.rowSub};display:none;color:var(--destructive);font-weight:600">${esc(r.say)}</span>` : ""}</label>`;
        if (r.add) return `<div role="button" style="${s.row};${i ? s.line : ""};${s.rowSub};font-weight:600;cursor:pointer">+ ${esc(r.add)}</div>`;
        if (r.pick) return `<div role="button" data-pick="${esc(r.o)}" onclick="var v=this.querySelector('[data-value]');v.textContent=this.dataset.answer;v.style.opacity=1;this.parentElement.parentElement.scrollTo({top:99999,behavior:'smooth'})" data-answer="${esc(r.pick)}" style="${s.row};${i ? s.line : ""};display:flex;align-items:center;gap:12px;cursor:pointer"><span style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0">${over}<span data-value style="${s.rowTitle};opacity:.45">Choose</span></span>${chevron}</div>`;
        if (r.choose) return `<div role="button" data-choose="${esc(r.t)}" onclick="for(const t of this.parentElement.querySelectorAll('[data-tick]'))t.style.visibility='hidden';this.querySelector('[data-tick]').style.visibility='visible'" style="${s.row};${i ? s.line : ""};display:flex;align-items:center;gap:12px;cursor:pointer"><span style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0"><span style="${s.rowTitle}">${esc(r.t)}</span>${(r.s ?? []).map((x) => `<span style="${s.rowSub}">${esc(x)}</span>`).join("")}</span><span data-tick style="${s.rowTitle};visibility:hidden">\u2713</span></div>`;
        return `<div role="${r.plain ? "group" : "button"}" style="${s.row};${i ? s.line : ""};display:flex;align-items:center;gap:12px;${r.plain ? "" : "cursor:pointer"}"><span style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0">${over}<span style="${s.rowTitle};${r.bold ? "font-weight:700" : ""}">${esc(r.t)}</span>${(r.s ?? []).map((x) => `<span style="${s.rowSub}">${esc(x)}</span>`).join("")}${r.red ? `<span style="${s.rowSub};color:var(--destructive);font-weight:600">${esc(r.red)}</span>` : ""}</span>${right}</div>`;
      })
      .join("");
  const sections = (spec.sections ?? [])
    .map((x) => `${x.head ? `<div style="display:flex;gap:8px;align-items:baseline;margin-top:8px"><span style="${s.head}">${esc(x.head)}</span>${x.count != null ? `<span style="${s.count}">${esc(x.count)}</span>` : ""}</div>` : ""}<div style="${s.card};padding:0">${rows(x.rows)}</div>${x.foot ? `<div style="${s.rowSub}">${esc(x.foot)}</div>` : ""}`)
    .join("");
  const submit = spec.submit ? `data-submit onclick="var f=[...document.querySelectorAll('input[data-say]')].find(function(i){return !i.value.trim()});if(f){var e=f.parentElement.querySelector('[data-err]');e.style.display='block';f.scrollIntoView({block:'center',behavior:'smooth'});f.focus({preventScroll:true})}else{document.querySelector('[data-jump=&quot;${spec.submit}&quot;]').click()}"` : "";
  const btn = (words, main) => `<button type="button" ${main ? submit : ""} style="all:unset;box-sizing:border-box;${s.button};${main ? "" : "background-color:var(--muted);"}display:flex;align-items:center;justify-content:center;width:100%;cursor:pointer"><span style="${s.label};${main ? "" : "color:var(--foreground);"}">${esc(words)}</span></button>`;
  const frame = document.getElementById("frame");
  frame.innerHTML = `<div style="flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:20px 16px 16px;background:var(--background)">${spec.back ? `<button type="button" style="all:unset;${s.rowTitle};cursor:pointer;align-self:flex-start">\u2039 ${esc(spec.back)}</button>` : ""}<div style="display:flex;flex-direction:column;gap:2px">${spec.over ? `<span style="${s.rowSub}">${esc(spec.over)}</span>` : ""}<span style="${s.title}">${esc(spec.title)}</span>${spec.sub ? `<span style="${sub}">${esc(spec.sub)}</span>` : ""}</div>${spec.done ? `<div style="${s.card};${s.row};display:flex;flex-direction:column;gap:2px"><span style="${s.rowTitle};font-weight:700">${esc(spec.done[0])}</span><span style="${s.rowSub}">${esc(spec.done[1])}</span></div>` : ""}${sections}${spec.note ? `<div style="${s.rowSub}">${esc(spec.note)}</div>` : ""}</div>${spec.primary || spec.secondary ? `<div style="flex-shrink:0;display:flex;flex-direction:column;gap:8px;padding:12px 16px 16px;border-top:1px solid var(--border);background:var(--background)">${spec.secondary ? btn(spec.secondary, false) : ""}${spec.primary ? btn(spec.primary, true) : ""}</div>` : ""}`;
}

// ---- The schedule by crew ----

// The owner chose one row per crew (2026-12-22). A crew is a van and the people in it, so an
// apprentice who rides with someone no longer has a row that repeats every visit. The tabs read
// "Week", "Day" and "To arrange".
export function byCrew() {
  for (const e of H.all("Day by person")) e.textContent = "Day";
  // The week: a row was headed by a person, with the role and the van beside the name.
  const subs = [...document.querySelectorAll("span, div, p")].filter((e) => !e.children.length && /^[A-Z][a-z, ]+ \u00b7 Van \d$/.test(H.norm(e.textContent)));
  for (const sub of subs) {
    const name = sub.previousElementSibling;
    if (!name || name.children.length) continue;
    const [role, van] = H.norm(sub.textContent).split(" \u00b7 ");
    const who = H.norm(name.textContent);
    if (role === "Apprentice") {
      let block = sub.parentElement;
      while (block.parentElement && !block.parentElement.textContent.includes("Dale Nguyen")) block = block.parentElement;
      block.remove();
      continue;
    }
    name.textContent = van;
    sub.textContent = van === "Van 2" ? `${who}, ${role.toLowerCase()}, with Liam Kelly, apprentice` : `${who}, ${role.toLowerCase().replace(", ", " and ")}`;
  }
  // The day: a column was headed by a person, with the role under the name.
  const vans = { "Sam Okafor": "Van 1", "Dale Nguyen with Liam Kelly": "Van 2", "Priya Shah": "Van 3" };
  const leaves = [...document.querySelectorAll("span, div, p")].filter((e) => !e.children.length);
  // A column's head is the smallest part around the name that also holds "First visit".
  const column = (e) => {
    let c = e.parentElement;
    for (let i = 0; i < 3 && c && !/First visit/.test(c.textContent); i++) c = c.parentElement;
    return c && /First visit/.test(c.textContent) && Object.keys(vans).filter((w) => c.textContent.includes(w)).length <= 2 ? c : null;
  };
  const heads = leaves.filter((e) => H.norm(e.textContent) in vans && column(e));
  for (const name of heads) {
    const who = H.norm(name.textContent);
    const role = [...column(name).querySelectorAll("*")].find((e) => e !== name && !e.children.length && /^(Plumber|Gasfitter)/.test(H.norm(e.textContent)));
    name.textContent = vans[who];
    if (role) role.textContent = who.includes(" with ") ? "Dale Nguyen, plumber, with Liam Kelly, apprentice" : `${who}, ${H.norm(role.textContent).toLowerCase().replace(", ", " and ")}`;
  }
}

// Usual hours in place of the roster (the owner, 2026-12-22): each person has usual hours, and a
// day that differs is an exception. Runs on every page that names the roster. `spec.friday` says
// whether Pat's one-off Friday morning is already added.
export function usualHours(spec) {
  const swap = {
    Roster: "Hours",
    "Add a shift": "Add an exception",
    "Add shift and tell Pat": "Add exception and tell Pat",
    "Shift added for Pat Marsh": "Exception added for Pat Marsh",
    "Longer than rostered": "Longer than usual",
    "Shorter than rostered": "Shorter than usual",
    "As rostered": "As usual",
    "Rostered that day": "Usual hours that day",
    "Fri 11 Dec: you are on from 7:30 to 11:30 am at the warehouse.": "Fri 11 Dec: you are on from 7:30 to 11:30 am at the warehouse. That day only.",
  };
  for (const t of H.texts(document.body)) {
    const v = H.norm(t.nodeValue);
    if (v in swap) t.nodeValue = swap[v];
    else if (/^Rostered \d/.test(v)) t.nodeValue = v.replace(/^Rostered/, "Usual hours");
  }
  // Team settings: nothing is offered or made ahead when hours are usual, so those two sentences go.
  if (H.all("Team settings").some((e) => e.tagName === "H1")) {
    for (const [starts, ends] of [["A shift can be offered and taken until", "before it starts."], ["Duty shifts are made", "ahead."]]) {
      for (const span of H.all(starts)) {
        let row = span.parentElement;
        while (row && !H.norm(row.textContent).endsWith(ends)) row = row.parentElement;
        if (row && H.norm(row.textContent).startsWith(starts)) row.remove();
      }
    }
    const say = {
      "Warn about shifts with nobody on them": "Warn about a duty with nobody on it",
      "of the roster is approved on its own.": "of usual hours is approved on its own.",
      "after the shift ends.": "after the day's hours end.",
      "Before then, pay counts the roster.": "Before then, pay counts usual hours.",
      "One-off shifts": "Exceptions only",
    };
    for (const t of H.texts(document.body)) if (H.norm(t.nodeValue) in say) t.nodeValue = say[H.norm(t.nodeValue)];
  }
  // Pat's usual week is 32 h, so last week's timesheet and its totals say so.
  if (H.all("Timesheets to approve").length) {
    const was = { "36 h": "32 h", "Usual hours 36 h": "Usual hours 32 h", "190 h": "186 h", "Usual hours 186 h": "Usual hours 182 h" };
    for (const t of H.texts(document.body)) if (H.norm(t.nodeValue) in was) t.nodeValue = was[H.norm(t.nodeValue)];
  }
  const usual = {
    "Sam Okafor": "usually Mon to Fri, 7 am to 3:30 pm",
    "Dale Nguyen": "usually Mon to Fri, 7 am to 3:30 pm",
    "Liam Kelly": "usually Mon to Wed and Fri, 7 am to 3:30 pm, TAFE on Thu",
    "Priya Shah": "usually Mon to Fri, 7 am to 3:30 pm",
    "Pat Marsh": "usually Mon to Thu, 7:30 am to 4 pm",
    "Jo Marsh": "usually Mon to Fri, 8 am to 4:30 pm",
  };
  const friday = !!(spec && spec.friday);
  const isCell = (e) => /\brounded-sm\b/.test(e.className) && /\bpx-2\b/.test(e.className) && /\bborder\b/.test(e.className);
  const tafe = [...document.querySelectorAll("div")].find((e) => isCell(e) && H.norm(e.textContent) === "At TAFEAll day");
  for (const name of [...document.querySelectorAll("span")]) {
    const who = H.norm(name.textContent);
    const role = name.nextElementSibling;
    if (!(who in usual) || name.children.length || !role || !/ · \d+ h$/.test(H.norm(role.textContent))) continue;
    const [job] = H.norm(role.textContent).split(" · ");
    const hours = who === "Pat Marsh" ? (friday ? "36 h" : "32 h") : H.norm(role.textContent).split(" · ")[1];
    role.textContent = `${job} · ${usual[who]} · ${hours} this week`;
    role.className = role.className.replace(/\bw-\S+|\bshrink-0\b/g, "") + " min-w-0 flex-1";
    if (who !== "Pat Marsh") continue;
    const cols = [...name.parentElement.parentElement.querySelectorAll("div")].filter((e) => /\bflex-1\b/.test(e.className) && /\bmin-w-0\b/.test(e.className) && /\bw-fit\b/.test(e.className));
    if (cols.length !== 5 || !tafe) continue;
    const fri = cols[4];
    const cell = [...fri.querySelectorAll("div")].find(isCell);
    if (!friday) {
      const off = tafe.cloneNode(true);
      off.children[0].textContent = "Not working";
      off.children[1].textContent = "Fridays";
      if (cell) cell.replaceWith(off);
      else (fri.firstElementChild || fri).appendChild(off);
    } else if (cell) {
      const last = cell.lastElementChild;
      last.textContent = "4 h · this week only";
      last.className = last.className.replace("text-muted-foreground", "text-foreground font-medium");
    }
  }
  for (const day of H.all("Fri 11 Dec")) {
    const sum = day.nextElementSibling;
    if (sum && /^\d people, \d+ h$/.test(H.norm(sum.textContent))) sum.textContent = friday ? "6 people, 44 h" : "5 people, 40 h";
  }
}

// A sheet of facts about one person, drawn from the open shift's sheet. `spec`: who, title, sub,
// pairs [[label, words]], buttons [first, second].
export function hoursSheet(spec) {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  sheet.querySelector("[data-slot=sheet-title]").textContent = spec.title;
  sheet.querySelector("[data-slot=sheet-description]").textContent = spec.sub;
  const first = sheet.querySelector("dt").parentElement;
  first.parentElement.replaceChildren(
    ...spec.pairs.map(([t, d]) => {
      const p = first.cloneNode(true);
      p.querySelector("dt").textContent = t;
      p.querySelector("dd").textContent = d;
      return p;
    }),
  );
  const buttons = [...sheet.querySelectorAll("[data-slot=sheet-footer] button")];
  spec.buttons.forEach((words, i) => {
    const t = H.texts(buttons[i]).find((x) => H.norm(x.nodeValue));
    t.nodeValue = words;
  });
  if (spec.unpick) for (const c of document.querySelectorAll(".inset-ring")) c.className = c.className.replace("bg-accent border-foreground inset-ring inset-ring-foreground", "bg-card border-border");
}

// Change a person's usual hours: the Add a shift sheet with the day replaced by the days of the
// week and the date the change starts from. Days not worked are listed under it; each can carry a
// reason (TAFE, training, an RDO), which nobody has to give.
//   spec: { title, sub, days, starts, finishes, brk, paid, where, from, told, button, who: [name, role],
//           off: [{ day, state: "link" | "chips" | "picked", reason }], reasons: [words] }
export function changeUsual(spec) {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  sheet.querySelector("[data-slot=sheet-title]").textContent = spec.title;
  sheet.querySelector("[data-slot=sheet-description]").textContent = spec.sub;
  const field = (label) => H.up(H.el(label, sheet), (x) => x.dataset.slot === "field");
  const set = (label, value) => (field(label).querySelector("[data-slot=select-value]").textContent = value);
  H.put("Who", "Days", field("Who"));
  set("Days", spec.days);
  const day = field("Day");
  H.put("Day", "From", day);
  set("From", spec.from);
  set("Starts", spec.starts);
  set("Finishes", spec.finishes);
  set("Unpaid break", spec.brk);
  H.put("4 h paid", spec.paid, sheet);
  set("Where", spec.where);
  const where = field("Where");
  where.after(day);
  H.put("Fri 11 Dec: you are on from 7:30 to 11:30 am at the warehouse. That day only.", spec.told, sheet);
  H.put("Add exception and tell Pat", spec.button, sheet);
  if (spec.who) H.puts([["Pat Marsh", spec.who[0]], ["Storeperson · on their phone", `${spec.who[1]} · on their phone`]], H.el("Who is told", sheet).parentElement);
  // Days not worked, under the date it starts from.
  const heading = H.el("Who is told", sheet).cloneNode(true);
  heading.textContent = "Days not worked";
  const box = document.createElement("div");
  box.className = "flex flex-col gap-2 self-stretch";
  box.dataset.name = "days not worked";
  box.append(heading);
  const buttons = [...sheet.querySelectorAll("[data-slot=sheet-footer] button")];
  const chip = (words, on) => {
    const c = buttons[on ? 0 : 1].cloneNode(true);
    c.className = c.className.replace(/\bw-full\b|\bself-stretch\b|\bh-9\b|\bh-10\b|\bh-11\b/g, "") + " h-8 px-3 w-auto";
    c.style.width = "auto";
    c.style.flex = "none";
    H.texts(c).find((t) => H.norm(t.nodeValue)).nodeValue = words;
    if (on) c.setAttribute("aria-pressed", "true");
    return c;
  };
  for (const off of spec.off ?? []) {
    const row = document.createElement("div");
    row.className = "flex items-center justify-between gap-3 self-stretch";
    const name = document.createElement("span");
    name.className = "text-sm text-foreground";
    name.textContent = off.state === "picked" ? `${off.day} · ${off.reason}` : off.day;
    row.append(name);
    if (off.state !== "chips") {
      const link = document.createElement("button");
      link.type = "button";
      link.className = "text-sm font-medium text-foreground underline-offset-4 hover:underline";
      link.textContent = off.state === "picked" ? "Change reason" : "+ Add a reason";
      row.append(link);
    }
    box.append(row);
    if (off.state === "chips") {
      const chips = document.createElement("div");
      chips.className = "flex flex-wrap gap-2 self-stretch";
      for (const r of spec.reasons) chips.append(chip(r, false));
      box.append(chips);
    }
  }
  day.after(box);
}

// Liam's week before anyone has said why he is off on Thursdays.
export function thursdayWithNoReason() {
  for (const t of H.texts(document.body)) {
    const v = H.norm(t.nodeValue);
    if (v === "At TAFE") t.nodeValue = "Not working";
    else if (v === "All day" && H.norm(t.parentElement.parentElement.textContent) === "Not workingAll day") t.nodeValue = "Thursdays";
    else if (v.includes(", TAFE on Thu")) t.nodeValue = v.replace(", TAFE on Thu", "");
  }
}

// Add an exception: the Add a shift sheet, saying what the person usually does that day.
export function exceptionSheet() {
  const sheet = document.querySelector("[data-slot=item-sheet]");
  const day = H.up(H.el("Day", sheet), (x) => x.dataset.slot === "field");
  const hint = sheet.querySelector("[data-slot=field-description]").cloneNode(true);
  hint.textContent = "Pat usually doesn't work Fridays.";
  day.appendChild(hint);
}

// A business that works for more than one kind of business (agencies and builders): the tab under
// People is "Accounts" and each row says its kind. With one kind, the tab is that kind's word.
export function accountsByKind() {
  H.puts([["Marsh Plumbing & Gas", "Corrigan Carpentry"], ["Jo Marsh", "Dee Corrigan"], ["JM", "DC"]]);
  H.puts([["Agencies with overdue invoices", "Accounts with overdue invoices"], ["Agencies with nothing overdue", "Accounts with nothing overdue"], ["New agency", "New account"]]);
  H.put("Agencies", "Accounts");
  for (const place of ["Dulwich Hill · Nadia Haddad", "Newtown · Hannah Lim, Marcus Reid", "Leichhardt · Olivia Grant, Tom Petrakis"]) H.put(place, `Agency · ${place}`);
  const builders = [
    ["Calloway Homes", "Builder · Marrickville · Dean Calloway", "2 open work orders", "Owes $4,180.00", "Pays in about 28 days, terms 30 days"],
    ["Tern Building Group", "Builder · Tempe · Rosa Lindqvist", "1 open work order", "Owes $0.00", "Pays in about 30 days, terms 30 days"],
  ];
  for (const heading of H.all("Accounts with nothing overdue")) {
    const group = heading.parentElement.parentElement;
    const model = H.rows(group).at(-1);
    for (const b of builders) {
      const row = model.cloneNode(true);
      H.puts([["Belle & Hart Real Estate", b[0]], ["Agency · Leichhardt · Olivia Grant, Tom Petrakis", b[1]], ["3 open work orders", b[2]], ["Owes $851.50", b[3]], ["Pays in about 9 days, terms 14 days", b[4]]], row);
      group.children[1].appendChild(row);
    }
    H.fixLines(group);
    const badge = heading.parentElement.querySelector("[data-slot=badge]");
    if (badge) badge.textContent = "4";
  }
  for (const c of document.querySelectorAll("[data-slot=page-count]")) c.textContent = "5";
}

// The week after Liam's Thursday is added: his TAFE cell becomes that day's hours.
export function tafeDayAdded() {
  const isCell = (e) => /\brounded-sm\b/.test(e.className) && /\bpx-2\b/.test(e.className) && /\bborder\b/.test(e.className);
  for (const tafe of [...document.querySelectorAll("div")].filter((e) => isCell(e) && H.norm(e.textContent) === "At TAFEAll day")) {
    const col = tafe.parentElement.parentElement;
    const model = col.previousElementSibling && [...col.previousElementSibling.querySelectorAll("div")].find(isCell);
    if (!model) continue;
    const cell = model.cloneNode(true);
    const last = cell.lastElementChild;
    last.textContent = "8 h · this week only";
    last.className = last.className.replace("text-muted-foreground", "text-foreground font-medium");
    tafe.replaceWith(cell);
  }
  for (const t of H.texts(document.body)) {
    const v = H.norm(t.nodeValue);
    if (v.startsWith("Apprentice · usually") && v.endsWith("32 h this week")) t.nodeValue = v.replace("32 h this week", "40 h this week");
    if (v === "Exception added for Pat Marsh") t.nodeValue = "Exception added for Liam Kelly";
    if (v === "Fri 11 Dec, 7:30 to 11:30 am. Pat is told.") t.nodeValue = "Thu 10 Dec, 7 am to 3:30 pm. Liam is told.";
  }
  for (const day of H.all("Thu 10 Dec")) {
    const sum = day.nextElementSibling;
    if (sum && /^\d people, \d+ h$/.test(H.norm(sum.textContent))) sum.textContent = "6 people, 48 h";
  }
}
