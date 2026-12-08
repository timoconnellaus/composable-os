// The builder's draft (stage 87, ADR 1090, Part A): a list of changes, kept in order in the
// client's own database. This module reads and shapes the draft, works out what a change depends
// on, carries ids from one run of a change to the next, and dry-runs the whole list (Part C:
// before the preview copy exists, a change is checked by a simulation of its operation and applied
// only at Publish).
import {
  type BuildChangeKind,
  type BuildChangeState,
  type CoreDatabase,
  jsonColumn,
} from "@composable-os/db";
import type { Kysely } from "kysely";
import { createTestSimulation, type TestSimulation } from "../automations/simulate.ts";
import { toOperationError } from "../errors.ts";
import type { AnyOperation, BuildTool, HandlerContext } from "../operation.ts";
import { type BuildSandbox, SANDBOX_NOT_RUN, sandboxIssueLine } from "./sandbox.ts";

/** One change as the Build page, the publish dialog and the builder see it. */
export interface BuildChangeView {
  id: string;
  seq: number;
  kind: string;
  operation: string | null;
  words: string;
  label: string;
  askedBy: string;
  askedByName: string | null;
  madeAt: string;
  dependsOn: string[];
  state: string;
  error: string | null;
  /** What the dry run said it would touch: records made, changed or removed. */
  touches: number;
  /**
   * What publishing it does to live data's shape, in plain words (an `extension` change: "Project:
   * a new kind of record, empty", "Budget on Project: hidden, its data kept").
   */
  live: string[];
}

/** What the checks said for the list as it stood at `seq` (Part H). */
export interface BuildChecks {
  state: "passed" | "failed";
  /** The last change the checks ran over: Publish needs them to cover the whole list. */
  seq: number;
  issues: { change: string | null; words: string | null; message: string }[];
  at: string;
  /**
   * The checks sandbox (stage 87 step 4, ADR 1092): `cos ext test` and the screen lint on the
   * draft's extensions. Its issues are in `issues` too.
   */
  sandbox: BuildSandbox;
}

/** What a change's dry run (or, once live, its replay) answered, kept as its `result`. */
export interface ChangeResult {
  output: unknown;
  /** The ids it made, which later changes may name. */
  made: string[];
  /** The records it would touch. */
  writes: { object: string; id: string; action: string; title: string | null }[];
  /** It changes a record an earlier change makes, so it is checked when it is published. */
  atPublish?: true;
  /**
   * Names it made that a later change may mention (an `extension` change: its id and its objects'
   * registry names, `projects`, `projects.project`). A later change naming one depends on it.
   */
  names?: string[];
  /** What publishing it does to live data's shape, in plain words (an `extension` change). */
  live?: string[];
}

/** A change row as the draft code reads it. */
export interface BuildChangeRow {
  id: string;
  seq: number;
  kind: BuildChangeKind;
  operation: string | null;
  input: string;
  result: string | null;
  words: string;
  label: string;
  asked_by: string;
  made_at: string;
  depends_on: string;
  state: BuildChangeState;
  error: string | null;
  version_id: number | null;
  reverse: string | null;
}

/**
 * A JSON column's value, or `fallback` when it is null or not JSON: SQLite's text parsed, or
 * Postgres's `jsonb` as the driver already parsed it (`jsonColumn`).
 */
export function parseJson<T>(text: unknown, fallback: T): T {
  if (text === null || text === undefined) return fallback;
  try {
    return jsonColumn<T>(text);
  } catch {
    return fallback;
  }
}

/** The one draft, when there is one. */
export async function loadDraft(db: Kysely<CoreDatabase>) {
  return (await db.selectFrom("core_build_draft").selectAll().executeTakeFirst()) ?? null;
}

/** The draft's changes still in it (not undone), in order. */
export async function loadDraftChanges(
  db: Kysely<CoreDatabase>,
  draftId: string,
): Promise<BuildChangeRow[]> {
  return (await db
    .selectFrom("core_build_change")
    .selectAll()
    .where("draft_id", "=", draftId)
    .where("state", "in", ["draft", "failed"])
    .orderBy("seq")
    .execute()) as BuildChangeRow[];
}

