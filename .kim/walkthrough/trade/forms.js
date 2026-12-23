// What a form in a click-through does when it is filled in: a select opens and takes a choice, a
// switch turns on, one of a set of choices is picked, a number
// goes up or down, and an item added to a quote or an invoice
// changes its totals. dom.mjs marks the parts (data-wt-*); build.mjs puts this in a page that has any.
(() => {
  const near = (el, sel) => (el instanceof Element ? el.closest(sel) : null);
  const closeMenus = () => document.querySelectorAll("[data-wt-menu]").forEach((m) => m.remove());
  const money = (n) => `$${n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;

  function menu(at, rows, cls) {
    const m = document.createElement("div");
    m.setAttribute("role", "listbox");
    m.dataset.wtMenu = "";
    m.className = `absolute z-50 flex flex-col rounded-md border border-border bg-popover text-popover-foreground p-1 shadow-md text-sm ${cls}`;
    m.style.cssText = "top:calc(100% + 4px);left:0;right:0";
    for (const [words, side, press] of rows) {
      const o = document.createElement("button");
      o.type = "button";
      o.setAttribute("role", "option");
      o.dataset.wtOption = words;
      o.className = "flex items-center justify-between gap-6 rounded-sm px-2 py-1.5 text-left hover:bg-accent";
      o.innerHTML = '<span></span><span class="text-muted-foreground"></span>';
      o.children[0].textContent = words;
      o.children[1].textContent = side || "";
      o.addEventListener("click", (e) => {
        e.stopPropagation();
        closeMenus();
        press();
      });
      m.append(o);
    }
    at.style.position = "relative";
    at.append(m);
    m.scrollIntoView({ block: "nearest" });
  }

  function select(trigger) {
    const spec = JSON.parse(trigger.dataset.wtSelect);
    const name = trigger.getAttribute("aria-label");
    menu(
      trigger.parentElement,
      spec.options.map((words) => [
        words,
        "",
        () => {
          trigger.removeAttribute("data-placeholder");
          trigger.querySelector("[data-slot=select-value]").textContent = words;
          // What the page only knows once this is chosen, and what it said until then.
          for (const e of document.querySelectorAll("[data-wt-after]")) if (e.dataset.wtAfter === name) e.hidden = false;
          for (const e of document.querySelectorAll("[data-wt-until]")) if (e.dataset.wtUntil === name) e.hidden = true;
          // A choice can fill another field in, as an agency brings its usual limit.
          for (const [other, value] of Object.entries(spec.fills || {})) {
            const field = document.querySelector(`[data-wt-in="${other}"]`);
            field.value = value;
            field.parentElement.querySelectorAll("[data-wt-later]").forEach((e) => (e.hidden = false));
          }
        },
      ]),
      "",
    );
  }

  function pick(row) {
    for (const r of row.parentElement.children) {
      const on = r === row;
      r.className = r.className
        .replace(on ? "bg-card border border-border" : "bg-accent border-2 border-foreground", on ? "bg-accent border-2 border-foreground" : "bg-card border border-border");
      const radio = r.querySelector("[role=radio]");
      radio.setAttribute("aria-checked", String(on));
      radio.dataset.state = on ? "checked" : "unchecked";
      radio.querySelector("[data-wt-dot]").hidden = !on;
    }
  }

  // An item is added: its line appears, and every sum on the page follows it.
  function add(button) {
    const box = button.closest("[data-wt-items]");
    const spec = JSON.parse(box.dataset.wtItems);
    const lines = [...box.querySelectorAll("[data-wt-line]")];
    const left = lines.filter((l) => l.hidden);
    menu(
      button.parentElement,
      left.map((l) => [l.dataset.wtLine, money(Number(l.dataset.wtPrice)), () => {
        l.hidden = false;
        button.parentElement.before(l);
        sum(box, spec);
      }]),
      "min-w-72",
    );
  }
  function sum(box, spec) {
    const cents = [...box.querySelectorAll("[data-wt-line]")].filter((l) => !l.hidden).reduce((n, l) => n + Math.round(Number(l.dataset.wtPrice) * 100), 0);
    const total = cents + Math.round(cents / 10);
    const deposit = spec.paid != null ? spec.paid * 100 : Math.round((total * (spec.deposit || 0)) / 100);
    const v = { subtotal: cents, gst: total - cents, total, deposit, balance: Math.max(0, total - deposit), over: total - (spec.limit || 0) * 100, under: (spec.limit || 0) * 100 - total };
    const stage = box.closest("#wt-stage") || document;
    stage.querySelectorAll("[data-wt-sum]").forEach((e) => (e.textContent = e.dataset.wtSay ? e.dataset.wtSay.replace("{}", money(v[e.dataset.wtSum] / 100)) : money(v[e.dataset.wtSum] / 100)));
    const all = [...box.querySelectorAll("[data-wt-line]")].every((l) => !l.hidden);
    box.querySelectorAll("[data-wt-add]").forEach((b) => (b.parentElement.hidden = all));
    const over = Boolean(spec.limit) && v.over > 0;
    stage.querySelectorAll("[data-wt-when]").forEach((e) => (e.hidden = e.dataset.wtWhen === "over" ? !over : e.dataset.wtWhen === "notover" ? over : e.dataset.wtWhen === "some" ? cents === 0 : cents > 0));
  }

  document.addEventListener("click", (e) => {
    const trigger = near(e.target, "[data-wt-select]");
    const open = near(e.target, "[data-wt-menu]");
    if (!open) closeMenus();
    if (trigger) return select(trigger);
    const button = near(e.target, "[data-wt-add]");
    if (button) return add(button);
    const step = near(e.target, "[data-wt-step]");
    if (step) {
      const n = step.parentElement.querySelector("[data-wt-count]");
      n.textContent = String(Math.max(1, Number(n.textContent) + Number(step.dataset.wtStep)));
      return;
    }
    const row = near(e.target, "[data-wt-radio]");
    if (row) return pick(row);
    const sw = near(e.target, "[data-wt-switch]");
    if (sw) {
      const on = sw.dataset.on !== "yes";
      sw.dataset.on = on ? "yes" : "no";
      for (const x of sw.querySelectorAll("[data-state]")) x.dataset.state = on ? "checked" : "unchecked";
      for (const x of sw.querySelectorAll("[role=switch]")) x.setAttribute("aria-checked", String(on));
    }
  });
})();
