// The frames check's structure check (stage 96): what a frame's page holds, layer by layer, against
// what the code screen drew, so a thin mark the picture measure lets pass (an icon, a chosen day) is
// still caught. Deterministic: no pictures.
//
// - Every part instance and every icon in the page (its code link's component) has its rendered
//   component, found by the part's root in React's tree (its function's name; a lucide icon's name
//   without "Icon"), in the same order. What is missing or extra is named by layer path.
// - Every part drawn in both is drawn in the design's variant: each prop the instance's variant and
//   its true or false properties give the part through its link (WorkRow's state, hasAction)
//   against the prop the code passed.
// - Every {field} and word key the page shows is drawn, in the same order within each container
//   (the layer that holds them).

import { heldFor, sitePageOf } from "./gen/core.mjs";
import { linkOf, readConnect } from "./gen/links.mjs";
import { children, componentOf, node } from "./gen/read.mjs";

let connect = null;

/** Parts the code wraps others in for their context (a Tabs root and its list). */
const CONTEXT_ROOTS = new Set(["Tabs", "TabsList"]);

/** The content of a menu opened over the page: what it holds is compared as the menu's own. */
const MENU = /^(DropdownMenu|ContextMenu|Menubar|Popover)Content$/;

/** A component's name as the check compares it: an icon's without its "Icon". */
const bare = (name) => String(name ?? "").replace(/Icon$/, "");

/** Every part a code link names: the components the check looks for. */
export function linkedNames() {
  connect ??= readConnect();
  const out = new Set();
  // An icon's link (PlusIcon) is not a part: icons are told by their svg.
  for (const l of [...connect.values(), ...connect.regions.values()])
    if (l?.name && !/Icon$/.test(l.name)) out.add(l.name);
  return out;
}

/**
 * A field's or word key's layer name: {title}, gym.app.title, or a word key whose words hold
 * values (gym.session.setOf: Set {n} of {total}).
 */
export const isField = (name) =>
  /^\{[\w]+\}$/.test(name ?? "") ||
  /^[a-z][\w-]*(\.[\w-]+)+$/.test(name ?? "") ||
  /^[a-z][\w-]*(\.[\w-]+)+: .*\{[A-Za-z_]\w*\}/.test(name ?? "");

/** A variant drawn chosen: pressed, checked, selected, active, current or on. */
const CHOSEN = /^(pressed|checked|selected|active|current|on)$/;
const chosen = (variant = {}) =>
  Object.entries(variant).some(
    ([k, v]) => (CHOSEN.test(k) && v === "true") || (/^state$/i.test(k) && CHOSEN.test(v)),
  );

/** A code part's props the design chooses its variant by, when the design's variants are known. */
const axisProps = (p, axes) => {
  const keys = axes?.get(p.name);
  if (!keys || !p.props) return p.props;
  return Object.fromEntries(Object.entries(p.props).filter(([k]) => keys.has(k)));
};

