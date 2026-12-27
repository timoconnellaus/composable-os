// The shipped packs' staff screens, built into the admin (stage 47, ADR 0660). Used by
// vite.config.ts in development and in the production build; never imported by app code.
//
// A shipped pack declares its screens in its manifest (`screens`: a label, the web block and the
// component it exports, where it sits, and the tools that gate it). At build time this plugin
// reads every pack's declaration (packs/<id>/index.ts, bundled with esbuild and imported, as
// `cos client generate` reads one), finds each screen's block where it sits
// (packs/<id>/blocks/<block>/) and the export in one of its files, and the pack's hooks factory in
// its headless entry (packs/<id>/client/index.ts), and emits `virtual:cos-screens`: a registry
// keyed `<pack>/<screen>` whose every entry is a lazy `import()`, so each screen is its own chunk
// and the admin's first load downloads none of them. The admin's source names no pack.
//
// A declared screen whose block, export or pack hooks are missing fails the build (and the dev
// server), naming it. Nothing is loaded at run time from an extension's files: the blocks are code
// in this repository, reviewed like the rest of it. The server's build gets an empty registry: no
// screen is rendered on the server, so no screen's code or data is in server-rendered HTML.
//
// The blocks' base-layer sibling imports (`../ui-button/button.tsx`) are joined to `blocks/` by
// pack-blocks-plugin.ts, which runs in the build as well as in development.
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Plugin } from "vite";

export const SCREENS_MODULE = "virtual:cos-screens";
const RESOLVED = `\0${SCREENS_MODULE}`;
/**
 * The screen's page and the views it draws (stage 83 step 5): the block a pack declares as
 * `screenPage`, and each `screenViews` entry's block, keyed `<pack>.<view>`, every one a lazy
 * import. The desk origin's /screen mounts the page with them; the admin names no pack.
 */
export const VIEWS_MODULE = "virtual:cos-screen-views";
const RESOLVED_VIEWS = `\0${VIEWS_MODULE}`;
/** The host's view: each pack's gate fingerprint (screens.mine lists only what the build holds). */
export const BUILT_MODULE = "virtual:cos-screens-built";
const RESOLVED_BUILT = `\0${BUILT_MODULE}`;

/** One screen as a pack's manifest declares it (the parts the build needs). */
export interface DeclaredScreen {
  pack: string;
  key: string;
  block: string;
  export: string;
  /** The screen's page width as its manifest gives it ("" when it gives none: the build fails). */
  width: string;
  /** The shape it loads as (`skeleton`, ADR 2900; "" when it gives none: the build fails). */
  skeleton: string;
  /** The other packs whose hooks it is given (`uses`, ADR 1385). */
  uses?: readonly string[];
  /** Those it is given only where they are installed (`usesIfInstalled`). */
  usesIfInstalled?: readonly string[];
}

/** The three page widths a screen may declare (the SDK's `PAGE_WIDTHS`, ADR 1316). */
const SCREEN_WIDTHS = ["wide", "standard", "narrow"];
/** The shapes a screen may load as (the SDK's `SKELETON_SHAPES`, ADR 2900). */
const SKELETONS = ["board", "table", "calendar", "form", "record", "cards", "stack", "list"];

/** A declared screen, found: the block's file with the export, and the pack's hooks. */
export interface ResolvedScreen extends DeclaredScreen {
  /** The block file exporting the component. */
  file: string;
  /**
   * The screen draws its own page header (a view generated from its design with `--page`, whose
   * PageHeader carries the screen's title and actions): the admin's page then draws none.
   */
  ownHeader: boolean;
  /** The pack's headless entry (packs/<id>/client/index.ts). */
  client: string;
  /** Its hooks factory (`createBookingsHooks`) and the operations each hook calls. */
  createHooks: string;
  calls: string;
  /** The hooks of each other pack it reads (`uses`), in the order named. */
  used: ({ pack: string; ifInstalled?: boolean } & PackHooks)[];
}