/** Rows shaped for the page, with who asked for each by name. */
export async function changeViews(
  db: Kysely<CoreDatabase>,
  rows: readonly BuildChangeRow[],
): Promise<BuildChangeView[]> {
  const ids = [...new Set(rows.map((r) => r.asked_by))];
  const names = ids.length
    ? await db.selectFrom("core_user").select(["id", "name"]).where("id", "in", ids).execute()
    : [];
  return rows.map((row) => ({
    id: row.id,
    seq: row.seq,
    kind: row.kind,
    operation: row.operation,
    words: row.words,
    label: row.label,
    askedBy: row.asked_by,
    askedByName: names.find((n) => n.id === row.asked_by)?.name ?? null,
    madeAt: row.made_at,
    dependsOn: parseJson<string[]>(row.depends_on, []),
    state: row.state,
    error: row.error,
    touches: parseJson<ChangeResult | null>(row.result, null)?.writes.length ?? 0,
    live: parseJson<ChangeResult | null>(row.result, null)?.live ?? [],
  }));
}

/** A builder tool's declaration, when `op` is one. */
export function buildToolOf(op: AnyOperation | undefined): BuildTool | null {
  return (op?.build as BuildTool | undefined) ?? null;
}

// --- Ids ---------------------------------------------------------------------------------------

/** An id the host mints: `<prefix>_<ulid>`, or a dry run's provisional `<prefix>_pending_<ulid>`. */
const ID_RE = /^[a-z]{2,4}_(?:pending_)?[0-9A-HJKMNP-TV-Z]{26}$/;

export function looksLikeId(value: unknown): value is string {
  return typeof value === "string" && ID_RE.test(value);
}

/** Every minted id anywhere in a JSON-like value. */
export function idsIn(value: unknown): string[] {
  const found = new Set<string>();
  const walk = (v: unknown) => {
    if (looksLikeId(v)) found.add(v);
    else if (Array.isArray(v)) for (const item of v) walk(item);
    else if (v && typeof v === "object") for (const item of Object.values(v)) walk(item);
  };
  walk(value);
  return [...found];
}

/**
 * The ids one run of a call made in place of another run's: where two answers of the same call
 * hold an id at the same place and the ids differ (a dry run's provisional id and the live one).
 */
export function idsMapped(before: unknown, after: unknown, map: Map<string, string>): void {
  if (looksLikeId(before) && looksLikeId(after)) {
    if (before !== after) map.set(before, after);
    return;
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    before.forEach((v, i) => {
      idsMapped(v, after[i], map);
    });
    return;
  }
  if (before && after && typeof before === "object" && typeof after === "object") {
    for (const [key, value] of Object.entries(before)) {
      idsMapped(value, (after as Record<string, unknown>)[key], map);
    }
  }
}

/** `value` with every id `map` knows replaced by its new one. */
export function withIds(value: unknown, map: ReadonlyMap<string, string>): unknown {
  if (!map.size) return value;
  if (typeof value === "string") return map.get(value) ?? value;
  if (Array.isArray(value)) return value.map((v) => withIds(v, map));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withIds(v, map)]));
  }
  return value;
}

/** Every string anywhere in a JSON-like value. */
function stringsIn(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === "string") out.add(value);
  else if (Array.isArray(value)) for (const item of value) stringsIn(item, out);
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      out.add(key);
      stringsIn(item, out);
    }
  }
  return out;
}

/**
 * Whether `input` mentions one of `names` (an extension's id or one of its objects): a string
 * equal to one, or one of its fields (`projects.project`, `projects.budget`).
 */
export function mentionsName(input: unknown, names: readonly string[]): boolean {
  if (!names.length) return false;
  for (const text of stringsIn(input)) {
    if (names.some((name) => text === name || text.startsWith(`${name}.`))) return true;
  }
  return false;
}

/**
 * The earlier changes a change uses: those that made an id its input names, those that made an
 * extension or object it mentions, and an earlier version of the same extension.
 */
