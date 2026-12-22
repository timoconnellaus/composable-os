#!/usr/bin/env node
// Draws the mock-ups for "class types, rooms, coaches, plans and passes out of Settings"
// (the plan: .kim/plans/2026-12-22-gym-lists-out-of-settings.md).
//
// These are design mock-ups, not frames: no screen's code draws them yet. Each page takes the real
// staff shell (top bar, slices, sidebar, tabs, page header) from a mock-up the code drew
// (gym/staff/timetable-the-week.html), in the Gym theme, and puts the proposed page inside it. The
// rows use the library's tokens through the shared stylesheets. One file works at 1280 and at 390.
//
//   node .kim/mockups/gym/lists-out-of-settings/build.cjs
//
// Needs Playwright (the install's, as design/tools/mockups.mjs does).
const { chromium } = require("playwright");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const HERE = __dirname;
const MOCKUPS = join(HERE, "../..");
const BASE = join(MOCKUPS, "gym/staff/timetable-the-week.html");
const PHONE = join(MOCKUPS, "gym/staff/timetable-a-day-phone.html");
const ICONS_FROM = [BASE, join(MOCKUPS, "trade/team-home/team-home.html")];

/** Lucide icons the shell already uses, by name, read from mock-ups the code drew. */
function icons() {
  const found = {};
  for (const file of ICONS_FROM) {
    const html = readFileSync(file, "utf8");
    for (const m of html.matchAll(/<svg[^>]*class="lucide lucide-([a-z0-9-]+)[^"]*"[^>]*>.*?<\/svg>/g))
      found[m[1]] ??= m[0];
  }
  return found;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

// The page's own styles: only layout, with the theme's tokens for every colour.
const STYLE = `
html,body{margin:0}
.lo{align-self:stretch;padding:16px 24px 32px;display:flex;flex-direction:column;gap:16px;min-width:0}
.lo-wrap{display:flex;align-self:stretch;flex:1;min-height:0}
.lo-main{flex:1;min-width:0}
.lo-search{height:36px;width:320px;max-width:100%;border:1px solid var(--input);border-radius:var(--radius-md);padding:0 12px;font:inherit;font-size:14px;background:transparent;color:var(--foreground);box-sizing:border-box}
.lo-search::placeholder{color:var(--muted-foreground)}
.lo-count{display:flex;gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--border);font-size:16px;font-weight:600;color:var(--foreground)}
.lo-count .lo-badge,.lo-group .lo-badge{font-size:12px;font-weight:500;background:var(--secondary);color:var(--secondary-foreground);border-radius:999px;padding:1px 8px}
.lo-row{display:grid;grid-template-columns:minmax(0,2.2fr) minmax(0,1.6fr) minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:center;padding:14px 12px;border-bottom:1px solid var(--border);font-size:13px;line-height:18px;color:var(--muted-foreground)}
.lo-row[data-open]{background:var(--accent)}
.lo-name{display:flex;gap:10px;align-items:center;min-width:0}
.lo-name b{font-size:14px;font-weight:500;color:var(--foreground);display:block}
.lo-name small{font-size:13px;line-height:18px;color:var(--muted-foreground);display:block}
.lo-dot{width:10px;height:10px;border-radius:999px;flex:none}
.lo-av{width:32px;height:32px;border-radius:999px;flex:none;display:grid;place-items:center;font-size:12px;font-weight:600;background:var(--secondary);color:var(--secondary-foreground)}
.lo-row .lo-fg{color:var(--foreground)}
.lo-row .lo-r{text-align:right;white-space:nowrap}
.lo-main[data-behind] .lo-row{grid-template-columns:minmax(0,1fr) 96px 128px}
.lo-main[data-behind] .lo-row>span:nth-child(2){display:none}
.lo-group{display:flex;gap:8px;align-items:center;font-size:14px;font-weight:500;color:var(--foreground);margin-top:8px}
.lo-card{border:1px solid var(--border);border-radius:var(--radius-lg);overflow:hidden}
.lo-card .lo-row{padding:14px 16px}
.lo-card .lo-row:last-child{border-bottom:0}
.lo-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:72px 16px;text-align:center}
.lo-empty>b:first-child{font-size:16px;font-weight:600;color:var(--foreground)}
.lo-empty span{font-size:14px;color:var(--muted-foreground);max-width:44ch}
.lo-btn{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 16px;border-radius:var(--button-radius,var(--radius-md));font-size:14px;font-weight:500;background:var(--primary);color:var(--primary-foreground);border:0;margin-top:8px}
.lo-btn.lo-out{background:transparent;color:var(--foreground);border:1px solid var(--input)}
.lo-sheet{width:420px;flex:none;border-left:1px solid var(--border);padding:20px 24px 32px;display:flex;flex-direction:column;gap:20px;box-sizing:border-box}
.lo-sheet h2{margin:0;font-size:18px;font-weight:600;color:var(--foreground);display:flex;justify-content:space-between;align-items:center}
.lo-sheet h3{margin:0 0 8px;font-size:14px;font-weight:500;color:var(--foreground)}
.lo-sheet p,.lo-says p{margin:0 0 8px;font-size:14px;line-height:36px;color:var(--foreground)}
.lo-says h3{margin:0 0 4px;font-size:14px;font-weight:500;color:var(--foreground)}
.lo-add{align-self:flex-start;margin-top:-4px}
.lo-sel{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border:1px solid var(--input);border-radius:var(--radius-md);font-size:14px;vertical-align:middle;margin:0 4px}
.lo-sel::after{content:"";width:6px;height:6px;border-right:1.5px solid var(--muted-foreground);border-bottom:1.5px solid var(--muted-foreground);transform:rotate(45deg) translateY(-2px)}
.lo-in{display:block;height:36px;line-height:36px;padding:0 12px;border:1px solid var(--input);border-radius:var(--radius-md);font-size:14px;color:var(--foreground)}
.lo-sw{display:flex;gap:6px}
.lo-sw i{width:24px;height:24px;border-radius:999px;display:block}
.lo-sw i[data-on]{outline:2px solid var(--ring);outline-offset:2px}
.lo-used{font-size:13px;line-height:18px;color:var(--muted-foreground);padding:8px 0;border-bottom:1px solid var(--border)}
.lo-used b{display:block;font-size:14px;font-weight:500;color:var(--foreground)}
.lo-more{font-size:20px;line-height:1;color:var(--muted-foreground)}
.lo-back{display:none;font-size:14px;color:var(--muted-foreground)}
@media (max-width:767px){
  .lo{padding:12px 16px 24px}
  .lo-search{width:100%;height:44px}
  .lo-row{grid-template-columns:1fr;gap:2px;padding:12px 4px}
  .lo-card .lo-row{padding:12px 16px}
  .lo-row .lo-r{text-align:left}
  .lo-main[data-behind] .lo-row{grid-template-columns:1fr}
  .lo-row .lo-fg{color:var(--muted-foreground)}
  .lo-row [data-quiet]{display:none}
  .lo-main[data-behind]{display:none}
  .lo-sheet{width:100%;border-left:0;padding:16px}
  .lo-back{display:block}
}
`;

const dot = (colour) => `<i class="lo-dot" style="background:${colour}"></i>`;
const avatar = (name) =>
  `<span class="lo-av">${name.split(" ").map((w) => w[0]).join("")}</span>`;
const name = (lead, title, line) =>
  `<span class="lo-name">${lead}<span><b>${esc(title)}</b>${line ? `<small>${esc(line)}</small>` : ""}</span></span>`;
/** A row: the name, then three facts. A fact marked quiet is left off a phone. */
const row = (lead, title, line, a, b, c, open) =>
  `<div class="lo-row"${open ? " data-open" : ""}>${name(lead, title, line)}<span${a.quiet ? " data-quiet" : ""}>${esc(a.text ?? a)}</span><span class="lo-fg">${esc(b)}</span><span class="lo-r">${esc(c)}</span></div>`;

const USUAL = { text: "Usual booking rules", quiet: true };
const CLASS_TYPES = [
  ["#2563eb", "Bodyweight", USUAL, "$30 drop-in", "7 weekly classes"],
  ["#9333ea", "Handstands", "Booking opens 14 days before", "$30 drop-in", "2 weekly classes"],
  ["#ea580c", "Lift & Build", USUAL, "$30 drop-in", "1 weekly class"],
  ["#0d9488", "Longevity (60+)", "A cancel is late from 2 hours before", "$20 drop-in", "3 weekly classes"],
  ["#16a34a", "Mobility", USUAL, "$30 drop-in", "5 weekly classes"],
  ["#ca8a04", "Prehab", USUAL, "$30 drop-in", "2 weekly classes"],
  ["#64748b", "SPT - Lift & Build", "Booked by staff only", "No drop-ins", "2 weekly classes"],
  ["#475569", "SPT - Strength x Mobility", "Booked by staff only", "No drop-ins", "3 weekly classes"],
  ["#db2777", "Spine and Shoulders", USUAL, "$30 drop-in", "1 weekly class"],
  ["#dc2626", "Strength & Conditioning", USUAL, "$30 drop-in", "4 weekly classes"],
  ["#4f46e5", "Strength x Mobility", USUAL, "$30 drop-in", "1 weekly class"],
];
const classTypes = (open) =>
  `<input class="lo-search" placeholder="Search class types" aria-label="Search class types">
   <div><div class="lo-count">${CLASS_TYPES.length} class types</div>
   ${CLASS_TYPES.map(([c, t, a, b, u]) => row(dot(c), t, "", a, b, u, t === open)).join("")}</div>`;

const SWATCHES = ["#2563eb", "#9333ea", "#ea580c", "#0d9488", "#16a34a", "#ca8a04", "#64748b", "#db2777", "#dc2626"];
const classTypeSheet = `
  <aside class="lo-sheet" aria-label="Handstands">
    <span class="lo-back">‹ Class types</span>
    <h2>Handstands <span class="lo-more" aria-label="More">⋯</span></h2>
    <div><h3>Name</h3><span class="lo-in">Handstands</span></div>
    <div><h3>Colour on the timetable</h3><span class="lo-sw">${SWATCHES.map((c) => `<i style="background:${c}"${c === "#9333ea" ? " data-on" : ""}></i>`).join("")}</span></div>
    <div><h3>Booking</h3>
      <p>Booking opens <span class="lo-sel">14 days</span> before a class.</p>
      <p>Booking closes <span class="lo-sel">Usual: when it starts</span></p>
      <p>A cancel is late from <span class="lo-sel">Usual: 1 hour</span> before.</p>
      <p>A drop-in costs <span class="lo-sel">Usual: $30</span></p>
    </div>
    <div><h3>2 weekly classes</h3>
      <div class="lo-used"><b>Tuesday 5:30 pm</b>Kai Mercer · Studio · 10 places</div>
      <div class="lo-used"><b>Friday 9:30 am</b>Kai Mercer · Studio · 10 places</div>
    </div>
  </aside>`;

const ROOMS = [
  ["Main floor", "The rig, the racks and the open mat", { text: "More than one class at a time", quiet: true }, "14 places", "19 weekly classes"],
  ["Studio", "Upstairs. Mirrors on two walls.", { text: "More than one class at a time", quiet: true }, "12 places", "7 weekly classes"],
  ["PT room", "", "One booking at a time", "4 places", "5 weekly classes"],
];
const rooms = `<div><div class="lo-count">${ROOMS.length} rooms</div>${ROOMS.map(([t, l, a, b, u]) => row("", t, l, a, b, u)).join("")}</div>`;
const noRooms = `<div class="lo-empty"><b>No rooms yet</b><span>A room is where a class is held. Add the first one, then choose it when you set up a weekly class.</span><b class="lo-btn">New room</b></div>`;

const COACHES = [
  ["Tess Walker", "Strength. Coaching here since 2019.", "Has a staff account", "On the timetable", "12 weekly classes"],
  ["Kai Mercer", "Handstands and skill work.", "Has a staff account", "On the timetable", "10 weekly classes"],
  ["Rosa Delgado", "Mobility, stability and balance.", "Has a staff account", "On the timetable", "9 weekly classes"],
  ["Jun Park", "Visiting coach for handstand workshops.", "No staff account", "Not coaching now", "No weekly classes"],
];
const coaches = `<div><div class="lo-count">${COACHES.length} coaches</div>${COACHES.map(([t, l, a, b, u]) => row(avatar(t), t, l, { text: a, quiet: true }, b, u)).join("")}</div>`;

const PLANS = [
  ["The Mover", "Up to 2 classes a week", "On sale", "$45 a week", "38 members"],
  ["The Athlete", "Up to 4 classes a week", "On sale", "$65 a week", "61 members"],
  ["The Master", "Every class, and the online courses", "On sale", "$99 a week", "17 members"],
  ["Off-peak", "Weekday classes before 3 pm", "Draft", "$39 a week", "No members yet"],
];
const PASSES = [
  ["10-class pass", "10 classes, used within 3 months", "On sale", "$250", "23 people hold one"],
  ["Intro week", "3 classes in 14 days, one per person", "On sale", "$35", "6 people hold one"],
  ["5-class pass", "5 classes, used within 2 months", "No longer sold", "$135", "2 people hold one"],
];
const group = (title, rows) =>
  `<div class="lo-group">${title}<span class="lo-badge">${rows.length}</span></div>
   <div class="lo-card">${rows.map(([t, l, a, b, u]) => row("", t, l, { text: a, quiet: a === "On sale" }, b, u)).join("")}</div>`;
const plans = `${group("Membership plans", PLANS)}${group("Pass types", PASSES)}`;

// The other way (the plan, choice 1): the lists on the slice's own settings page, as the trades'
// Team settings holds its duties.
const settingsPage = `
  <div class="lo-says"><h3>Booking</h3>
    <p>Booking opens <span class="lo-sel">7 days</span> before a class.</p>
    <p>Booking closes <span class="lo-sel">when the class starts</span></p>
    <p>A cancel is late from <span class="lo-sel">1 hour</span> before.</p>
    <p>A drop-in costs <span class="lo-sel">$30</span></p>
  </div>
  <div class="lo-group">Class types<span class="lo-badge">${CLASS_TYPES.length}</span></div>
  <div class="lo-card">${CLASS_TYPES.map(([c, t, a, b, u]) => row(dot(c), t, "", a, b, u)).join("")}</div>
  <b class="lo-btn lo-out lo-add">New class type</b>
  <div class="lo-group">Rooms<span class="lo-badge">${ROOMS.length}</span></div>
  <div class="lo-card">${ROOMS.map(([t, l, a, b, u]) => row("", t, l, a, b, u)).join("")}</div>
  <b class="lo-btn lo-out lo-add">New room</b>`;

const CLASSES_MENU = {
  slice: "Classes",
  sidebar: [
    ["house", "Home"],
    ["calendar-days", "Timetable"],
    ["ticket", "Bookings"],
    ["key-round", "Door"],
    ["calendar-clock", "Appointments"],
    ["repeat", "Weekly classes"],
    ["settings", "Class settings"],
  ],
  at: "Weekly classes",
};
const WEEKLY_TABS = ["Weekly classes", "Class types", "Rooms"];

const PAGES = [
  { file: "class-types", title: "Class types", ...CLASSES_MENU, tabs: WEEKLY_TABS, tab: "Class types", actions: ["New class type"], body: classTypes() },
  { file: "a-class-type-open", title: "Class types", ...CLASSES_MENU, tabs: WEEKLY_TABS, tab: "Class types", actions: ["New class type"], body: classTypes("Handstands"), sheet: classTypeSheet },
  { file: "rooms", title: "Rooms", ...CLASSES_MENU, tabs: WEEKLY_TABS, tab: "Rooms", actions: ["New room"], body: rooms },
  { file: "rooms-none-yet", title: "Rooms", ...CLASSES_MENU, tabs: WEEKLY_TABS, tab: "Rooms", actions: [], body: noRooms },
  {
    file: "coaches",
    title: "Coaches",
    slice: "Team",
    sidebar: [
      ["house", "Home"],
      ["calendar", "Roster"],
      ["sun-moon", "Time off"],
      ["credit-card", "Pay"],
      ["users", "Coaches"],
    ],
    at: "Coaches",
    tabs: [],
    actions: ["New coach"],
    body: coaches,
  },
  { file: "other-way-class-settings-page", title: "Class settings", ...CLASSES_MENU, at: "Class settings", tabs: [], actions: [], body: settingsPage },
  { file: "plans-and-passes", title: "Plans and passes", slice: "Members", sidebar: null, tabs: ["People", "Memberships", "Plans and passes"], tab: "Plans and passes", actions: ["New pass type", "New membership plan"], body: plans },
];

/** Runs in the page: turns the timetable's page into one of ours, keeping the shell's own parts. */
function draw({ page, phoneSlices, icons, style }) {
  const frame = document.querySelector("#frame");
  frame.style.cssText = "width:100%;min-height:100vh;display:flex;flex-direction:column;background:var(--background)";
  frame.firstElementChild.style.cssText = "height:auto;min-height:100vh;overflow:visible";
  document.title = page.title;
  document.querySelector('meta[name="kim-frame"]').content = "1280x900";
  document.querySelector('meta[name="screen"]')?.remove();
  document.head.querySelector("style").textContent = style;
  const view = document.createElement("meta");
  view.name = "viewport";
  view.content = "width=device-width, initial-scale=1";
  document.head.append(view);

  // The slices: the bar's links on a desk, the row under the bar on a phone.
  const shell = frame.firstElementChild;
  shell.children[0].insertAdjacentHTML("afterend", phoneSlices);
  for (const link of document.querySelectorAll("[class*=border-slice-current], [class*=border-transparent]")) {
    const label = link.querySelector("span");
    if (!label || !/^(Today|Classes|Programs|Members|Team)$/.test(label.textContent)) continue;
    const on = label.textContent === page.slice;
    link.className = link.className.replace(/border-slice-current|border-transparent/, on ? "border-slice-current" : "border-transparent");
    label.className = on ? "shrink-0 text-sm font-semibold text-topbar-foreground" : "shrink-0 text-sm text-topbar-muted-foreground";
  }

  // The sidebar: the open slice's places, or none where the design draws a slice with tabs only.
  const side = document.querySelector("[data-slot=sidebar-wrapper]").parentElement;
  if (!page.sidebar) side.remove();
  else {
    const list = side.querySelector("button[data-sidebar=menu-button]").parentElement;
    const model = list.firstElementChild;
    list.replaceChildren(
      ...page.sidebar.map(([icon, label]) => {
        const b = model.cloneNode(true);
        b.dataset.active = String(label === page.at);
        b.innerHTML = `${icons[icon]}<span>${label}</span>`;
        return b;
      }),
    );
  }

  // The place's tabs.
  const tabs = document.querySelector("[role=tablist]");
  if (!page.tabs.length) tabs.closest("nav").parentElement.remove();
  else {
    const model = tabs.firstElementChild;
    tabs.replaceChildren(
      ...page.tabs.map((label) => {
        const t = model.cloneNode(true);
        t.removeAttribute("id");
        t.dataset.state = label === page.tab ? "active" : "inactive";
        t.setAttribute("aria-selected", String(label === page.tab));
        t.firstElementChild.textContent = label;
        return t;
      }),
    );
    tabs.closest("nav").style.overflowX = "auto";
  }

  // The page header, a desk's and a phone's, then the page.
  const headers = [...document.querySelectorAll("header[data-slot=page-header]")];
  const [desk, phone] = headers;
  for (const h of headers) h.querySelector("h1").textContent = page.title;
  const deskActions = desk.querySelector(".ml-auto");
  const [outline, , primary] = deskActions.children;
  deskActions.replaceChildren(
    ...page.actions.map((label, i) => {
      const last = i === page.actions.length - 1;
      const b = (last ? primary : outline).cloneNode(true);
      b.innerHTML = last ? `${icons.plus}${label}` : label;
      return b;
    }),
  );
  if (!page.actions.length || page.sheet) phone.querySelector(".ml-auto").replaceChildren();
  else phone.querySelector(".ml-auto button").setAttribute("aria-label", page.actions.at(-1));
  let after = phone.nextElementSibling;
  while (after) {
    const next = after.nextElementSibling;
    after.remove();
    after = next;
  }
  phone.insertAdjacentHTML(
    "afterend",
    `<div class="lo-wrap"><div class="lo lo-main"${page.sheet ? " data-behind" : ""}>${page.body}</div>${page.sheet ?? ""}</div>`,
  );
  document.querySelectorAll("[data-sonner-toaster], section[aria-label^=Notifications]").forEach((n) => n.remove());
}

(async () => {
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.goto(`file://${PHONE}`);
  const phoneSlices = await tab.evaluate(() => document.querySelector("#frame > div").children[1].outerHTML);
  for (const page of PAGES) {
    await tab.goto(`file://${BASE}`);
    await tab.evaluate(draw, { page, phoneSlices, icons: icons(), style: STYLE });
    const html = await tab.evaluate(() => `<!doctype html>\n${document.documentElement.outerHTML}\n`);
    writeFileSync(join(HERE, `${page.file}.html`), html);
    console.log(`${page.file}.html`);
  }
  await browser.close();
})();