/** The packs in the repository: each folder of `packs/` with a package.json and index.ts. */
function packIds(root: string): string[] {
  const dir = join(root, "packs");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((id) => {
      try {
        return (
          statSync(join(dir, id, "package.json")).isFile() &&
          statSync(join(dir, id, "index.ts")).isFile()
        );
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.localeCompare(b));
}

type ScreensOf = Record<
  string,
  {
    block?: unknown;
    export?: unknown;
    width?: unknown;
    skeleton?: unknown;
    uses?: unknown;
    usesIfInstalled?: unknown;
  }
>;

/** The SDK the build reads manifests with: this repository's, wherever the packs are. */
const SDK_ENTRY = fileURLToPath(new URL("../../packages/sdk/src/index.ts", import.meta.url));

/** A view a pack declares for a screen, or its screen page (`key` is `<pack>.<view>`). */
export interface DeclaredView {
  pack: string;
  key: string;
  block: string;
  export: string;
}

/** What the build reads of the packs: their declared screens and each one's gate fingerprint. */
export interface PackScreens {
  screens: DeclaredScreen[];
  /** Every view a screen can show, sorted by key. */
  views: DeclaredView[];
  /** The page a paired screen draws, or null when no pack declares one. */
  page: DeclaredView | null;
  /** `screenGateFingerprint` of each pack that declares screens, by pack id. */
  fingerprints: Record<string, string>;
}

/**
 * Every screen the repository's packs declare, and each pack's gate fingerprint, read from each
 * pack's extension (bundled with esbuild in one build, with the SDK, and imported). Sorted by
 * pack, then key.
 */
export async function readPackScreens(root: string): Promise<PackScreens> {
  const ids = packIds(root);
  if (!ids.length) return { screens: [], views: [], page: null, fingerprints: {} };
  const { build } = await import("esbuild");
  const out = mkdtempSync(join(tmpdir(), "cos-screens-"));
  try {
    const sdkEntry = join(out, "sdk-entry.ts");
    writeFileSync(
      sdkEntry,
      `export { screenGateFingerprint, toManifest, withAllParts } from ${JSON.stringify(SDK_ENTRY)};\n`,
    );
    await build({
      entryPoints: [
        ...ids.map((id) => ({ in: join(root, "packs", id, "index.ts"), out: id })),
        { in: sdkEntry, out: "cos-sdk" },
      ],
      outdir: out,
      bundle: true,
      splitting: true,
      platform: "node",
      format: "esm",
      outExtension: { ".js": ".mjs" },
      logLevel: "error",
    });
    const sdk = (await import(pathToFileURL(join(out, "cos-sdk.mjs")).href)) as {
      toManifest: (extension: unknown) => unknown;
      withAllParts: (manifest: unknown) => unknown;
      screenGateFingerprint: (manifest: unknown) => string | null;
    };
    const screens: DeclaredScreen[] = [];
    const views: DeclaredView[] = [];
    const pages: DeclaredView[] = [];
    const fingerprints: Record<string, string> = {};
    for (const id of ids) {
      const module = (await import(pathToFileURL(join(out, `${id}.mjs`)).href)) as {
        default?: {
          id?: string;
          screens?: ScreensOf;
          parts?: Record<string, { screens?: ScreensOf }>;
          screenViews?: ScreensOf;
          screenPage?: { block?: unknown; export?: unknown };
        };
      };
      const extension = module.default;
      if (!extension) throw new Error(`packs/${id}/index.ts has no default export`);
      // A declared part's screens are built in too (stage 78 step 5): `screens.mine` lists one
      // only while its part is on.
      const declared = [
        ...Object.entries(extension.screens ?? {}),
        ...Object.values(extension.parts ?? {}).flatMap((part) =>
          Object.entries(part.screens ?? {}),
        ),
      ];
      for (const [key, screen] of declared) {
        screens.push({
          pack: id,
          key,
          block: String(screen.block ?? ""),
          export: String(screen.export ?? ""),
          width: String(screen.width ?? ""),
          skeleton: String(screen.skeleton ?? ""),
          ...(Array.isArray(screen.uses) && screen.uses.length
            ? { uses: screen.uses.map(String) }
            : {}),
          ...(Array.isArray(screen.usesIfInstalled) && screen.usesIfInstalled.length
            ? { usesIfInstalled: screen.usesIfInstalled.map(String) }
            : {}),
        });
      }
      for (const [key, view] of Object.entries(extension.screenViews ?? {})) {
        views.push({
          pack: id,
          key: `${id}.${key}`,
          block: String(view.block ?? ""),
          export: String(view.export ?? ""),
        });
      }
      if (extension.screenPage) {
        pages.push({
          pack: id,
          key: `${id}.screenPage`,
          block: String(extension.screenPage.block ?? ""),
          export: String(extension.screenPage.export ?? ""),
        });
      }
      const fingerprint = sdk.screenGateFingerprint(sdk.withAllParts(sdk.toManifest(extension)));
      if (fingerprint) fingerprints[id] = fingerprint;
    }
    screens.sort((a, b) => `${a.pack}/${a.key}`.localeCompare(`${b.pack}/${b.key}`));
    views.sort((a, b) => a.key.localeCompare(b.key));
    if (pages.length > 1) {
      throw new Error(
        `More than one pack declares a screen page: ${pages.map((p) => p.pack).join(", ")}`,
      );
    }
    return { screens, views, page: pages[0] ?? null, fingerprints };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** Every screen the repository's packs declare. */
export async function declaredScreens(root: string): Promise<DeclaredScreen[]> {
  return (await readPackScreens(root)).screens;
}

/** Whether `source` exports a binding named `name` (a function, const or class, or a list). */
export function exportsName(source: string, name: string): boolean {
  const escaped = name.replace(/[$]/g, "\\$");
  const direct = new RegExp(
    `^export\\s+(?:async\\s+)?(?:function\\*?|const|let|class)\\s+${escaped}\\b`,
    "m",
  );
  if (direct.test(source)) return true;
  const lists = source.matchAll(/^export\s*\{([^}]*)\}/gm);
  for (const list of lists) {
    const names = (list[1] ?? "").split(",").map((part) =>
      part
        .trim()
        .split(/\s+as\s+/)
        .at(-1),
    );
    if (names.includes(name)) return true;
  }
  return false;
}

/**
 * The file of a pack's web block that exports `name`, or an error naming what is missing (the
 * block's folder, a web block of this pack, the export in one of its files).
 */
export function blockExportFile(
  root: string,
  what: string,
  pack: string,
  blockName: string,
  name: string,
): string {
  const dir = join(root, "packs", pack, "blocks", blockName);
  const meta = join(dir, "block.json");
  if (!existsSync(meta)) {
    throw new Error(
      `${what}: no block ${blockName} (packs/${pack}/blocks/${blockName}/block.json)`,
    );
  }
  const block = JSON.parse(readFileSync(meta, "utf8")) as {
    pack?: string;
    skin?: string;
    files?: string[];
  };
  if (block.skin !== "web" || block.pack !== pack) {
    throw new Error(`${what}: ${blockName} is not a web block of ${pack}`);
  }
  const files = (block.files ?? []).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f));
  const file = files.find(
    (path) => existsSync(path) && exportsName(readFileSync(path, "utf8"), name),
  );
  if (!file) throw new Error(`${what}: ${blockName} has no export ${name}`);
  return file;
}

/** A view, or the screen page, found: its block's file. */
export interface ResolvedView extends DeclaredView {
  file: string;
}

export function resolveView(root: string, view: DeclaredView): ResolvedView {
  const what = view.key.endsWith(".screenPage")
    ? `Screen page of ${view.pack}`
    : `Screen view ${view.key}`;
  return { ...view, file: blockExportFile(root, what, view.pack, view.block, view.export) };
}

/** The views module for the browser: the page and each view, every one a lazy import. */
export function viewsSource(views: readonly ResolvedView[], page: ResolvedView | null): string {
  const load = (v: ResolvedView) =>
    `() => import(${JSON.stringify(v.file)}).then((block) => block[${JSON.stringify(v.export)}])`;
  const entries = views.map((v) => `  ${JSON.stringify(v.key)}: ${load(v)},`);
  return (
    "// Generated by screens-plugin.ts.\n" +
    `export const SCREEN_VIEWS = {\n${entries.join("\n")}\n};\n` +
    `export const SCREEN_PAGE = ${page ? load(page) : "null"};\n`
  );
}

/**
 * The screen, found where it sits, or an error naming what is missing: the block's folder, a web
 * block of this pack, the export in one of its files, the pack's hooks factory.
 */
export function resolveScreen(root: string, screen: DeclaredScreen): ResolvedScreen {
  const name = `Screen ${screen.pack}/${screen.key}`;
  const dir = join(root, "packs", screen.pack, "blocks", screen.block);
  const meta = join(dir, "block.json");
  if (!existsSync(meta)) {
    throw new Error(
      `${name}: no block ${screen.block} (packs/${screen.pack}/blocks/${screen.block}/block.json)`,
    );
  }
  const block = JSON.parse(readFileSync(meta, "utf8")) as {
    pack?: string;
    skin?: string;
    files?: string[];
  };
  if (block.skin !== "web" || block.pack !== screen.pack) {
    throw new Error(`${name}: ${screen.block} is not a web block of ${screen.pack}`);
  }
  const files = (block.files ?? []).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f));
  const file = files.find(
    (path) => existsSync(path) && exportsName(readFileSync(path, "utf8"), screen.export),
  );
  if (!file) throw new Error(`${name}: ${screen.block} has no export ${screen.export}`);
  if (!SCREEN_WIDTHS.includes(screen.width)) {
    throw new Error(
      `${name}: its manifest names no page width (width: ${SCREEN_WIDTHS.map((w) => `"${w}"`).join(", ")}; docs/screen-standards.md, Page widths)`,
    );
  }
  if (!SKELETONS.includes(screen.skeleton)) {
    throw new Error(
      `${name}: its manifest names no shape to load as (skeleton: ${SKELETONS.map((s) => `"${s}"`).join(", ")}; the nearest to what it draws, docs/ui-rules.md, U54)`,
    );
  }
  const hooks = packHooksOf(root, screen.pack);
  if (!hooks) {
    throw new Error(
      `${name}: packs/${screen.pack}/client/index.ts exports no create…Hooks and …_HOOKS_CALL`,
    );
  }
  // The code of a pack that may not be installed is built in too; the host says whether it is.
  const used = [...(screen.uses ?? []), ...(screen.usesIfInstalled ?? [])].map((pack) => {
    const theirs = packHooksOf(root, pack);
    if (!theirs) {
      throw new Error(
        `${name}: it uses ${pack}, and packs/${pack}/client/index.ts exports no create…Hooks and …_HOOKS_CALL`,
      );
    }
    return {
      pack,
      ...theirs,
      ...(screen.usesIfInstalled?.includes(pack) ? { ifInstalled: true } : {}),
    };
  });
  return { ...screen, file, ownHeader: drawsPageHeader(file), ...hooks, used };
}

