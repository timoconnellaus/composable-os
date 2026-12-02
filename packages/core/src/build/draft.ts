// The builder's draft (stage 87, ADR 1090, Part A): a list of changes, kept in order in the
// client's own database. This module reads and shapes the draft, works out what a change depends
// on, carries ids from one run of a change to the next, and dry-runs the whole list (Part C:
// before the preview copy exists, a change is checked by a simulation of its operation and applied
// only at Publish).
import type { BuildChangeKind, BuildChangeState, CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { createTestSimulation } from "../automations/simulate.ts";
import { toOperationError } from "../errors.ts";
import type { AnyOperation, BuildTool, HandlerContext } from "../operation.ts";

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
}

/** What the checks said for the list as it stood at `seq` (Part H). */
export interface BuildChecks {
  state: "passed" | "failed";
  /** The last change the checks ran over: Publish needs them to cover the whole list. */
  seq: number;
  issues: { change: string | null; words: string | null; message: string }[];
  at: string;
  /** The extension tests (`cos ext test`) did not run: they arrive with the checks sandbox. */
  testsRan: false;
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

export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (text === null || text === undefined) return fallback;
  try {
    return JSON.parse(text) as T;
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

/** The earlier changes a change uses: those that made an id its input names. */
export function dependenciesOf(input: unknown, earlier: readonly BuildChangeRow[]): string[] {
  const named = new Set(idsIn(input));
  if (!named.size) return [];
  return earlier
    .filter((row) =>
      parseJson<ChangeResult | null>(row.result, null)?.made.some((id) => named.has(id)),
    )
    .map((row) => row.id);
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
    const writesBefore = sim.writes.length;
    let answered: unknown;
    try {
      answered = await ctx.pipeline.invoke(operation, input, nested);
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
      answered ??
      (created ? { id: created.id, object: created.object, title: created.title } : null);
    const made = [
      ...new Set([
        ...writes.filter((w) => w.action === "create").map((w) => w.id),
        ...idsIn(output).filter((id) => !idsIn(input).includes(id)),
      ]),
    ];
    return { output, made, writes };
  };
  const earlier: DryRunOutcome["earlier"] = [];
  for (const change of changes) {
    if (change.kind !== "operation" || !change.operation) {
      earlier.push({ id: change.id, ok: true });
      continue;
    }
    try {
      const recorded = parseJson<ChangeResult | null>(change.result, null);
      const result = await run(change.operation, withIds(parseJson(change.input, {}), ids));
      idsMapped(recorded?.output, result.output, ids);
      earlier.push({ id: change.id, ok: true });
    } catch (error) {
      earlier.push({ id: change.id, ok: false, message: toOperationError(error).message });
    }
  }
  if (!next) return { earlier, ids };
  const input = withIds(next.input, ids);
  try {
    return { earlier, ids, next: { ok: true, result: await run(next.operation, input), input } };
  } catch (error) {
    return { earlier, ids, next: { ok: false, message: toOperationError(error).message } };
  }
}

/** The checks' state from a dry run over the list through `seq`. */
export function checksOf(
  outcome: DryRunOutcome,
  changes: readonly BuildChangeRow[],
  seq: number,
  at: string,
): BuildChecks {
  const issues = outcome.earlier
    .filter((e) => !e.ok)
    .map((e) => ({
      change: e.id,
      words: changes.find((c) => c.id === e.id)?.words ?? null,
      message: e.message ?? "It no longer applies.",
    }));
  return { state: issues.length ? "failed" : "passed", seq, issues, at, testsRan: false };
}
