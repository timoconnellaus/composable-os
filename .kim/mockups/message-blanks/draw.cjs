// Draws the stage 127 mockups (docs/stages/127-message-blanks.md) on the Jobs settings mockup: its
// Tradies shell, theme and stylesheets, with this stage's screens in place of the page. Mockups
// for the owner's interview, drawn by hand here; they are not FigCraft frames.
//
//   node .kim/mockups/message-blanks/draw.cjs [folder for check screenshots]
//
// Needs the install's Playwright. Writes each screen at 1280 and at 390 (`-phone`).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SHOTS = process.argv[2];
const OUT = path.join(ROOT, "message-blanks");
const BASES = {
  desk: { file: path.join(ROOT, "trade/jobs-settings/jobs-settings.html"), w: 1280, h: 800 },
  phone: { file: path.join(ROOT, "trade/jobs-settings/jobs-settings-phone.html"), w: 390, h: 844 },
};

const BTN =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--button-radius,var(--radius-md))] text-sm font-medium whitespace-nowrap transition-all outline-none disabled:pointer-events-none disabled:opacity-50 px-4";
const OUTLINE = `${BTN} border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground`;
const PRIMARY = `${BTN} bg-primary text-primary-foreground hover:bg-primary/90`;

const STYLE = `
.mb-wrap{display:flex;gap:32px;align-items:flex-start;align-self:stretch}
.mb-left{flex:1;min-width:0;display:flex;flex-direction:column;gap:16px}
.mb-right{width:360px;flex-shrink:0;display:flex;flex-direction:column;gap:12px}
.mb-muted{font-size:13px;line-height:20px;color:var(--muted-foreground)}
.mb-label{font-size:14px;line-height:20px;font-weight:500;color:var(--foreground)}
.mb-tabs{display:inline-flex;gap:2px;padding:3px;border-radius:var(--radius-md);background:var(--muted);align-self:flex-start}
.mb-tab{font-size:14px;line-height:20px;padding:4px 14px;border-radius:calc(var(--radius-md) - 2px);color:var(--muted-foreground)}
.mb-tab[aria-selected=true]{background:var(--background);color:var(--foreground);font-weight:500;box-shadow:0 1px 2px rgb(0 0 0 / .08)}
.mb-words{border:1px solid var(--input);border-radius:var(--radius-md);background:var(--background);padding:12px 14px;font-size:14px;line-height:30px;color:var(--foreground);min-height:132px}
.mb-words.bad{border-color:var(--destructive)}
.mb-chip{display:inline-flex;align-items:center;height:22px;padding:0 8px;margin:0 0 0 1px;border-radius:999px;background:var(--muted);border:1px solid var(--border);font-size:13px;line-height:20px;white-space:nowrap;vertical-align:baseline;color:var(--foreground)}
.mb-chip.bad{border-color:var(--destructive);color:var(--destructive);background:var(--background)}
.mb-part{border-bottom:2px dotted var(--muted-foreground);padding-bottom:1px}
.mb-sel{background:color-mix(in oklab,var(--ring) 35%,transparent);border-radius:3px;padding:3px 0}
.mb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.mb-error{font-size:13px;line-height:20px;color:var(--destructive)}
.mb-key{display:flex;gap:8px;align-items:baseline;font-size:13px;line-height:20px;color:var(--muted-foreground)}
.mb-select{display:flex;align-items:center;justify-content:space-between;gap:8px;height:36px;padding:0 12px;border:1px solid var(--input);border-radius:var(--radius-md);font-size:14px;color:var(--foreground);background:var(--background)}
.mb-foot{display:flex;gap:8px;align-items:center;justify-content:flex-end;align-self:stretch;border-top:1px solid var(--border);padding-top:16px}
.mb-foot .mb-muted{margin-right:auto}
.mb-back{font-size:13px;line-height:20px;color:var(--muted-foreground)}
.mb-pop{position:absolute;z-index:20;top:calc(100% + 6px);left:0;width:400px;background:var(--popover);color:var(--popover-foreground);border:1px solid var(--border);border-radius:var(--radius-md);box-shadow:0 8px 24px rgb(0 0 0 / .14);padding:6px}
.mb-find{display:flex;align-items:center;height:36px;padding:0 10px;margin-bottom:4px;border:1px solid var(--input);border-radius:calc(var(--radius-md) - 2px);font-size:14px;color:var(--muted-foreground)}
.mb-group{font-size:12px;line-height:16px;font-weight:500;color:var(--muted-foreground);padding:10px 8px 4px}
.mb-item{display:flex;gap:12px;align-items:baseline;justify-content:space-between;padding:7px 8px;border-radius:calc(var(--radius-md) - 2px);font-size:14px;line-height:20px}
.mb-item.cur{background:var(--accent)}
.mb-item span:last-child{color:var(--muted-foreground);font-size:13px;text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mb-item.off{display:block;color:var(--muted-foreground)}
.mb-item.off span:last-child{display:block;text-align:left;white-space:normal}
.mb-anchor{position:relative}
.mb-shade{position:absolute;inset:0;background:rgb(0 0 0 / .45);z-index:30}
.mb-sheet{position:absolute;left:0;right:0;bottom:0;z-index:31;background:var(--popover);border-radius:16px 16px 0 0;padding:8px 10px 18px;max-height:92%;overflow:hidden}
.mb-sheet .mb-item{padding:12px 8px}
.mb-sheet .mb-find{height:44px}
.mb-grab{width:36px;height:4px;border-radius:2px;background:var(--border);margin:4px auto 10px}
.mb-facts{font-size:13px;line-height:18px;color:var(--muted-foreground);flex-shrink:0}
[data-mb=phone] .mb-wrap{flex-direction:column;gap:24px}
[data-mb=phone] .mb-right{width:auto;align-self:stretch}
[data-mb=phone] .mb-words{font-size:16px;line-height:32px}
[data-mb=phone] .mb-foot{flex-direction:column-reverse;align-items:stretch}
[data-mb=phone] .mb-foot .mb-muted{margin-right:0}
[data-mb=phone] .mb-btn{height:44px}
[data-mb=phone] .mb-tab{padding:9px 18px}
[data-mb=phone] .mb-select{height:44px}
[data-mb=desk] .mb-btn{height:36px}
`;