/**
 * Whether a block's file, or a file of the same block it imports (its view), draws a `PageHeader`:
 * one title per page, so the admin's page draws none around it.
 */
export function drawsPageHeader(file: string): boolean {
  const dir = dirname(file);
  const seen = new Set<string>();
  const visit = (path: string): boolean => {
    if (seen.has(path) || !existsSync(path)) return false;
    seen.add(path);
    const source = readFileSync(path, "utf8");
    if (/<PageHeader\b/.test(source)) return true;
    for (const [, spec] of source.matchAll(/^import[^;]*?from\s+"(\.\/[^"]+)"/gm)) {
      if (spec && visit(join(dir, spec))) return true;
    }
    return false;
  };
  return visit(file);
}

type PackHooks = { client: string; createHooks: string; calls: string };

/** A pack's headless entry and its hooks factory, or null when it has none. */
export function packHooksOf(root: string, pack: string): PackHooks | null {
  const client = join(root, "packs", pack, "client", "index.ts");
  const entry = existsSync(client) ? readFileSync(client, "utf8") : "";
  const createHooks = /^export function (create[A-Z]\w*Hooks)\b/m.exec(entry)?.[1];
  const calls = /^export const ([A-Z][A-Z0-9_]*_HOOKS_CALL)\b/m.exec(entry)?.[1];
  return createHooks && calls ? { client, createHooks, calls } : null;
}