/** "chevron-right" -> "ChevronRight": a lucide icon's component. */
const pascal = (s) =>
  String(s)
    .split(/[-_ ]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");

/**
 * The page's parts and icons, in order, and the words of its fields and word keys, by container.
 * A part is the page's own: what a part draws inside itself is its own code's (the parts checks
 * check that), but for what its slots hold and the icons it shows.
 */
export function expected(doc, page, { placed = false, unwrap = false, drawn = new Set() } = {}) {
  // A part of the product file's own the screen draws as its own layers: every one with --unwrap,
  // and a website's page under its SiteHeader (gen/core.mjs, buildPart and sitePageOf).
  const sitePage = page.type === "instance" ? null : sitePageOf(doc, page);
  const ownLayers = (n) => {
    if (n.type !== "instance") return false;
    if (sitePage && n.id === sitePage.id) return true;
    if (!unwrap) return false;
    const info = componentOf(doc, n);
    return (
      Boolean(info) && !doc.fromLibrary.has(info.comp.id) && !doc.fromLibrary.has(info.set?.id)
    );
  };
  connect ??= readConnect();
  const linkHeld = (n) => {
    if (n.type !== "instance") return null;
    const info = componentOf(doc, n);
    return info ? linkOf(doc, info.comp, info.set, connect) : null;
  };
  const parts = [];
  const texts = [];
  const axes = new Map();
  const trail = (n) => {
    const names = [];
    for (let m = n; m && m.id !== page.id; m = m.parent !== undefined ? node(doc, m.parent) : null)
      names.unshift(m.name);
    return names.join(" / ");
  };
  // nested: the nearest part holding n is drawn by another part's code (TileRow in AgencyTilesPhone):
  // its slots and holes are that code's, not the screen's.
  const heldIds = new Set();
  const walk = (n, inPart, up = new Set(), nested = false) => {
    if (!n || n.visible === false) return;
    // A layer the screen's region names with --draw is the caller's place (the page a sheet is
    // opened over): what it holds is not this screen's.
    if (drawn.has(n.name)) return;
    let inside = n.prop_refs?.slot && !nested ? false : inPart;
    const asFrame = ownLayers(n);
    const drawnByPart = n.type === "instance" && !asFrame && inPart;
    if (n.type === "instance" && !asFrame) {
      const info = componentOf(doc, n);
      const link = info ? linkOf(doc, info.comp, info.set, connect) : null;
      // A part only the design draws (the phone's status bar) is no code of ours.
      if (info && !link?.template && connect.designOnly?.has(info.name)) return;
      // An icon is the one its link draws (Native / Icon / close is lucide's X), else its name's.
      const icon = info?.name.match(/(?:^|\/ )Icon \/ ([\w-]+)$/)?.[1];
      const drawsIcon = String(link?.template ?? "").match(/\bicon=\{([A-Z]\w*)\}/)?.[1];
      // The axes a part's variants are chosen by (a SettingSentence's control, not its checked).
      if (link?.name && info?.variant)
        axes.set(
          link.name,
          new Set([...(axes.get(link.name) ?? []), ...Object.keys(info.variant)]),
        );
      if (icon) parts.push({ name: `icon ${bare(drawsIcon ?? pascal(icon))}`, path: trail(n) });
      else if (link?.name && /Icon$/.test(link.name))
        parts.push({ name: `icon ${bare(link.name)}`, path: trail(n) });
      else if (link?.name && !inside)
        parts.push({
          name: link.name + (chosen(info.variant) ? " (chosen)" : ""),
          path: trail(n),
          props: propsOf(n, info, link),
        });
      if (link?.name) inside = true;
    }
    if (n.type === "text" && isField(n.name) && String(n.characters ?? "").trim())
      texts.push({ text: norm(n.characters), path: trail(n), container: n.parent });
    // A part the instance holds that its link leaves to the code (RecordLayout's recordHeader={…}
    // and its RecordHeader) is the screen's to draw, as a slot's content is.
    // So is a layer the link fills by its name ({footer}: the Sheet's footer and its buttons).
    const own = drawnByPart || asFrame ? null : linkHeld(n);
    const tpl = String(own?.template ?? "");
    // A name the link maps by its values (OptionCard's control={control}: radio or check) is the
    // part's own variant, not a place the screen fills: what a layer of that name holds (the
    // OptionCard's control and its RadioGroupItem) is the part's code's.
    const variants = new Set(Object.keys(own?.values ?? {}));
    const given = new Set([...tpl.matchAll(/\s(\w+)=\{…\}/g)].map((m) => m[1]));
    // A part held deeper for a hole (PageHeader's count={…}: the PageCount in its title row) is the
    // screen's too, unless a boolean of the hole's name hides it.
    if (own)
      for (const attr of given) {
        if (n.kind?.props?.[attr] === false) continue;
        const h = heldFor(doc, n, attr);
        if (h && !children(doc, n).includes(h)) heldIds.add(h.id);
      }
    // (a name the outer part fills reaches the part it is drawn by: ItemSheet's footer, in its Sheet)
    const named = new Set([
      ...up,
      ...[...tpl.matchAll(/>\{(\w+)\}</g)].map((m) => m[1]),
      ...[...tpl.matchAll(/\s(\w+)=\{(\w+)\}/g)]
        .filter((m) => m[1] === m[2] && !variants.has(m[1]))
        .map((m) => m[1]),
    ]);
    // A part that leaves its children to the code (a Field: >{…}<) draws the parts it holds, and
    // the frames it lays them out in (a Field's control and its FieldContent) are the screen's.
    const kidsGiven = />\{…\}</.test(tpl);
    for (const k of children(doc, n))
      walk(
        k,
        (kidsGiven && k.type === "frame") ||
          ((kidsGiven || given.has(camelName(k.name)) || heldIds.has(k.id)) &&
            k.type === "instance") ||
          (named.has(camelName(k.name)) && k.type !== "text" && !pictured(k))
          ? false
          : inside,
        n.type === "instance" && !asFrame ? named : new Set(),
        n.type === "instance" && !asFrame ? drawnByPart : nested,
      );
  };
  // A layer the link names that shows a picture (Photo's picture={picture}: an image fill) is the
  // part's picture prop, not a place the screen fills: what it holds (Photo's pick Checkbox) is the
  // part's code's.
  const pictured = (k) => {
    for (let m = k; m; m = m.source !== undefined ? node(doc, m.source) : null)
      if (m.fills) return m.fills.some((f) => f.type === "image" && f.visible !== false);
    return false;
  };
  // A part drawn over the screen (a sheet, a dialog) is its own page: the part itself is placed.
  // A page that is an instance itself (a frame's body, a product part the screen draws as its
  // own layers with --unwrap) holds the page's parts: they are walked, not the part.
  if (page.type === "instance" && placed) walk(page, false);
  else for (const k of children(doc, page)) walk(k, false);
  // An open menu's content (a row's menu) is the menu's own: the code opens it over the page,
  // wherever its trigger is, so it is compared on its own, in its own order.
  const menus = parts.filter((p) => MENU.test(p.name)).map((p) => p.path);
  for (const p of parts)
    if (menus.some((m) => p.path === m || p.path.startsWith(`${m} / `))) p.menu = true;
  return { parts, texts, axes };
}

/**
 * The props an instance's variant and its true or false properties give its part, as its link
 * passes them (`layout={layout}`, through the link's values): what the code must draw it with. A
 * property the link does not pass (a breakpoint the part draws by the window's width) is the
 * part's own; a template that switches on it ({checked ? " defaultChecked" : ""}) says its own way.
 */
export function propsOf(n, info, link) {
  const tpl = String(link?.template ?? "");
  const passed = new Map(
    [...tpl.matchAll(/\s([A-Za-z][\w-]*)=\{(\w+)\}/g)].map((m) => [m[2], m[1]]),
  );
  const out = {};
  const give = (key, value) => {
    const prop = passed.get(key);
    if (!prop) return;
    const mapped = link.values?.[key]?.[String(value)];
    out[prop] = String(mapped === undefined ? value : mapped);
  };
  for (const [k, v] of Object.entries(info?.variant ?? {})) give(k, v);
  // The instance's own values (kind.props) over its component's defaults, as the generator reads them.
  const given = n.kind?.props ?? {};
  for (const [k, d] of Object.entries(info?.comp?.props ?? {}))
    if (d?.type === "boolean") {
      const v = given[k] ?? d.default;
      give(k, v === true || v === "true");
    }
  return Object.keys(out).length ? out : undefined;
}

/** A layer's name as a prop's: "RecordHeader" -> "recordHeader". */
const camelName = (s) => {
  const words = String(s ?? "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  return words
    .map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1)))
    .join("");
};