const chip = (label, cls = "") => `<span class="mb-chip ${cls}">${label}</span>`;
const draft = (to, text) =>
  `<div class="flex flex-col gap-2.5 items-start self-stretch"><span class="self-stretch text-xs text-muted-foreground">${to}</span><div class="flex flex-col gap-1.5 px-3 py-2.5 items-start self-stretch bg-background border border-input rounded-md"><span class="self-stretch text-sm text-foreground whitespace-pre-line">${text}</span></div></div>`;

const GROUPS = [
  [
    "The person and you",
    [
      ["Their first name", "Amy"],
      ["Your first name", "Jo"],
      ["Business name", "Marsh Plumbing &amp; Gas"],
    ],
  ],
  [
    "The job",
    [
      ["Who sent the job", "Cooks River Realty"],
      ["Address of the job", "3/41 Wardell Road"],
      ["Suburb", "Dulwich Hill"],
      ["What needs fixing", "Toilet cistern runs constantly"],
      ["Work order number", "M‑2291"],
    ],
  ],
  [
    "This message",
    [
      ["First time offered", "Wed 9 Dec between 8 and 10 am"],
      ["Second time offered", "Thu 10 Dec between 12 and 2 pm"],
    ],
  ],
];

function blankList(current) {
  const groups = GROUPS.map(
    ([name, items]) =>
      `<div class="mb-group">${name}</div>` +
      items
        .map(
          ([label, sample]) =>
            `<div class="mb-item${label === current ? " cur" : ""}"><span>${label}</span><span>${sample}</span></div>`,
        )
        .join(""),
  ).join("");
  return (
    `<div class="mb-find">Find a blank</div>${groups}` +
    `<div class="mb-group">Not for this message</div>` +
    `<div class="mb-item off"><span>Quoted price</span><span>This message can go to a tenant, and a price is only sent to the customer.</span></div>`
  );
}

/** The words box. `state`: "ok" (as saved), or "bad" (the second time no longer left out). */
function words(state) {
  const second =
    state === "bad"
      ? `<span class="mb-sel">, or ${chip("Second time offered", "bad")}</span>`
      : `<span class="mb-part">, or ${chip("Second time offered")}</span>`;
  return (
    `<div class="mb-words${state === "bad" ? " bad" : ""}">Hi ${chip("Their first name")}, it's ${chip("Your first name")} from ${chip("Business name")}` +
    `<span class="mb-part">, sent by ${chip("Who sent the job")}</span>. We have a job at ${chip("Address of the job")}: ${chip("What needs fixing")}. ` +
    `Can we come ${chip("First time offered")}${second}?</div>`
  );
}