/** Every pack's hooks, for the development page (`/blocks`), which mounts any pack's block. */
export function allPackHooks(root: string): ({ pack: string } & PackHooks)[] {
  return packIds(root).flatMap((pack) => {
    const hooks = packHooksOf(root, pack);
    return hooks ? [{ pack, ...hooks }] : [];
  });
}

/** The development page's map of every pack's hooks, each a lazy import of its headless entry. */
export function packHooksSource(packs: readonly ({ pack: string } & PackHooks)[]): string {
  const entries = packs.map(
    (p) =>
      `  ${JSON.stringify(p.pack)}: () => import(${JSON.stringify(p.client)}).then((client) => ({ ` +
      `createHooks: client[${JSON.stringify(p.createHooks)}], calls: client[${JSON.stringify(p.calls)}] })),`,
  );
  return `export const PACK_HOOKS = {\n${entries.join("\n")}\n};\n`;
}

/** The registry module for the browser: one lazy import per screen, keyed `<pack>/<screen>`. */
export function registrySource(screens: readonly ResolvedScreen[]): string {
  const entries = screens.map((s) => {
    const used = s.used ?? [];
    const imports = [s.file, s.client, ...used.map((u) => u.client)]
      .map((path) => `import(${JSON.stringify(path)})`)
      .join(", ");
    // Each other pack the screen reads (`uses`): its hooks factory and calls, by pack id.
    const uses = used.length
      ? `, uses: { ${used
          .map(
            (u, i) =>
              `${JSON.stringify(u.pack)}: { createHooks: used[${i}][${JSON.stringify(u.createHooks)}], ` +
              `calls: used[${i}][${JSON.stringify(u.calls)}]${u.ifInstalled ? ", ifInstalled: true" : ""} }`,
          )
          .join(", ")} }`
      : "";
    const load =
      `() => Promise.all([${imports}])` +
      `.then(([block, client, ...used]) => ({ Component: block[${JSON.stringify(s.export)}], ` +
      `createHooks: client[${JSON.stringify(s.createHooks)}], calls: client[${JSON.stringify(s.calls)}]${uses} }))`;
    return `  ${JSON.stringify(`${s.pack}/${s.key}`)}: ${load},`;
  });
  return (
    `// Generated by screens-plugin.ts.\nexport const SCREENS = {\n${entries.join("\n")}\n};\n` +
    drawnAs(screens)
  );
}

