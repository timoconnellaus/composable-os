#!/usr/bin/env node
// The screens the code draws, as HTML mockups in .kim/mockups (the plan:
// .kim/plans/2026-12-14-shared-components-in-kim-designs.md). Every frame in design/frames.json
// names the screen that draws it and the state it is drawn in; this draws each one as the frames
// check does (apps/screens/frames.html) and saves the page it drew: its markup as one .html file,
// and its stylesheets, fonts and pictures once each under .kim/mockups/shared/, by what they hold,
// so a thousand screens share one copy. `kim library` then shows them all on one canvas.
//
//   node design/tools/mockups.mjs                    every frame in design/frames.json
//   node design/tools/mockups.mjs bookings-class …   these screens' frames (or frame ids)
//
// A screen's code draws its page, as the frames check compares it; a staff screen's shell (the
// top bar, slices, sidebar and tabs are the app's) is drawn around it from the shell's own parts,
// with what the design's frame says (chromeOf). Needs the install's Vite and Playwright; not FigCraft.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { framesToCheck, openHarness } from "./frames.mjs";
import { node, ROOT, readDocument } from "./gen/read.mjs";

const OUT = join(ROOT, ".kim/mockups");
const SHARED = join(OUT, "shared");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));

const kebab = (name) =>
  String(name)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const hashOf = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);
const escapeHtml = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** The frame's page in its product file, and the section it sits in there, if any. */
function placeOf(f) {
  const doc = readDocument(f.file);
  const chain = [];
  for (let n = node(doc, Number(f.id)); n; n = n.parent != null ? node(doc, n.parent) : null)
    chain.unshift(n);
  // The document, its page, then sections down to the frame.
  const page = chain.find((n) => n.type === "PAGE" || n.type === "CANVAS") ?? chain[1] ?? chain[0];
  const section = chain.find((n) => n.type === "SECTION");
  return { page: page?.name ?? "screens", section: section?.name ?? "" };
}

/**
 * The toast a frame shows over its page (the library's Toast, placed on the frame): its words as
 * the frame says them, whether it carries the tick, and its action. The screen's code leaves a
 * toast to the action that raises it, so a mockup raises it here.
 */
function toastOf(f) {
  const doc = readDocument(f.file);
  const find = (id) => {
    const n = node(doc, id);
    if (!n || n.visible === false) return null;
    if (n.type === "instance" && n.name === "Toast") return n;
    for (const child of n.children ?? []) {
      const found = find(child);
      if (found) return found;
    }
    return null;
  };
  const toast = find(Number(f.id));
  if (!toast) return undefined;
  const texts = (id, out = []) => {
    const n = node(doc, id);
    if (!n || n.visible === false) return out;
    if (n.type === "text" && n.characters?.trim()) out.push(n.characters);
    for (const child of n.children ?? []) texts(child, out);
    return out;
  };
  const part = (name) =>
    (toast.children ?? []).find((id) => {
      const n = node(doc, id);
      return n?.name === name && n.visible !== false;
    });
  const [title, description] = part("content") ? texts(part("content")) : [];
  if (!title) return undefined;
  const action = part("ToastAction") ? texts(part("ToastAction"))[0] : undefined;
  return { success: Boolean(part("icon")), title, description, action };
}

/**
 * The staff shell a frame draws around its page (the library's Shell: top bar, slices, sidebar,
 * place tabs), as the frame says it: the business, who is signed in, the slices and which is
 * current, the menus and which row is current, the tabs. The screen's code draws the page alone
 * (the shell is the app's), so a mockup draws the shell's own parts around it from this. A frame
 * with no such shell (a website's page, a kiosk) gives none.
 */