export function dependenciesOf(
  input: unknown,
  earlier: readonly BuildChangeRow[],
  extension?: string,
): string[] {
  const named = new Set(idsIn(input));
  return earlier
    .filter((row) => {
      const result = parseJson<ChangeResult | null>(row.result, null);
      if (extension && row.kind === "extension" && extensionIdOf(row) === extension) return true;
      if (result?.made.some((id) => named.has(id))) return true;
      return mentionsName(input, result?.names ?? []);
    })
    .map((row) => row.id);
}

/** The extension an `extension` change installs or disables. */
export function extensionIdOf(row: Pick<BuildChangeRow, "input">): string | null {
  const id = parseJson<{ id?: unknown }>(row.input, {}).id;
  return typeof id === "string" ? id : null;
}

/** `id` and every change in `rows` that uses it, directly or through another. */
export function withDependents(id: string, rows: readonly BuildChangeRow[]): BuildChangeRow[] {
  const out = new Set<string>([id]);
  for (const row of rows) {
    if (parseJson<string[]>(row.depends_on, []).some((d) => out.has(d))) out.add(row.id);
  }
  return rows.filter((row) => out.has(row.id));
}

// --- The dry run -------------------------------------------------------------------------------

export interface DryRunCall {
  operation: string;
  input: unknown;
}

export interface DryRunOutcome {
  /** One per earlier change, in order: what it answered this time, or why it failed. */
  earlier: { id: string; ok: boolean; message?: string }[];
  /** The new call's answer, when one was given. */
  next?: { ok: true; result: ChangeResult; input: unknown } | { ok: false; message: string };
  /** The ids the earlier changes made, from their recorded run to this one. */
  ids: Map<string, string>;
}

/**
 * One call simulated over `sim`'s overlay (ADR 0022's simulation, test mode's path): what it
 * answered, the ids it made and the records it would touch. `invoke` makes the call with `sim` as
 * its context's `simulate`. Nothing is written. The builder's dry run (below) and a product's setup
 * dry run (extensions/product-setup.ts, stage 91) both call through this.
 */
export async function simulatedCall(
  sim: TestSimulation,
  operation: string,
  input: unknown,
  invoke: (operation: string, input: unknown) => Promise<unknown>,
): Promise<ChangeResult> {
  const writesBefore = sim.writes.length;
  const answered = await invoke(operation, input);
  const writes = sim.writes.slice(writesBefore).map((w) => ({
    object: w.object,
    id: w.id,
    action: w.action,
    title: w.title,
  }));
  // A simulated call that reads its answer after the commit (record.create) answers nothing:
  // its answer is then the record it would make, under its provisional id.
  const created = writes.find((w) => w.action === "create");
  const output =
    answered ?? (created ? { id: created.id, object: created.object, title: created.title } : null);
  const made = [
    ...new Set([
      ...writes.filter((w) => w.action === "create").map((w) => w.id),
      ...idsIn(output).filter((id) => !idsIn(input).includes(id)),
    ]),
  ];
  return { output, made, writes };
}

/**
 * Dry-runs the draft's changes in order, then `next` (ADR 0022's simulation, test mode's path):
 * each call runs as the builder's caller with origin `build`, and what it would make joins one
 * overlay, so a later change sees an earlier one's records. Ids a change made on its recorded run
 * are carried to this run's. Nothing is written.
 */
