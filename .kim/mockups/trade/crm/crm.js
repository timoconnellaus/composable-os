// Copied from the gym CRM mock-ups (.kim/mockups/gym/crm on the gym-crm-mockups branch), with the
// form marks of the Tradies rule (only "(optional)" is marked) and the Tradies slices.
// What the CRM mock-ups share: the parts (drawn with the classes in kit.js), the staff shell,
// and a small loop that redraws the page from its state after each press or keystroke.
(function () {
  const K = window.KIT;
  const C = K.cls;
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const fill = (t, o) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => o[k] ?? "");
  const at = (o) =>
    Object.entries(o || {})
      .filter(([, v]) => v !== false && v != null)
      .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${esc(v)}"`))
      .join("");
  const ic = (name, cls) => (cls ? K.icons[name].replace('class="lucide', `class="${cls} lucide`) : K.icons[name]);
  const get = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), App.S);
  const set = (path, v) => {
    const keys = path.split(".");
    const last = keys.pop();
    keys.reduce((o, k) => o[k], App.S)[last] = v;
  };
  // What a press does: data-do names the action, data-arg its one argument.
  const act = (o) => at({ "data-do": o.do, "data-arg": o.arg, "data-name": o.name, disabled: o.disabled, "aria-label": o.aria, title: o.title });

  const P = {
    esc,
    ic,
    btn(label, o = {}) {
      const variant = o.variant ?? "outline";
      const size = o.size ?? "default";
      return `<button type="button" data-slot="button" data-variant="${variant}" data-size="${size}" class="${esc(C[`button/${variant}/${size}`] ?? C[`button/${variant}/default`])} ${o.cls ?? ""}"${act(o)}>${o.icon ? ic(o.icon) : ""}${esc(label)}</button>`;
    },
    badge: (text, variant = "secondary") => `<span data-slot="badge" data-variant="${variant}" class="${esc(C[`badge/${variant}`] ?? C["badge/secondary"])}">${esc(text)}</span>`,
    count: (n) => `<span data-slot="page-count" class="${esc(C["page-count"])}">${esc(n)}</span>`,
    avatar: (initials) => `<span class="c-avatar" aria-hidden="true">${esc(initials)}</span>`,
    field(label, control, o = {}) {
      return `<div role="group" data-slot="field" data-orientation="vertical" class="${esc(C.field)}"><label data-slot="field-label" class="${esc(C["field-label"])}"${at({ for: o.id })}>${esc(label)}${o.need === "optional" ? `<span class="c-need">(optional)</span>` : ""}</label>${control}${o.desc ? `<p data-slot="field-description" class="${esc(C["field-description"])}">${o.desc}</p>` : ""}${o.error ? `<div role="alert" data-slot="field-error" class="${esc(C["field-error"])}">${esc(o.error)}</div>` : ""}</div>`;
    },
    input(o) {
      return `<input data-slot="input" data-size="default" class="${esc(C["input/default"])}"${at({ id: o.id, "data-bind": o.bind, value: get(o.bind) ?? "", placeholder: o.placeholder, "aria-label": o.aria, inputmode: o.mode, autocomplete: "off", "aria-required": o.req ? "true" : null, "aria-invalid": o.invalid ? "true" : null })}>`;
    },
    textarea(o) {
      return `<textarea data-slot="textarea" data-size="default" class="${esc(C["textarea/default"])}"${at({ id: o.id, "data-bind": o.bind, placeholder: o.placeholder, "aria-label": o.aria, rows: o.rows ?? 3 })}>${esc(get(o.bind) ?? "")}</textarea>`;
    },
    // A select: its trigger is the shared part; its list opens under it.
    select(o) {
      const value = get(o.bind);
      const options = o.options.map((x) => (typeof x === "string" ? { v: x, label: x } : x));
      const now = options.find((x) => x.v === value);
      const open = UI.open === o.bind;
      const list = open
        ? `<div class="c-menu ${o.up ? "c-up" : ""} ${o.right ? "c-right" : ""}" role="listbox">${options
            .map((x) =>
              x.sep
                ? '<div class="c-opt-sep"></div>'
                : `<div class="c-opt" role="option" aria-selected="${x.v === value}"${at({ "aria-disabled": x.disabled ? "true" : null, "data-do": x.disabled ? null : x.do ?? "pick", "data-bind": o.bind, "data-arg": x.v })}>${x.icon ? ic(x.icon, "size-4") : ""}<span>${esc(x.label)}</span>${x.n != null ? `<span class="c-n">${esc(x.n)}</span>` : ""}</div>`,
            )
            .join("")}</div>`
        : "";
      const size = o.size ?? "default";
      return `<span class="c-select ${o.fill ? "c-fill" : ""}"><button type="button" role="combobox" aria-expanded="${open}" data-state="${open ? "open" : "closed"}" data-slot="select-trigger" data-size="${size}" class="${esc(C[`select-trigger/${size}`])}"${at({ id: o.id, "data-do": "open", "data-arg": o.bind, "data-name": o.name, "aria-label": o.aria, "data-placeholder": now ? null : "" })}><span data-slot="select-value" style="pointer-events:none">${esc(now ? (o.prefix ?? "") + now.label : o.placeholder ?? "")}</span>${ic("chevron-down", "size-4 opacity-50")}</button>${list}</span>`;
    },
    // Fields of which one is enough: the group says so once, and its fields carry no mark.
    oneOf(label, inner) {
      return `<div role="group" class="c-oneof" aria-label="${esc(label)}, one required"><div class="c-oneof-h">${esc(label)}<span class="c-need">one required</span></div>${inner}</div>`;
    },
    // A person's name where one is added: first name required, last name optional.
    who(prefix) {
      return `<div class="c-two-col">${P.field("First name", P.input({ bind: `${prefix}.first`, id: `${prefix}-first`, req: true }), { id: `${prefix}-first`, need: "required" })}${P.field("Last name", P.input({ bind: `${prefix}.last`, id: `${prefix}-last` }), { id: `${prefix}-last`, need: "optional" })}</div>`;
    },
    // The two ways to reach a customer; one is enough, and the form says so at the field when neither is given.
    reach(prefix, error) {
      return P.field("Mobile", P.input({ bind: `${prefix}.mobile`, id: `${prefix}-mobile`, mode: "tel", invalid: !!error }), { id: `${prefix}-mobile`, error }) + P.field("Email", P.input({ bind: `${prefix}.email`, id: `${prefix}-email`, mode: "email" }), { id: `${prefix}-email`, need: "optional" });
    },
    full: (a) => [a.first, a.last].map((v) => v.trim()).filter(Boolean).join(" "),
    switch_(o) {
      const on = !!get(o.bind);
      return `<button type="button" role="switch" aria-checked="${on}" data-state="${on ? "checked" : "unchecked"}" data-slot="switch" class="${esc(C["switch/checked"].replace("phone:hidden", ""))}"${at({ "data-do": "toggle", "data-arg": o.bind, "aria-label": o.aria, "data-name": o.name })}><span data-state="${on ? "checked" : "unchecked"}" data-slot="switch-thumb" class="${esc(C["switch-thumb/checked"])}"></span></button>`;
    },
    checkbox(o) {
      const on = o.on ?? !!get(o.bind);
      return `<button type="button" role="checkbox" aria-checked="${on}" data-state="${on ? "checked" : "unchecked"}" data-slot="checkbox" class="${esc(C[on ? "checkbox/checked" : "checkbox/unchecked"])}"${at({ "data-do": o.do ?? "toggle", "data-arg": o.arg ?? o.bind, "aria-label": o.aria })}>${on ? ic("check", "size-3.5") : ""}</button>`;
    },
    // A filter that is on or off, with the number of rows it holds.
    toggle(label, o) {
      return `<button type="button" aria-pressed="${!!o.on}" data-state="${o.on ? "on" : "off"}" data-slot="toggle" class="${esc(C[o.on ? "toggle/on" : "toggle/off"])}"${act(o)}>${esc(label)}${o.n != null ? `<span class="c-n">${esc(o.n)}</span>` : ""}</button>`;
    },
    tabs(items, current, action) {
      return items
        .map((t) => {
          const on = t === current;
          return `<button type="button" role="tab" aria-selected="${on}" data-state="${on ? "active" : "inactive"}" data-slot="tabs-trigger" data-size="default" class="${esc(C[`tabs-trigger/default/${on ? "active" : "inactive"}`])}"${at({ "data-do": action, "data-arg": t })}><span data-slot="tabs-trigger-label" class="${esc(C["tabs-trigger-label"])}">${esc(t)}</span><span data-slot="tabs-trigger-line" aria-hidden="true" class="${esc(C["tabs-trigger-line"])}"></span></button>`;
        })
        .join("");
    },
    tabsBar: (items, current, action) => fill(K.shell.tabsBar, { tabs: P.tabs(items, current, action) }),
    header(o) {
      const back = o.back ? `<a data-slot="page-back" class="${esc(C["page-back"])}" data-do="${esc(o.backDo)}" style="cursor:pointer">${ic("chevron-left", "size-4")}${esc(o.back)}</a>` : "";
      const head = fill(K.shell.header, { title: esc(o.title), count: o.count != null ? P.count(o.count) : "", actions: o.actions ?? "" });
      return back ? head.replace(/(<header[^>]*>)/, `$1${back}`) : head;
    },
    sheet(o) {
      return `<div data-state="open" data-slot="sheet-overlay" class="${esc(C["sheet-overlay"])}" data-do="close"></div><div role="dialog" data-state="open" data-slot="sheet-content" aria-label="${esc(o.title)}" class="${esc(C["sheet-content"])} ${o.wide ? "c-wide" : ""}"><div data-slot="sheet-header" class="${esc(C["sheet-header"])}"><h2 data-slot="sheet-title" class="${esc(C["sheet-title"])}">${esc(o.title)}</h2>${o.desc ? `<p data-slot="sheet-description" class="${esc(C["sheet-description"])}">${esc(o.desc)}</p>` : ""}</div><div data-slot="sheet-body" class="${esc(C["sheet-body"])}">${o.body}</div>${o.footer ? `<div data-slot="sheet-footer" class="${esc(C["sheet-footer"])}">${o.footer}</div>` : ""}<button type="button" data-slot="sheet-close" class="${esc(C["sheet-close"])}" data-do="close"><span class="flex size-4 items-center justify-center">${ic("x")}</span><span class="sr-only">Close</span></button></div>`;
    },
    dialog(o) {
      return `<div data-state="open" data-slot="dialog-overlay" class="${esc(C["dialog-overlay"])}" data-do="close"></div><div role="dialog" data-state="open" data-slot="dialog-content" aria-label="${esc(o.title)}" class="${esc(C["dialog-content"])}"><div data-slot="dialog-header" class="${esc(C["dialog-header"])}"><h2 data-slot="dialog-title" class="${esc(C["dialog-title"])}">${esc(o.title)}</h2>${o.desc ? `<p data-slot="dialog-description" class="${esc(C["dialog-description"])}">${esc(o.desc)}</p>` : ""}</div>${o.body ?? ""}<div data-slot="dialog-footer" class="${esc(C["dialog-footer"])}">${o.footer}</div></div>`;
    },
    toast(t) {
      return `<div class="c-toast" role="status" data-name="toast">${ic("check")}<div><div class="c-t">${esc(t.title)}</div>${t.desc ? `<div class="c-d">${esc(t.desc)}</div>` : ""}</div>${t.do ? P.btn(t.action ?? "Undo", { size: "sm", do: t.do, arg: t.arg }) : ""}</div>`;
    },
    empty(o) {
      return `<div data-slot="empty-state" class="${esc(C["empty-state"])}"><div data-slot="empty-header" class="${esc(C["empty-header"])}"><div data-slot="empty-title" class="${esc(C["empty-title"])}">${esc(o.title)}</div>${o.desc ? `<div data-slot="empty-description" class="${esc(C["empty-description"])}">${esc(o.desc)}</div>` : ""}</div>${o.action ? `<div data-slot="empty-content" class="${esc(C["empty-content"])}">${o.action}</div>` : ""}</div>`;
    },
    // The staff shell around a page. side: [{ icon, label, do }], with the current one named.
    shell(o) {
      const slices = (o.slices ?? ["Today", "Jobs", "Customers", "Stock", "Team"]).map((label) => fill(label === o.slice ? K.shell.sliceCurrent : K.shell.slice, { label })).join("");
      const side = o.side
        .map((s) => fill(K.shell.side, { icon: ic(s.icon), label: esc(s.label), active: String(s.label === o.place) }).replace("<button", `<button${at({ "data-do": s.do, "data-arg": s.arg })}`))
        .join("");
      return fill(K.shell.frame, { business: esc(o.business), slices, side, initials: esc(o.initials), user: esc(o.user), main: o.main });
    },
  };

  const UI = { open: null };
  const App = {
    S: {},
    actions: {},
    view: () => "",
    title: "",
    jumps: [],
    // A page whose screens share one story keeps its state between jumps; this starts the story again.
    again: null,
    at: "",
    // A page may watch a value change (after a pick, a toggle or typing).
    changed: () => {},
    draw() {
      const root = document.getElementById("app");
      const active = document.activeElement;
      const bind = active?.dataset?.bind;
      const caret = bind && "selectionStart" in active ? active.selectionStart : null;
      const scroll = [...root.querySelectorAll("[data-kit=main],[data-slot=sheet-body],.c-board,.c-site")].map((e) => [e.getAttribute("data-kit") || e.getAttribute("data-slot") || e.className, e.scrollTop, e.scrollLeft]);
      root.innerHTML = App.view();
      for (const [key, top, left] of scroll) {
        const e = [...root.querySelectorAll("[data-kit=main],[data-slot=sheet-body],.c-board,.c-site")].find((x) => (x.getAttribute("data-kit") || x.getAttribute("data-slot") || x.className) === key);
        if (e) { e.scrollTop = top; e.scrollLeft = left; }
      }
      if (bind) {
        const again = root.querySelector(`[data-bind="${bind}"]:is(input,textarea)`);
        if (again) { again.focus(); if (caret != null) try { again.setSelectionRange(caret, caret); } catch {} }
      }
      const bar = document.querySelector(".wt-bar");
      bar.innerHTML = `<b>${esc(App.title)}</b>${App.jumps.map((j) => `<button type="button" data-jump="${esc(j.id)}" aria-current="${j.id === App.at}">${esc(j.label)}</button>`).join("")}${App.again ? '<span style="flex:1"></span><button type="button" data-again="1">Start again</button>' : ""}`;
    },
    go(id) {
      const jump = App.jumps.find((j) => j.id === id) ?? App.jumps[0];
      App.at = jump.id;
      UI.open = null;
      App.S.toast = null;
      jump.start();
      history.replaceState(null, "", "#" + jump.id);
      App.draw();
      document.querySelector("[data-kit=main]")?.scrollTo(0, 0);
    },
    start() {
      document.body.insertAdjacentHTML("afterbegin", '<nav class="wt-bar" data-name="walkthrough bar"></nav><div id="app"></div>');
      document.addEventListener("click", (e) => {
        if (e.target.closest("[data-again]")) { App.again(); return App.go(App.at); }
        const jump = e.target.closest("[data-jump]");
        if (jump) return App.go(jump.dataset.jump);
        const el = e.target.closest("[data-do]");
        const inMenu = e.target.closest(".c-select");
        if (!el) {
          if (UI.open && !inMenu) { UI.open = null; App.draw(); }
          return;
        }
        const what = el.dataset.do;
        const arg = el.dataset.arg;
        if (what === "open") UI.open = UI.open === arg ? null : arg;
        else {
          UI.open = null;
          if (what === "pick") { set(el.dataset.bind, arg); App.changed(el.dataset.bind, arg); }
          else if (what === "toggle") { set(arg, !get(arg)); App.changed(arg, get(arg)); }
          else {
            if (what !== "close") App.S.toast = null;
            App.actions[what]?.(arg, el);
          }
        }
        App.draw();
      });
      document.addEventListener("input", (e) => {
        const bind = e.target.dataset?.bind;
        if (!bind) return;
        set(bind, e.target.value);
        App.changed(bind, e.target.value);
        App.draw();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { UI.open = null; App.actions.close?.(); App.draw(); }
      });
      App.go(location.hash.slice(1));
      document.body.dataset.ready = "1";
    },
  };
  window.P = P;
  window.App = App;
  window.UI = UI;
})();