function chromeOf(f) {
  if (f.native || String(f.box) === String(f.id)) return undefined;
  const doc = readDocument(f.file);
  const frame = node(doc, Number(f.id));
  const kids = (n) =>
    (n?.children ?? []).map((id) => node(doc, id)).filter((k) => k && k.visible !== false);
  // Never into the page: what it holds is the screen's.
  const find = (n, test) => {
    for (const k of kids(n)) {
      if (String(k.id) === String(f.box)) continue;
      if (test(k)) return k;
      const found = find(k, test);
      if (found) return found;
    }
    return null;
  };
  const all = (n, test, out = []) => {
    for (const k of kids(n)) {
      if (test(k)) out.push(k);
      else all(k, test, out);
    }
    return out;
  };
  const named = (n, name) => find(n, (k) => k.name === name);
  const text = (n) =>
    !n
      ? ""
      : n.type === "text"
        ? (n.characters ?? "")
        : (all(n, (k) => k.type === "text")[0]?.characters ?? "");
  // An instance's variant, as its component names it ("size=bar, current=true").
  const variant = (n) => {
    const name = node(doc, n.kind?.component)?.name ?? "";
    return Object.fromEntries(
      name.split(",").map((pair) => pair.split("=").map((part) => part.trim())),
    );
  };
  const setOf = (n) => {
    const comp = node(doc, n.kind?.component);
    return (comp?.parent != null ? node(doc, comp.parent)?.name : "") ?? "";
  };
  const iconOf = (n) => {
    const icon = find(n, (k) => k.type === "instance" && /^icon\b/.test(k.name));
    return icon ? (node(doc, icon.kind?.component)?.name ?? "").replace(/^icon\//, "") : "";
  };

  const topBar = find(frame, (k) => k.type === "instance" && k.name === "TopBar");
  if (!topBar) return undefined;
  const shell = node(doc, topBar.parent);
  const links = find(shell, (k) => k.type === "instance" && k.name === "SliceLinks");
  const slices = all(links ?? shell, (k) => k.type === "instance" && setOf(k) === "SliceLink").map(
    (k) => ({
      label: k.kind?.props?.label ?? text(named(k, "label")),
      current: variant(k).current === "true",
      waiting: k.kind?.props?.waiting === true,
      count: k.kind?.props?.hasBadge === true ? Number(text(named(k, "count"))) || 0 : undefined,
    }),
  );
  const rows = (n) =>
    all(n, (k) => k.type === "instance" && setOf(k) === "SidebarMenuButton").map((k) => ({
      label: text(named(k, "content") ?? k),
      icon: iconOf(k),
      current: variant(k).isActive === "true",
    }));
  const sidebar = find(shell, (k) => k.type === "instance" && k.name === "SliceSidebar");
  const tabs = find(shell, (k) => k.type === "instance" && k.name === "PlaceTabs");
  const user = named(topBar, "UserMenu");
  return {
    width: Math.round(frame.width),
    height: Math.round(frame.height),
    businessName: text(named(topBar, "business")),
    unread: text(named(named(topBar, "NotificationBell"), "count")),
    userName: user ? text(named(user, "userName")) : "",
    initials: user ? text(named(user, "Avatar")) : "",
    search: text(named(topBar, "search")),
    slices,
    sidebar: sidebar && {
      menu: rows(named(sidebar, "menu")),
      acrossLabel: text(find(sidebar, (k) => k.name === "SidebarGroupLabel")),
      across: rows(named(sidebar, "across")),
    },
    tabs:
      tabs &&
      all(tabs, (k) => k.type === "instance" && setOf(k) === "TabsTrigger").map((k) => ({
        label: k.kind?.props?.label ?? text(k),
        current: variant(k).state === "active",
      })),
  };
}

/** What the page holds once a frame is drawn: run in the browser. */
function snapshot() {
  // A field's value is its property, which markup doesn't carry: write each down.
  for (const el of document.querySelectorAll("input")) {
    if (el.type === "checkbox" || el.type === "radio") el.toggleAttribute("checked", el.checked);
    else el.setAttribute("value", el.value);
  }
  for (const el of document.querySelectorAll("textarea")) el.textContent = el.value;
  for (const el of document.querySelectorAll("option")) el.toggleAttribute("selected", el.selected);
  const sheets = [];
  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode?.id === "dialog-window") continue;
    try {
      const css = [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
      if (css.trim()) sheets.push({ css, base: sheet.href ?? location.href });
    } catch {
      // A sheet from another origin can't be read; the page says which below.
      sheets.push({ css: "", base: sheet.href ?? "" });
    }
  }
  const body = [...document.body.children]
    .filter((el) => el.tagName !== "SCRIPT" && el.tagName !== "STYLE")
    .map((el) => {
      // A row or cell outside a <table> (DataTableRow in a flex column) is dropped when markup
      // is read back, leaving its cells one under another: write it as a div with its role.
      const copy = el.cloneNode(true);
      const roles = { TR: "row", TD: "cell", TH: "columnheader" };
      for (const part of [...copy.querySelectorAll("tr, td, th")]) {
        if (part.closest("table")) continue;
        const div = document.createElement("div");
        for (const a of part.attributes) div.setAttribute(a.name, a.value);
        if (!div.hasAttribute("role")) div.setAttribute("role", roles[part.tagName]);
        div.append(...part.childNodes);
        part.replaceWith(div);
      }
      return copy.outerHTML;
    })
    .join("\n");
  const attrs = (el) =>
    [...el.attributes].map((a) => [a.name, a.value]).filter(([name]) => name !== "style");
  return {
    sheets,
    body,
    html: attrs(document.documentElement),
    bodyAttrs: attrs(document.body),
    bodyStyle: document.body.getAttribute("style") ?? "",
    origin: location.origin,
  };
}