export async function dryRunDraft(
  ctx: HandlerContext,
  draftId: string,
  changes: readonly BuildChangeRow[],
  next?: DryRunCall,
): Promise<DryRunOutcome> {
  const sim = createTestSimulation();
  const ids = new Map<string, string>();
  const nested = {
    actor: ctx.actor,
    user: ctx.user,
    origin: { surface: "build" as const, sessionId: draftId },
    simulate: sim,
  };
  const run = async (operation: string, input: unknown): Promise<ChangeResult> => {
    try {
      return await simulatedCall(sim, operation, input, (name, given) =>
        ctx.pipeline.invoke(name, given, nested),
      );
    } catch (error) {
      // A change to a record an earlier change makes cannot be simulated: the record exists only
      // in the dry run, and the operation reads it from the database. Until the preview copy
      // (step 2), it is checked when it is published, and says so.
      const provisional = (toOperationError(error).details as { provisional?: unknown } | null)
        ?.provisional;
      if (Array.isArray(provisional) && provisional.length) {
        return { output: null, made: [], writes: [], atPublish: true };
      }
      throw error;
    }
  };
  // What the draft's extensions make (stage 87 step 3): an operation change that names one cannot
  // be simulated on live, where the extension is not installed yet. It is tried on the preview
  // copy as it is made, and again on a fresh copy and on live at Publish.
  const extensionNames: string[] = [];
  const deferred = (input: unknown): ChangeResult | null =>
    mentionsName(input, extensionNames)
      ? { output: null, made: [], writes: [], atPublish: true }
      : null;
  const earlier: DryRunOutcome["earlier"] = [];
  for (const change of changes) {
    if (change.kind === "extension") {
      // Its check ran when it was recorded (build.extension), and runs again at Publish.
      extensionNames.push(...(parseJson<ChangeResult | null>(change.result, null)?.names ?? []));
      earlier.push(
        change.state === "failed"
          ? { id: change.id, ok: false, message: change.error ?? "Its check failed." }
          : { id: change.id, ok: true },
      );
      continue;
    }
    if (change.kind !== "operation" || !change.operation) {
      earlier.push({ id: change.id, ok: true });
      continue;
    }
    const input = withIds(parseJson(change.input, {}), ids);
    try {
      const recorded = parseJson<ChangeResult | null>(change.result, null);
      const result = await run(change.operation, input);
      idsMapped(recorded?.output, result.output, ids);
      earlier.push({ id: change.id, ok: true });
    } catch (error) {
      earlier.push(
        deferred(input)
          ? { id: change.id, ok: true }
          : { id: change.id, ok: false, message: toOperationError(error).message },
      );
    }
  }
  if (!next) return { earlier, ids };
  const input = withIds(next.input, ids);
  try {
    return { earlier, ids, next: { ok: true, result: await run(next.operation, input), input } };
  } catch (error) {
    const later = deferred(input);
    if (later) return { earlier, ids, next: { ok: true, result: later, input } };
    return { earlier, ids, next: { ok: false, message: toOperationError(error).message } };
  }
}

/** The checks' state from a dry run over the list through `seq`. */
export function checksOf(
  outcome: DryRunOutcome,
  changes: readonly BuildChangeRow[],
  seq: number,
  at: string,
  sandbox: BuildSandbox,
): BuildChecks {
  const wordsOf = (id: string | null) => changes.find((c) => c.id === id)?.words ?? null;
  const issues: BuildChecks["issues"] = outcome.earlier
    .filter((e) => !e.ok)
    .map((e) => ({
      change: e.id,
      words: wordsOf(e.id),
      message: e.message ?? "It no longer applies.",
    }));
  for (const issue of sandbox.issues) {
    issues.push({
      change: issue.change,
      words: wordsOf(issue.change),
      message: sandboxIssueLine(issue),
    });
  }
  // A sandbox that did not answer fails the checks with why, and holds no issue of its own.
  if (sandbox.reason && (sandbox.tests === "failed" || sandbox.screens === "failed")) {
    issues.push({ change: null, words: null, message: sandbox.reason });
  }
  return { state: issues.length ? "failed" : "passed", seq, issues, at, sandbox };
}

/**
 * The draft's checks as kept, read so a page always sees a sandbox state: checks kept before the
 * checks sandbox (stage 87 step 4) have none, and say the tests did not run.
 */
export function readChecks(text: string | null | undefined): BuildChecks | null {
  const kept = parseJson<(Omit<BuildChecks, "sandbox"> & { sandbox?: BuildSandbox }) | null>(
    text,
    null,
  );
  if (!kept) return null;
  const { testsRan: _old, ...rest } = kept as typeof kept & { testsRan?: unknown };
  return { ...rest, sandbox: kept.sandbox ?? SANDBOX_NOT_RUN };
}