/** What each screen's page looks like before its code is here: data only, no pack's code. */
function drawnAs(screens: readonly ResolvedScreen[]): string {
  const each = (of: (s: ResolvedScreen) => string) =>
    JSON.stringify(Object.fromEntries(screens.map((s) => [`${s.pack}/${s.key}`, of(s)])));
  const own = screens.filter((s) => s.ownHeader).map((s) => `${s.pack}/${s.key}`);
  return (
    `export const OWN_HEADER = ${JSON.stringify(own)};\n` +
    // Each screen's block folder, which names its root (`block:<block>`, ADR 1331).
    `export const SCREEN_BLOCKS = ${each((s) => s.block)};\n` +
    `export const SCREEN_WIDTHS = ${each((s) => s.width)};\n` +
    `export const SCREEN_SKELETONS = ${each((s) => s.skeleton)};\n`
  );
}

/**
 * The same module for the server's build. No screen renders there, so it holds none of their code;
 * it says how each one's page waits, since the server draws that page's skeleton (ADR 2900), and
 * the browser must draw the same.
 */
export function serverRegistrySource(screens: ResolvedScreen[]): string {
  return `// Generated by screens-plugin.ts.\nexport const SCREENS = {};\nexport const PACK_HOOKS = {};\n${drawnAs(screens)}`;
}

/** Every declared screen, resolved; throws on the first one that cannot be (failing the build). */
export async function resolveScreens(root: string): Promise<ResolvedScreen[]> {
  return (await declaredScreens(root)).map((screen) => resolveScreen(root, screen));
}

/** The host's module: each pack's gate fingerprint, for `setBuiltScreens` (no screen's code). */
export function builtSource(fingerprints: Record<string, string>): string {
  return `export const BUILT_SCREENS = ${JSON.stringify(fingerprints)};\n`;
}