function editor({ view, state, open }) {
  const phone = view === "phone";
  const pop = open && !phone ? `<div class="mb-pop">${blankList("Suburb")}</div>` : "";
  const error =
    state === "bad"
      ? `<div class="mb-error">Second time offered can be empty, and the words around it would still be sent. Select the words that go with it, then choose Leave out when empty.</div>`
      : "";
  const left = `
  <div class="mb-left">
    <div class="mb-muted">The office sends this to the tenant, or to the customer when the job has no tenant.</div>
    <div class="mb-tabs" role="tablist"><span class="mb-tab" role="tab" aria-selected="true">Text</span><span class="mb-tab" role="tab" aria-selected="false">Email</span></div>
    <div class="flex flex-col gap-2 self-stretch">
      <span class="mb-label">Words</span>
      ${words(state)}
      ${error}
      <div class="mb-row">
        <div class="mb-anchor"><button type="button" class="${OUTLINE} mb-btn"${open ? ' aria-expanded="true"' : ""}>Add a blank</button>${pop}</div>
        <button type="button" class="${OUTLINE} mb-btn"${state === "bad" ? "" : " disabled"}>Leave out when empty</button>
      </div>
      <div class="mb-muted"><span class="mb-part">Dotted words</span> are left out when their blank is empty.</div>
    </div>
  </div>`;
  const preview =
    state === "bad"
      ? draft(
          "Text to Karen Whitfield, customer",
          "Hi Karen, it's Jo from Marsh Plumbing &amp; Gas. We have a job at 22 Frederick Street: Replace the kitchen tap. Can we come Thu 10 Dec between 2 and 4 pm, or ?",
        )
      : draft(
          "Text to Amy Tran, tenant",
          "Hi Amy, it's Jo from Marsh Plumbing &amp; Gas, sent by Cooks River Realty. We have a job at 3/41 Wardell Road: Toilet cistern runs constantly. Can we come Wed 9 Dec between 8 and 10 am, or Thu 10 Dec between 12 and 2 pm?",
        ) +
        `<span class="mb-muted">A job with no agency and one time offered</span>` +
        draft(
          "Text to Karen Whitfield, customer",
          "Hi Karen, it's Jo from Marsh Plumbing &amp; Gas. We have a job at 22 Frederick Street: Replace the kitchen tap. Can we come Thu 10 Dec between 2 and 4 pm?",
        );
  const right = `
  <div class="mb-right">
    <span class="mb-label">How it reads</span>
    ${
      state === "bad"
        ? `<div class="mb-select"><span>Karen Whitfield · 22 Frederick Street</span><span aria-hidden="true">⌄</span></div>`
        : `<div class="mb-select"><span>Cooks River M‑2291 · Amy Tran</span><span aria-hidden="true">⌄</span></div>`
    }
    ${preview}
  </div>`;
  const foot = `
  <div class="mb-foot">
    <span class="mb-muted">${
      state === "bad"
        ? "Fix the words above to save."
        : "Texts sent from now use these words. Texts already sent stay as they are."
    }</span>
    <button type="button" class="${OUTLINE} mb-btn">Use the original words</button>
    <button type="button" class="${PRIMARY} mb-btn"${state === "bad" ? " disabled" : ""}>Save</button>
  </div>`;
  return `<div class="mb-wrap">${left}${right}</div>${foot}`;
}

const MESSAGES = [
  ["Asking for a time", "Text or email to the tenant, or to the customer when the job has no tenant", "Your words since 3 Dec"],
  ["Tenant not answering", "Email to the property manager", "Original words"],
  ["Job report", "Email to the agency, or to the customer", "Original words"],
];

