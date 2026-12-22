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
  H.field = (label, root = document.body) => H.up(H.el(label, root), (x) => x.dataset.slot === "field");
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
  H.value("Agency's number", "WO\u201148230", sheet);
  H.value("Property", "9/14 Cavendish Street, Stanmore", sheet);
  H.value("What is wrong", "No hot water since last night. There is a newborn in the house.", sheet);
  H.value("Tenant", "Rosa Delgado", sheet);
  H.value("Tenant's mobile", "0412 555 384", sheet);
  const sw = H.other("jobs-settings/jobs-settings").querySelector("[role=switch]").parentElement.cloneNode(true);
  H.texts(sw).forEach((t) => (t.nodeValue = "Urgent"));
  H.field("What is wrong", sheet).after(sw);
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

// Customer jobs: every way a customer's job is priced, in the order the office meets them.
export function customerJobs() {
  const first = H.group("Not contacted");
  const list = first.parentElement;
  const like = H.row("Replace the kitchen tap");
  const red = H.other("work-orders/work-orders").querySelector("span.text-destructive");
  const groups = [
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

// New customer job: who, where, the work, and how it is priced.
export function newCustomerJob() {
  const from = H.other("work-orders/new-work-order-typed-in");
  const sheet = from.querySelector("[data-slot=item-sheet]");
  document.body.append(from.querySelector("[data-slot=sheet-overlay]"), sheet);
  H.puts([["New work order", "New customer job"], ["Add work order", "Add customer job"]], sheet);
  const fields = H.field("Agency", sheet).parentElement;
  const who = H.field("Tenant", sheet).parentElement;
  H.puts([["Tenant's mobile", "Mobile"], ["Tenant", "Customer"]], who);
  H.value("Customer", "Hui Min Tan", who);
  H.value("Mobile", "0431 555 902", who);
  H.field("Agency", sheet).remove();
  H.field("Property manager", sheet).parentElement.remove();
  const limit = H.field("Spending limit", sheet);
  limit.remove();
  const address = H.field("Property", sheet);
  H.put("Property", "Address", address);
  H.value("Address", "27 Terry Street, Tempe", sheet);
  const work = H.field("What is wrong", sheet);
  H.put("What is wrong", "The work", work);
  H.value("The work", "Sewer backing up at the grate in the back yard since this morning.", sheet);
  const type = address.cloneNode(true);
  H.put("Address", "Type of work", type);
  type.querySelector("[data-slot=select-value]").textContent = "Blocked drain";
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
  fields.replaceChildren(who, address, work, sw, type, price);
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