const TYPES = {
  "font/woff2": "woff2",
  "font/woff": "woff",
  "font/ttf": "ttf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/svg+xml": "svg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * The screens designed with no frame in a FigCraft file (design/mockups.json, stage 105 on): each
 * entry's folder under .kim/mockups, its name, title, view, fixture state, size and shell. With
 * names given, only the entries whose name or folder is one of them.
 */
function newMockups(filter) {
  const file = join(ROOT, "design/mockups.json");
  if (!existsSync(file)) return [];
  const { mockups } = JSON.parse(readFileSync(file, "utf8"));
  return mockups.filter(
    (m) => !filter.length || filter.includes(m.name) || filter.includes(m.folder),
  );
}

async function main() {
  const frames = framesToCheck(only).filter((f) => !f.missing);
  const harness = await openHarness();
  /** What the page loads from the harness (a font, a picture), saved once: address to file name. */
  const assets = new Map();
  const asset = async (address) => {
    if (assets.has(address)) return assets.get(address);
    const got = await harness.page.evaluate(async (url) => {
      try {
        const response = await fetch(url);
        if (!response.ok) return null;
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000)
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return { type: response.headers.get("content-type") ?? "", body: btoa(binary) };
      } catch {
        return null;
      }
    }, address);
    let name = null;
    if (got) {
      const bytes = Buffer.from(got.body, "base64");
      const ext =
        TYPES[got.type.split(";")[0].trim()] ??
        /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(address)?.[1]?.toLowerCase();
      if (ext && Object.values(TYPES).includes(ext)) {
        name = `assets/${hashOf(bytes)}.${ext}`;
        const file = join(SHARED, name);
        if (!existsSync(file)) {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, bytes);
        }
      }
    }
    assets.set(address, name);
    return name;
  };
  /** Rewrites every url() and src the harness serves to its saved copy, as seen from `from`. */
  const localise = async (text, base, origin, from, pattern) => {
    const found = [...text.matchAll(pattern)];
    let out = text;
    for (const match of found) {
      const raw = match[2];
      if (!raw || raw.startsWith("data:") || raw.startsWith("#")) continue;
      let address;
      try {
        address = new URL(raw, base).href;
      } catch {
        continue;
      }
      if (!address.startsWith(origin)) continue;
      const name = await asset(address);
      if (!name) continue;
      out = out.split(match[0]).join(`${match[1]}${relative(from, join(SHARED, name))}${match[3]}`);
    }
    return out;
  };

  const taken = new Set();
  const written = [];
  const failed = [];
  /** Saves a drawn page as one mockup: its markup, its stylesheets and assets once each. */
  const save = async (shot, { folder, path, title, size, meta }) => {
    const links = [];
    for (const sheet of shot.sheets) {
      if (!sheet.css) continue;
      const css = await localise(
        sheet.css,
        sheet.base,
        shot.origin,
        join(SHARED, "css"),
        /(url\(\s*["']?)([^"')]+)(["']?\s*\))/g,
      );
      const name = `css/${hashOf(css)}.css`;
      const file = join(SHARED, name);
      if (!existsSync(file)) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, css);
      }
      links.push(relative(folder, file));
    }
    let body = await localise(
      shot.body,
      `${shot.origin}/`,
      shot.origin,
      folder,
      /(\ssrc=")([^"]+)(")/g,
    );
    body = await localise(
      body,
      `${shot.origin}/`,
      shot.origin,
      folder,
      /(url\(\s*(?:&quot;|["'])?)([^"')&]+)((?:&quot;|["'])?\s*\))/g,
    );
    const attrs = (list) => list.map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join("");
    const html = `<!doctype html>
<html${attrs(shot.html)}>
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta name="kim-frame" content="${size.width}x${size.height}">
<meta name="screen" content="${escapeHtml(meta)}">
${links.map((href) => `<link rel="stylesheet" href="${href}">`).join("\n")}
<style>html,body{margin:0}</style>
</head>
<body${attrs(shot.bodyAttrs)}>
${body}
</body>
</html>
`;
    mkdirSync(folder, { recursive: true });
    writeFileSync(path, html);
    written.push(relative(ROOT, path));
  };

  try {
    for (const f of frames) {
      // A staff screen is drawn in its shell, at the frame's size; any other at its page's.
      const chrome = chromeOf(f);
      const size = chrome ?? f;
      const spec = {
        view: f.view,
        fixture: f.fixture,
        width: size.width,
        height: size.height,
        page: chrome ? undefined : f.page,
        chrome,
        pageMax: f.pageMax,
        native: f.native,
        theme: f.theme,
        brand: f.brand,
        toast: f.native ? undefined : toastOf(f),
      };
      const draw = () =>
        harness.render(spec).catch((error) => ({ ok: false, error: String(error) }));
      let result = await draw();
      if (!result.ok) {
        await harness.open();
        result = await draw();
      }
      if (!result.ok) {
        failed.push(`${f.screen} ${f.id} (${f.name}): ${String(result.error).split("\n")[0]}`);
        continue;
      }
      await harness.page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        getSelection()?.removeAllRanges();
      });
      const shot = await harness.page.evaluate(snapshot);

      const product = /apps\/([a-z-]+)\.figcraft$/.exec(f.file)?.[1] ?? "screens";
      const place = placeOf(f);
      const folder = join(OUT, product, kebab(place.page));
      const stem = [place.section, f.name].filter(Boolean).map(kebab).join("-");
      let path = join(folder, `${stem}.html`);
      // Two frames of one name (a state drawn twice) keep both, the later with its frame's id.
      if (taken.has(path)) path = join(folder, `${stem}-${f.id}.html`);
      taken.add(path);

      await save(shot, {
        folder,
        path,
        title: [place.section, f.name].filter(Boolean).join(" · "),
        size,
        meta: `${f.view} · ${f.fixture} · ${relative(ROOT, join(ROOT, f.file))} frame ${f.id}`,
      });
    }
    // The screens designed with no frame in a FigCraft file (design/mockups.json): each drawn from
    // its view and a state of its fixture, in a shell the entry gives, saved under its folder.
    for (const m of newMockups(only)) {
      const size = m.chrome ?? m;
      const spec = {
        view: m.view,
        fixture: m.fixture,
        width: size.width,
        height: size.height,
        chrome: m.chrome,
        native: Boolean(m.native),
        theme: m.theme ?? "light",
        brand: m.brand ?? "Composable OS",
      };
      let result = await harness
        .render(spec)
        .catch((error) => ({ ok: false, error: String(error) }));
      if (!result.ok) {
        await harness.open();
        result = await harness.render(spec).catch((error) => ({ ok: false, error: String(error) }));
      }
      if (!result.ok) {
        failed.push(`${m.folder}/${m.name}: ${String(result.error).split("\n")[0]}`);
        continue;
      }
      await harness.page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        getSelection()?.removeAllRanges();
      });
      const shot = await harness.page.evaluate(snapshot);
      const folder = join(OUT, m.folder);
      await save(shot, {
        folder,
        path: join(folder, `${m.name}.html`),
        title: m.title,
        size,
        meta: `${m.view} · ${m.fixture} · design/mockups.json`,
      });
    }
  } finally {
    await harness.close();
  }
  console.log(`${written.length} mockups written under ${relative(ROOT, OUT)}`);
  if (failed.length) {
    console.log(`${failed.length} not drawn:`);
    for (const line of failed) console.log(`  ${line}`);
  }
}

await main();