const norm = (s) => String(s).replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Runs in the page (Playwright's evaluate): the components React drew in #frame that show, in
 * order (each with whether the screen's view placed it itself, and whether it draws an svg of its
 * own: an icon), and the words of every shown element that holds words of its own, in order.
 */
export function collect() {
  const frame = document.getElementById("frame");
  if (!frame) return { parts: [], texts: [] };
  const key = Object.keys(frame).find((k) => k.startsWith("__reactFiber$"));
  const nameOf = (t, depth = 0) => {
    if (!t || depth > 3) return null;
    if (typeof t === "function") return t.displayName || t.name || null;
    if (typeof t === "object")
      return t.displayName || nameOf(t.render, depth + 1) || nameOf(t.type, depth + 1);
    return null;
  };
  const hostOf = (f) => {
    for (let c = f.child; c; c = c.child) {
      if (typeof c.type === "string") return c.stateNode;
      if (!c.child && c.sibling) break;
    }
    // A root that draws nothing of its own before a portal (a dialog's, a sheet's): the first
    // element it draws, wherever the portal puts it.
    const stack = f.child ? [f.child] : [];
    while (stack.length) {
      const c = stack.pop();
      if (typeof c.type === "string") return c.stateNode;
      if (c.sibling) stack.push(c.sibling);
      if (c.child) stack.push(c.child);
    }
    return null;
  };
  // display: contents has no box of its own: its children show or not.
  const shows = (el, depth = 0) =>
    Boolean(el) &&
    (el.checkVisibility?.() ||
      (depth < 3 &&
        getComputedStyle(el).display === "contents" &&
        [...el.children].some((k) => shows(k, depth + 1))));
  const parts = [];
  let view = null;
  const walk = (f) => {
    for (let c = f; c; c = c.sibling) {
      if (typeof c.type !== "string" && c.type) {
        const name = nameOf(c.type);
        if (name === "Boundary") view = c.child;
        else if (name && c !== view) {
          const host = hostOf(c);
          // What the caller draws in a place of its own (data-callers: the page a sheet opens
          // over) is not the screen's.
          if (host?.closest?.("[data-callers]")) {
            walk(c.child);
            continue;
          }
          const owner = c._debugOwner;
          const props = {};
          for (const [k, v] of Object.entries(c.memoizedProps ?? {}))
            if (["string", "number", "boolean"].includes(typeof v)) props[k] = String(v);
          parts.push({
            name,
            props,
            host,
            own: Boolean(view && owner && owner.type === view.type),
            // drawn in an open menu's content, over the page (Radix's popper)
            menu: Boolean(host?.closest?.("[data-radix-popper-content-wrapper]")),
            svg: host?.tagName?.toLowerCase() === "svg",
            shown: shows(host),
            chosen: Boolean(
              host &&
                (/^(on|checked|active)$/.test(host.dataset?.state ?? "") ||
                  host.dataset?.active === "true" ||
                  ["aria-pressed", "aria-checked", "aria-selected"].some(
                    (a) => host.getAttribute?.(a) === "true",
                  ) ||
                  (host.getAttribute?.("aria-current") ?? "false") !== "false"),
            ),
          });
        }
      }
      walk(c.child);
    }
  };
  walk(key ? frame[key].child : null);
  // A flex child placed by its order (a phone's group drawn first, order-first) is where it
  // shows, as the design draws it, not where the markup has it.
  const placed = [frame, ...frame.querySelectorAll("*")].some(
    (el) => getComputedStyle(el).order !== "0",
  );
  const rank = new Map();
  const shownAt = (el) => {
    if (!el || !frame.contains(el)) return null;
    if (rank.has(el)) return rank.get(el);
    const out = [];
    for (let e = el; e && e !== frame && e.parentElement; e = e.parentElement)
      out.unshift(Number(getComputedStyle(e).order) || 0, [...e.parentElement.children].indexOf(e));
    rank.set(el, out);
    return out;
  };
  const before = (a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
  };
  const inOrder = (items, elOf) => {
    if (!placed) return items;
    let previous = [];
    const keyed = items.map((x, i) => {
      const k = shownAt(elOf(x)) ?? previous;
      previous = k;
      return { x, k, i };
    });
    keyed.sort((a, b) => before(a.k, b.k) || a.i - b.i);
    return keyed.map((e) => e.x);
  };
  parts.splice(0, parts.length, ...inOrder(parts, (p) => p.host));
  // An svg is one icon, drawn by the innermost component around it (Select's icon, its Slot and
  // the chevron are one ChevronDown).
  const last = new Map();
  for (const p of parts) if (p.svg) last.set(p.host, p);
  for (const p of parts) {
    if (p.svg && last.get(p.host) !== p) p.svg = false;
    delete p.host;
  }
  const texts = [];
  // The frame, and what a dialog or sheet over it draws in a portal outside it.
  const portals = [...document.body.children].filter(
    (el) => !el.contains(frame) && el.tagName !== "SCRIPT",
  );
  for (const el of [
    ...inOrder([...frame.querySelectorAll("*")], (e) => e),
    ...portals.flatMap((r) => [...r.querySelectorAll("*")]),
  ]) {
    let own = "";
    for (const t of el.childNodes) if (t.nodeType === 3) own += t.textContent;
    // A field's value is words it shows; with none, its placeholder.
    const field = el.tagName === "INPUT" || el.tagName === "TEXTAREA";
    if (!own && field && el.type !== "hidden" && el.value) own = el.value;
    if (!own && el.getAttribute("placeholder") && !el.value) own = el.getAttribute("placeholder");
    own = own.replace(/\s+/g, " ").trim();
    if (own && el.checkVisibility()) texts.push(own);
  }
  return { parts, texts };
}

/** The longest common run of two lists, as the pairs of indexes that match. */
function common(a, b) {
  const m = a.length;
  const n = b.length;
  const t = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < m && j < n; ) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/** What the code lacks or adds against the design: lines naming the layer paths. */
export function compare(want, found, names = linkedNames()) {
  const lines = [];
  // An icon is a component that draws its svg itself, wherever it is; a part, one the view placed.
  // A context root the code adds for its parts (tab triggers' Tabs and list) is no part of the
  // design's, unless the design draws one.
  const wanted = new Set(want.parts.map((p) => p.name));
  const placed = found.parts
    .filter((p) => p.shown && !(CONTEXT_ROOTS.has(p.name) && !wanted.has(p.name)))
    .map((p) => ({
      p,
      menu: Boolean(p.menu),
      name:
        p.svg && p.name !== "Icon" && !names.has(p.name)
          ? `icon ${bare(p.name)}`
          : p.own && names.has(p.name)
            ? // chosen as its element says (aria-pressed, data-state) or as its props draw it
              // (VisitChip's state="selected"), as the design's variant is read
              p.name + (p.chosen || chosen(axisProps(p, want.axes)) ? " (chosen)" : "")
            : null,
    }))
    .filter((x) => x.name);
  // The page, and an open menu's content on its own (it is drawn over the page, not in its flow).
  for (const menu of [false, true]) {
    const wants = want.parts.filter((p) => Boolean(p.menu) === menu);
    const here = placed.filter((x) => x.menu === menu);
    const drawn = here.map((x) => x.name);
    const pairs = common(
      wants.map((p) => p.name),
      drawn,
    );
    const hitA = new Set(pairs.map((p) => p[0]));
    const hitB = new Set(pairs.map((p) => p[1]));
    wants.forEach((p, i) => {
      if (!hitA.has(i)) lines.push(`missing ${p.name}: ${p.path}`);
    });
    drawn.forEach((name, j) => {
      if (hitB.has(j)) return;
      const before = pairs.filter((p) => p[1] < j).at(-1);
      lines.push(`extra ${name}${before ? ` after ${wants[before[0]].path}` : " first"}`);
    });
    // A part drawn in another variant (a row's layout, a button's size, a slot shown or not): each
    // prop the design's variant gives it, against the one the code passed. One the code leaves out
    // takes the part's default, which the part's own checks hold to the design's default.
    for (const [i, j] of pairs) {
      const w = wants[i].props ?? {};
      const got = here[j].p.props;
      if (!got) continue;
      for (const [k, v] of Object.entries(w))
        if (k in got && got[k] !== v)
          lines.push(
            `variant ${wants[i].name} ${k}: design ${v}, code ${got[k]}: ${wants[i].path}`,
          );
    }
  }
  // Words: in each container, in order, each within one element's words.
  const words = found.texts.map(norm);
  const byContainer = new Map();
  for (const t of want.texts) {
    if (!byContainer.has(t.container)) byContainer.set(t.container, []);
    byContainer.get(t.container).push(t);
  }
  for (const group of byContainer.values()) {
    let at = 0;
    for (const t of group) {
      const exact = (w) => w === t.text;
      const holds = (w) => w.includes(t.text);
      let i = words.findIndex((w, k) => k >= at && exact(w));
      if (i < 0) i = words.findIndex((w, k) => k >= at && holds(w));
      if (i >= 0) {
        at = i + 1;
        continue;
      }
      lines.push(
        words.some((w) => holds(w))
          ? `out of order "${t.text}": ${t.path}`
          : `missing "${t.text}": ${t.path}`,
      );
    }
  }
  return lines;
}
