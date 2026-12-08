// `cos ext check <dir>`: the check `extension.check` runs in a deployment, run on a directory
// (ADR 0405). Source checks and evaluation are in evaluate.ts; from the manifest on it is the
// host's own `checkEvaluated`, against an empty local database with the core schema applied.
// Other extensions this one builds on (a relation to `deals.deal`, a field added to one of their
// objects) are read from the directories beside it and reconciled into that database first, the
// way they would already be installed in a deployment.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import {
  type CheckIssue,
  type CheckResult,
  checkEvaluated,
  checkManifest,
  type RolePack,
  refreshSchemaRegistry,
} from "@composable-os/core/extension-check";
import { type TieredPack, tierOf } from "@composable-os/sdk";
import { evaluateFiles, readExtensionFiles } from "./evaluate.ts";
import { createLocalDb, createLocalPostgresDb, type LocalDb } from "./local-db.ts";
import { findPlatform, type Platform } from "./platform.ts";
import { portalBlockIssues } from "./portal.ts";

export interface LocatedIssue extends CheckIssue {
  /** The file to open: the issue's own for source issues, else where the path's key is written. */
  file: string;
  line?: number;
}

export interface DirCheckResult extends Omit<CheckResult, "issues"> {
  id: string;
  issues: LocatedIssue[];
  /**
   * Packs beside it that its manifest names but the check left out, and why (one that requires a
   * pack still being installed, as a deployment installs it later): said, never silent.
   */
  leftOut: { id: string; why: string }[];
}

/** What installing the siblings found: those left out, and the objects of those installed. */
interface SiblingRun {
  done: Set<string>;
  deferred: Map<string, string>;
  objects: Map<string, readonly string[]>;
  /** Each sibling evaluated, with its tier and objects, for the tier rule (ADR 0980). */
  tiers: Map<string, TieredPack>;
}

/** The siblings evaluated so far, as the tier rule reads them. */
const beside = (run: SiblingRun): TieredPack[] => [...run.tiers.values()];

export class ExtCheckError extends Error {
  override name = "ExtCheckError";
}

/** An extension's id is its directory's name (as for shipped extensions and the workspace). */
export function extensionIdOf(dir: string): string {
  return basename(resolve(dir));
}