const SCREENS = [
  { name: "messages-in-jobs-settings", title: "Jobs settings: the messages", kind: "list" },
  { name: "changing-the-words", title: "Changing the words of a message", kind: "editor", state: "ok" },
  { name: "adding-a-blank", title: "Adding a blank", kind: "editor", state: "ok", open: true },
  { name: "a-blank-with-nothing-in-it", title: "A blank with nothing in it", kind: "editor", state: "bad" },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const screen of SCREENS) {
    for (const [view, base] of Object.entries(BASES)) {
      const page = await browser.newPage({ viewport: { width: base.w, height: base.h } });
      await page.goto(`file://${base.file}`);
      const html = await page.evaluate(
        ({ screen, view, body, sheet, style, messages, minHeight }) => {
          const frame = document.getElementById("frame");
          frame.dataset.mb = view;
          frame.style.position = "relative";
          const header = document.querySelector("header[data-slot=page-header]");
          const content = header.nextElementSibling;
          const st = document.createElement("style");
          st.textContent = style;
          document.head.appendChild(st);
          document.title = screen.title + (view === "phone" ? " · phone" : "");
          document
            .querySelector("meta[name=screen]")
            .setAttribute(
              "content",
              "A mockup for the owner's interview, stage 127 (docs/stages/127-message-blanks.md). Drawn by hand on the Jobs settings mockup's shell. No FigCraft frame yet.",
            );
          if (screen.kind === "list") {
            // The page as it is, with the messages after the types of work.
            const lists = [...content.children].filter((c) => c.tagName === "DIV");
            const types = lists[lists.length - 1];
            const group = types.cloneNode(true);
            group.querySelector("span").textContent = "Messages";
            group.querySelectorAll("span")[1].textContent = String(messages.length);
            const card = group.children[1];
            const row = card.children[1].cloneNode(true);
            card.innerHTML = "";
            messages.forEach(([title, line, fact], i) => {
              const r = row.cloneNode(true);
              if (i === 0) r.firstElementChild.remove();
              const inner = r.lastElementChild;
              const spans = inner.querySelectorAll("span");
              spans[0].textContent = title;
              spans[1].textContent = line;
              spans[1].className = "text-xs text-muted-foreground self-stretch";
              // One fact: whose words are in force.
              [...inner.children].slice(1).forEach((c) => c.remove());
              const f = document.createElement("span");
              f.className = "mb-facts";
              f.textContent = fact;
              inner.appendChild(f);
              card.appendChild(r);
            });
            content.appendChild(group);
          } else {
            header.querySelector("h1").textContent = "Asking for a time";
            const back = document.createElement("span");
            back.className = "mb-back";
            back.textContent = "‹ Jobs settings";
            header.insertBefore(back, header.firstElementChild);
            content.innerHTML = body;
          }
          // The frame takes the page's own height.
          frame.style.height = "auto";
          const pop = frame.querySelector(".mb-pop");
          const popEnd = pop ? Math.ceil(pop.getBoundingClientRect().bottom + window.scrollY) + 24 : 0;
          const natural = Math.max(minHeight, popEnd, Math.ceil(frame.getBoundingClientRect().height));
          let height = natural;
          if (screen.open && view === "phone") {
            height = minHeight;
            const shade = document.createElement("div");
            shade.className = "mb-shade";
            const sh = document.createElement("div");
            sh.className = "mb-sheet";
            sh.innerHTML = `<div class="mb-grab"></div>${sheet}`;
            frame.appendChild(shade);
            frame.appendChild(sh);
          }
          frame.style.height = `${height}px`;
          document
            .querySelector("meta[name=kim-frame]")
            .setAttribute("content", `${view === "phone" ? 390 : 1280}x${height}`);
          return `<!doctype html>\n${document.documentElement.outerHTML}\n`;
        },
        {
          screen,
          view,
          body: screen.kind === "editor" ? editor({ view, state: screen.state, open: screen.open }) : "",
          sheet: blankList("Suburb"),
          style: STYLE,
          messages: MESSAGES,
          minHeight: base.h,
        },
      );
      const file = path.join(OUT, `${screen.name}${view === "phone" ? "-phone" : ""}.html`);
      fs.writeFileSync(file, html.replaceAll("../../shared/css/", "../shared/css/"));
      await page.close();
      if (SHOTS) {
        // Check it as saved.
        fs.mkdirSync(SHOTS, { recursive: true });
        const check = await browser.newPage({ viewport: { width: base.w, height: base.h } });
        await check.goto(`file://${file}`);
        await check.screenshot({ path: path.join(SHOTS, `${screen.name}-${view}.png`), fullPage: true });
        await check.close();
      }
      console.log(file);
    }
  }
  await browser.close();
})();
