#!/usr/bin/env node
// The screens the code draws, as HTML mock-ups in .kim/mockups (the plan:
// .kim/plans/2026-12-14-shared-components-in-kim-designs.md). Every entry in design/mockups.json
// names the view that draws a screen and the state of its fixture it is drawn in; this draws each
// on apps/screens/frames.html and saves the page it drew: its markup as one .html file, and its
// stylesheets, fonts and pictures once each under .kim/mockups/shared/, by what they hold, so a
// thousand screens share one copy. `kim library` then shows them all on one canvas.
//
//   node design/tools/mockups.mjs                    every entry
//   node design/tools/mockups.mjs bookings-class-list …   these screens', folders' or entries'
//
// A screen's code draws its page alone; a staff screen's shell (the top bar, slices, sidebar and
// tabs are the app's) is drawn around it from the shell's own parts, as the entry says.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { openScreens, ROOT } from "./harness.mjs";

const OUT = join(ROOT, ".kim/mockups");
const SHARED = join(OUT, "shared");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));

const hashOf = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);
const escapeHtml = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** What the page holds once a screen is drawn: run in the browser. */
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

/** The entries drawn: all of them, or those whose name, folder or screen (its fixture's file) is asked for. */
function wanted({ mockups }, filter) {
  const names = (m) => [
    m.name,
    m.folder,
    `${m.folder}/${m.name}`,
    basename(m.fixture.split("#")[0]).replace(/(\.fixture)?\.\w+$/, ""),
  ];
  return mockups.filter((m) => !filter.length || names(m).some((name) => filter.includes(name)));
}

/**
 * The staff shell an entry is drawn in: one written out (`chrome`), or one of the list's `shells`
 * by name, at the entry's size, with what is open in it (`at`: the slice, the menu row, the tabs
 * and the tab).
 */
function shellOf(m, shells) {
  if (m.chrome || !m.shell) return m.chrome;
  const shell = shells[m.shell];
  if (!shell)
    throw new Error(`design/mockups.json has no shell "${m.shell}" (${m.folder}/${m.name})`);
  const at = m.at ?? {};
  const mark = (rows, label) => rows.map((row) => ({ ...row, current: row.label === label }));
  return {
    ...shell,
    width: m.width,
    height: m.height,
    slices: mark(shell.slices, at.slice),
    sidebar: shell.sidebar && {
      ...shell.sidebar,
      menu: mark(shell.sidebar.menu, at.menu),
      across: mark(shell.sidebar.across, at.menu),
    },
    tabs: at.tabs?.map((label) => ({ label, current: label === at.tab })),
  };
}

async function main() {
  const list = JSON.parse(readFileSync(join(ROOT, "design/mockups.json"), "utf8"));
  const mockups = wanted(list, only);
  if (!mockups.length) {
    console.error(`design/mockups.json has nothing called ${only.join(", ")}`);
    process.exit(1);
  }
  const harness = await openScreens();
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
    for (const m of mockups) {
      const chrome = shellOf(m, list.shells);
      // A staff screen is drawn in its shell, at the shell's size; any other at its page's.
      const size = chrome ?? m;
      const spec = {
        view: m.view,
        fixture: m.fixture,
        width: size.width,
        height: size.height,
        page: m.page,
        chrome,
        pageMax: m.pageMax,
        native: Boolean(m.native),
        theme: m.theme ?? "light",
        brand: m.brand ?? "Composable OS",
        toast: m.toast,
      };
      const draw = () =>
        harness.render(spec).catch((error) => ({ ok: false, error: String(error) }));
      let result = await draw();
      if (!result.ok) {
        await harness.open();
        result = await draw();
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
    process.exitCode = 1;
  }
}

await main();