/** Ids of other extensions in directories beside `dir` that `manifest` names (`deals.deal`). */
function siblingsNamed(dir: string, id: string, manifest: unknown): string[] {
  const names = new Set<string>();
  for (const match of JSON.stringify(manifest).matchAll(/"([a-z][a-z0-9]{1,29})\.[A-Za-z]/g)) {
    const name = match[1] as string;
    if (name !== id && existsSync(join(dirname(resolve(dir)), name, "index.ts"))) names.add(name);
  }
  // The extensions it requires (stage 42, ADR 0478), named or not, and those an automation runs
  // only with (ADR 0812): checked against them, as a deployment that has them installed would.
  // And the packs a declared part needs (stage 78 step 5): its contents are checked against them.
  const m = manifest as {
    requires?: unknown;
    automations?: Record<string, unknown>;
    parts?: Record<string, unknown>;
  } | null;
  const listed = (key: "onlyWith" | "needs", within: Record<string, unknown> | undefined) =>
    Object.values(within ?? {}).flatMap((entry) => {
      const ids = (entry as Record<string, unknown> | null)?.[key];
      return Array.isArray(ids) ? ids : [];
    });
  for (const name of [
    ...(Array.isArray(m?.requires) ? m.requires : []),
    ...listed("onlyWith", m?.automations),
    ...listed("needs", m?.parts),
  ]) {
    if (
      typeof name === "string" &&
      name !== id &&
      existsSync(join(dirname(resolve(dir)), name, "index.ts"))
    ) {
      names.add(name);
    }
  }
  return [...names].sort();
}

/**
 * Reconciles the extension in `dir` into `local` (after the ones it names), or says why not. One
 * that requires an extension not yet in place (the one being checked, or one being installed
 * before it, `pending`) is installed after that one in a deployment, never before, so it is not
 * one it builds on: it is left out (stage 49, ADR 0764: Memberships requires Bookings, whose
 * appointments name Memberships' holders as payers; stage 34 step 5: Offers names Bookings' and
 * Memberships' objects as what a discount covers, so Bookings is installed and Memberships left
 * out while it is).
 */
async function installSibling(
  platform: Platform,
  local: LocalDb,
  dir: string,
  now: string,
  run: SiblingRun,
  pending: ReadonlySet<string>,
): Promise<string | null> {
  const { done } = run;
  const id = extensionIdOf(dir);
  if (done.has(id)) return null;
  done.add(id);
  const evaluated = await evaluateFiles(platform, readExtensionFiles(dir));
  if (!evaluated.ok) return evaluated.issues[0]?.message ?? "it does not evaluate";
  run.tiers.set(id, {
    id,
    tier: tierOf(evaluated.manifest),
    objects: Object.keys(
      (evaluated.manifest as { objects?: Record<string, unknown> }).objects ?? {},
    ),
  });
  const requires = (evaluated.manifest as { requires?: unknown } | null)?.requires;
  const waits = Array.isArray(requires)
    ? requires.filter((r): r is string => typeof r === "string" && pending.has(r))
    : [];
  if (waits.length) {
    done.delete(id);
    run.deferred.set(id, `it requires ${waits.join(" and ")}, which is installed before it`);
    return null;
  }
  run.objects.set(
    id,
    Object.keys((evaluated.manifest as { objects?: Record<string, unknown> }).objects ?? {}),
  );
  const inner = new Set([...pending, id]);
  for (const sibling of siblingsNamed(dir, id, evaluated.manifest)) {
    const why = await installSibling(platform, local, join(dirname(dir), sibling), now, run, inner);
    if (why) return `${sibling}: ${why}`;
  }
  await refreshSchemaRegistry(local.db);
  const { issues, plan } = await checkManifest(local.db, id, evaluated.manifest, now, {
    installed: [...done],
    features: "all",
    beside: beside(run),
  });
  if (issues.length || !plan) return issues[0]?.message ?? "it has no reconcile plan";
  try {
    await local.batch(plan.statements);
  } catch (error) {
    return `its install failed: ${(error as Error).message}`;
  }
  return null;
}

type ObjectsOf = Record<
  string,
  { discount?: { objects?: string }; fields?: Record<string, { options?: unknown }> }
>;

/**
 * A discount's `objects` names what it covers by option values (`memberships.passtype`): plain
 * strings the contract cannot check. One naming an object of a pack beside it that was installed
 * for the check, and that pack does not declare, is a typo that would make the discount cover
 * nothing (stage 34 step 5).
 */
export function discountObjectIssues(
  manifest: unknown,
  run: Pick<SiblingRun, "objects">,
): CheckIssue[] {
  const objects = (manifest as { objects?: ObjectsOf }).objects ?? {};
  const issues: CheckIssue[] = [];
  for (const [name, object] of Object.entries(objects)) {
    const field = object.discount?.objects;
    const options = field ? object.fields?.[field]?.options : undefined;
    if (!Array.isArray(options)) continue;
    options.forEach((option: unknown, i: number) => {
      const value = typeof option === "string" ? option : (option as { value?: unknown })?.value;
      if (typeof value !== "string") return;
      const [ext, local] = value.split(".");
      const known = ext ? run.objects.get(ext) : undefined;
      if (!known || !local || known.includes(local)) return;
      issues.push({
        stage: "contract",
        code: "contract",
        path: `objects.${name}.fields.${field}.options.${i}`,
        message: `"${value}" is what this discount covers, but ${ext} declares no object "${local}"`,
        suggestion: `Use one of ${known.map((o) => `${ext}.${o}`).join(", ")}`,
      });
    });
  }
  return issues;
}

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Manifest keys whose children are named by the author (an object, a field, an automation). */
const NAMED_UNDER = new Set([
  "objects",
  "fields",
  "views",
  "recordTabs",
  "recordPanels",
  "settings",
  "dashboards",
  "tools",
  "automations",
  "seed",
  "parts",
]);

/**
 * Where a manifest path is written: the deepest part of the path that the author named (an
 * object, a field, an automation), else its deepest key, found in the source as a key, a
 * constant or a string; index.ts when several files have it. A best guess, right for the common
 * case.
 */
export function locate(
  files: Record<string, string>,
  path: string,
): { file: string; line?: number } {
  const segments = path.split(".").filter((s) => s && !/^\d+$/.test(s));
  const named = segments.filter((_, i) => NAMED_UNDER.has(segments[i - 1] ?? ""));
  for (const segment of [...named.reverse(), ...segments.reverse()]) {
    const name = escapeRe(segment);
    const pattern = new RegExp(
      `(?:\\b${name}\\s*[:(]|["'\`]${name}["'\`]|\\b(?:const|function)\\s+${name}\\b)`,
    );
    const hits = Object.entries(files)
      .map(([file, text]) => ({ file, index: text.search(pattern), text }))
      .filter((hit) => hit.index !== -1)
      .sort((a, b) => Number(b.file === "index.ts") - Number(a.file === "index.ts"));
    const hit = hits[0];
    if (hit) return { file: hit.file, line: hit.text.slice(0, hit.index).split("\n").length };
  }
  return { file: "index.ts" };
}

function located(files: Record<string, string>, issue: CheckIssue): LocatedIssue {
  if (issue.stage === "typecheck") {
    const line = /^(\d+):\d+ /.exec(issue.message)?.[1];
    return { ...issue, file: issue.path, ...(line ? { line: Number(line) } : {}) };
  }
  return { ...issue, ...locate(files, issue.path) };
}

/**
 * The packs beside the one checked that declare roles (ADR 0990), for its roles to be checked
 * with: in this repository every pack the release carries, in a client repository its own. Only
 * when it declares roles itself; a sibling whose source does not mention `roles` is not
 * evaluated.
 */
async function rolePeers(
  platform: Platform,
  root: string,
  id: string,
  manifest: unknown,
): Promise<RolePack[]> {
  const roles = (manifest as { roles?: Record<string, unknown> } | null)?.roles;
  if (!roles || !Object.keys(roles).length) return [];
  const parent = dirname(root);
  const peers: RolePack[] = [];
  for (const name of readdirSync(parent)) {
    const entry = join(parent, name, "index.ts");
    if (name === id || !existsSync(entry) || !/\broles\s*:/.test(readFileSync(entry, "utf8"))) {
      continue;
    }
    const evaluated = await evaluateFiles(platform, readExtensionFiles(join(parent, name)));
    if (evaluated.ok)
      peers.push({ ...(evaluated.manifest as RolePack), id: extensionIdOf(join(parent, name)) });
  }
  return peers;
}

/**
 * Checks the extension in `dir`. Throws ExtCheckError when there is nothing to check. With
 * `postgres` (stage 67 step 7), the local database is Postgres in PGlite, and the extension is
 * installed in it once it passes: a statement Postgres refuses is an issue.
 */
export async function checkExtensionDir(
  dir: string,
  options: { now?: string; postgres?: boolean } = {},
): Promise<DirCheckResult> {
  const root = resolve(dir);
  if (!existsSync(root)) throw new ExtCheckError(`No such directory: ${dir}`);
  const platform = findPlatform(root);
  if (!platform) {
    throw new ExtCheckError(
      `${dir} is not inside a Composable OS checkout (no packages/sdk and packages/db above it)`,
    );
  }
  const id = extensionIdOf(root);
  const now = options.now ?? new Date().toISOString();
  const files = readExtensionFiles(root);
  const evaluated = await evaluateFiles(platform, files);
  if (options.postgres && !platform.postgres) {
    throw new ExtCheckError(
      "This cos carries no Postgres baseline: update it to check on Postgres",
    );
  }
  const local =
    options.postgres && platform.postgres
      ? await createLocalPostgresDb(platform.postgres)
      : await createLocalDb(platform.migrations);
  try {
    const before: CheckIssue[] = [];
    const done = new Set([id]);
    const run: SiblingRun = {
      done,
      deferred: new Map(),
      objects: new Map(),
      tiers: new Map(),
    };
    if (evaluated.ok) {
      for (const sibling of siblingsNamed(root, id, evaluated.manifest)) {
        const why = await installSibling(
          platform,
          local,
          join(dirname(root), sibling),
          now,
          run,
          new Set([id]),
        );
        if (why) {
          before.push({
            stage: "reconcile",
            code: "dependency",
            path: "(root)",
            message: `This extension builds on "${sibling}" (../${sibling}), which does not pass its own check: ${why}`,
            suggestion: `Run cos ext check on ../${sibling} and fix it first`,
          });
        }
      }
    }
    await refreshSchemaRegistry(local.db);
    const peers = evaluated.ok ? await rolePeers(platform, root, id, evaluated.manifest) : [];
    // Every declared part whose packs are beside it is checked: the switchable ones too.
    const result = await checkEvaluated(local.db, id, evaluated, now, {
      installed: [...done],
      peers,
      features: "all",
      beside: beside(run),
    });
    // A pack's sections of My account name blocks in its folder (stage 48, ADR 0710): read here,
    // where the files are; the host has only the manifest.
    const portal = result.manifest ? portalBlockIssues(root, result.manifest, platform.root) : [];
    const covers = evaluated.ok ? discountObjectIssues(evaluated.manifest, run) : [];
    const installed =
      options.postgres && evaluated.ok && !before.length && !result.issues.length
        ? await installOnPostgres(local, id, evaluated.manifest, now, [...done], run)
        : [];
    const issues = [...before, ...result.issues, ...portal, ...covers, ...installed];
    return {
      ...result,
      id,
      leftOut: [...run.deferred]
        .filter(([sibling]) => !done.has(sibling))
        .map(([sibling, why]) => ({ id: sibling, why })),
      ok: issues.length === 0,
      issues: issues.map((issue) => located(files, issue)),
    };
  } finally {
    await local.close();
  }
}

/**
 * The extension installed in the local Postgres (`--postgres`): its plan as the host makes it,
 * applied as one batch. Postgres refusing a statement (a type, a name, a trigger) is an issue.
 */
async function installOnPostgres(
  local: LocalDb,
  id: string,
  manifest: unknown,
  now: string,
  installed: string[],
  run: SiblingRun,
): Promise<CheckIssue[]> {
  const { issues, plan } = await checkManifest(local.db, id, manifest, now, {
    installed,
    features: "all",
    beside: beside(run),
  });
  if (issues.length || !plan) return [];
  try {
    await local.batch(plan.statements);
    return [];
  } catch (error) {
    return [
      {
        stage: "reconcile",
        code: "postgres",
        path: "(root)",
        message: `Installing it on Postgres failed: ${(error as Error).message}`,
        suggestion:
          "A field, an index or a formula the reconciler writes no Postgres for: report it on the platform",
      },
    ];
  }
}