/** A chunk of a build, as far as the bundle check reads one (Rollup's and Rolldown's shape). */
export interface BuiltChunk {
  type: "chunk" | "asset";
  fileName: string;
  isEntry?: boolean;
  imports?: readonly string[];
  dynamicImports?: readonly string[];
  moduleIds?: readonly string[];
  modules?: Record<string, unknown>;
}

const isBlockModule = (id: string) => /[\\/]packs[\\/][^\\/]+[\\/]blocks[\\/]/.test(id);

/**
 * What is wrong with a build's output, or nothing: the browser's build holds each screen's block
 * in a chunk of its own that no entry imports statically (so the first load downloads none), and
 * the server's holds no block code at all. Checked on every real build of the admin.
 */
export function bundleProblems(
  consumer: "client" | "server",
  chunks: readonly BuiltChunk[],
  screens: readonly ResolvedScreen[],
): string[] {
  const list = chunks.filter((c) => c.type === "chunk");
  const ids = (c: BuiltChunk) => [...(c.moduleIds ?? []), ...Object.keys(c.modules ?? {})];
  if (consumer === "server") {
    return list.flatMap((c) =>
      ids(c).some(isBlockModule) ? [`the server's ${c.fileName} holds a block's code`] : [],
    );
  }
  const byName = new Map(list.map((c) => [c.fileName, c]));
  // Everything an entry loads before the page can run: the entries and what they import statically.
  const eager = new Set<string>();
  const visit = (name: string) => {
    if (eager.has(name)) return;
    eager.add(name);
    for (const next of byName.get(name)?.imports ?? []) visit(next);
  };
  for (const c of list) if (c.isEntry) visit(c.fileName);
  const problems: string[] = [];
  for (const s of screens) {
    const home = list.find((c) => ids(c).includes(s.file));
    if (!home) problems.push(`screen ${s.pack}/${s.key}: its block is in no chunk`);
    else if (eager.has(home.fileName)) {
      problems.push(
        `screen ${s.pack}/${s.key}: its block loads with the first page (${home.fileName})`,
      );
    }
  }
  for (const name of eager) {
    const c = byName.get(name);
    if (c && ids(c).some(isBlockModule))
      problems.push(`${name}, loaded first, holds a block's code`);
  }
  return problems;
}

/** The Vite plugin. `root` is the repository's root. */
export function packScreens(root: string): Plugin {
  let read: Promise<{
    screens: ResolvedScreen[];
    views: ResolvedView[];
    page: ResolvedView | null;
    fingerprints: Record<string, string>;
  }> | null = null;
  const resolved = () =>
    (read ??= readPackScreens(root).then(({ screens, views, page, fingerprints }) => ({
      screens: screens.map((screen) => resolveScreen(root, screen)),
      views: views.map((view) => resolveView(root, view)),
      page: page ? resolveView(root, page) : null,
      fingerprints,
    })));
  return {
    name: "cos-pack-screens",
    resolveId(id) {
      if (id === SCREENS_MODULE) return RESOLVED;
      if (id === BUILT_MODULE) return RESOLVED_BUILT;
      if (id === VIEWS_MODULE) return RESOLVED_VIEWS;
      return null;
    },
    async load(id) {
      if (id === RESOLVED_BUILT) return builtSource((await resolved()).fingerprints);
      if (id === RESOLVED_VIEWS) {
        // The screen's page is drawn in the browser only.
        if (this.environment?.config.consumer === "server") {
          return "export const SCREEN_VIEWS = {};\nexport const SCREEN_PAGE = null;\n";
        }
        const { views, page } = await resolved();
        return viewsSource(views, page);
      }
      if (id !== RESOLVED) return null;
      if (this.environment?.config.consumer === "server") {
        return serverRegistrySource((await resolved()).screens);
      }
      return registrySource((await resolved()).screens) + packHooksSource(allPackHooks(root));
    },
    async generateBundle(_options, bundle) {
      const consumer = this.environment?.config.consumer === "server" ? "server" : "client";
      const problems = bundleProblems(
        consumer,
        Object.values(bundle) as unknown as BuiltChunk[],
        (await resolved()).screens,
      );
      if (problems.length) this.error(`The admin's screens: ${problems.join("; ")}`);
    },
  };
}
