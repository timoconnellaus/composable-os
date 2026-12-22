// The builder's operations (stage 87, ADR 1090): one shared draft of changes per business, its
// checks, Undo and Discard, Publish (the draft replayed on live as the person publishing, with
// what undoes each change recorded) and History, which goes back by publishing a draft of
// reverses. Every one is for admins (`extensions:manage`). The builder's turns record changes
// through `build.change` (actor `assistant`, never offered to MCP); everything else here is a
// person's, from the Build page.
import { jsonColumnOr } from "@composable-os/db";
import { z } from "zod";
import { businessName } from "../agreements/copy.ts";
import { applyToCopy, copyIdsOf, copyRecorded, rebuildCopy, samplesOf } from "../build/copy.ts";
import {
  type BuildChangeRow,
  type BuildChangeView,
  buildToolOf,
  type ChangeResult,
  changeViews,
  checksOf,
  dependenciesOf,
  dryRunDraft,
  idsMapped,
  loadDraft,
  loadDraftChanges,
  readChecks,
  withDependents,
  withIds,
} from "../build/draft.ts";
import {
  extensionCall,
  extensionChangeInput,
  extensionReverse,
  type InstalledExtension,
  isExtensionUndo,
  undoInput,
} from "../build/extension.ts";
import { keptSandbox, sandboxFor } from "../build/sandbox.ts";
import { ConflictError, ForbiddenError, toOperationError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { type BuildUndo, defineOperation, type HandlerContext } from "../operation.ts";
import { currentProduct } from "../product.ts";

/** How long a publish holds the lock before another may take it (a publish that died). */
const PUBLISH_LOCK_MS = 10 * 60_000;

export const changeSchema = z.object({
  id: z.string(),
  seq: z.number(),
  kind: z.string(),
  operation: z.string().nullable(),
  words: z.string(),
  label: z.string(),
  askedBy: z.string(),
  askedByName: z.string().nullable(),
  madeAt: z.string(),
  dependsOn: z.array(z.string()),
  state: z.string(),
  error: z.string().nullable(),
  touches: z.number(),
  /** What publishing it does to live data's shape, in plain words (an extension change). */
  live: z.array(z.string()),
});

export const checksSchema = z.object({
  state: z.enum(["passed", "failed"]),
  seq: z.number(),
  issues: z.array(
    z.object({ change: z.string().nullable(), words: z.string().nullable(), message: z.string() }),
  ),
  at: z.string(),
  /**
   * The checks sandbox (stage 87 step 4): `cos ext test` and the screen lint on the draft's
   * extensions. `none` when there is no extension to check; `not_run` (with why) when the
   * deployment has no sandbox, which the publish dialog says.
   */
  sandbox: z.object({
    tests: z.enum(["passed", "failed", "not_run", "none"]),
    screens: z.enum(["passed", "failed", "not_run", "none"]),
    reason: z.string().nullable(),
    key: z.string().nullable(),
    issues: z.array(
      z.object({
        extension: z.string(),
        check: z.enum(["tests", "screens"]),
        file: z.string().optional(),
        line: z.number().optional(),
        message: z.string(),
        change: z.string().nullable(),
      }),
    ),
  }),
});

const draftSchema = z.object({
  draft: z
    .object({
      id: z.string(),
      startedAt: z.string(),
      startedBy: z.string(),
      goingBackTo: z.number().nullable(),
      publishing: z.boolean(),
      checks: checksSchema.nullable(),
      /**
       * The preview copy (stage 87 step 2): when it was filled, and the ids of what the draft made
       * on it, which the preview outlines as new. Null until the preview is first opened.
       */
      copy: z
        .object({
          filledAt: z.string().nullable(),
          made: z.array(z.string()),
          /** Made-up rows on the copy only (`build.sample`): never published. */
          samples: z.number(),
        })
        .nullable(),
    })
    .nullable(),
  changes: z.array(changeSchema),
  /** Publish is enabled: the checks passed for exactly this list, and no publish is running. */
  canPublish: z.boolean(),
  /** How many versions have been published. */
  versions: z.number(),
  /**
   * The business the top bar names (`the-builder.html`): its name (Settings' organisation name,
   * else the deployment's label, as its copies say it), and the product it started from.
   */
  business: z.object({ name: z.string(), startedFrom: z.string().nullable() }),
});

export const lockedBy = (
  draft: { publish_lock: string | null; publish_locked_at: string | null },
  now: string,
) =>
  draft.publish_lock &&
  draft.publish_locked_at &&
  Date.parse(now) - Date.parse(draft.publish_locked_at) < PUBLISH_LOCK_MS
    ? draft.publish_lock
    : null;

/** The draft as the page shows it. */
async function draftAnswer(ctx: HandlerContext) {
  const draft = await loadDraft(ctx.db);
  const versions = Number(
    (
      await ctx.db
        .selectFrom("core_build_version")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .executeTakeFirst()
    )?.n ?? 0,
  );
  // What the top bar names: the business, and the product it started from unless that is the
  // name it already shows (a deployment whose organisation name is not set is named by its label).
  const { name } = await businessName(ctx.db);
  const product = currentProduct()?.label ?? null;
  const business = { name, startedFrom: product && product !== name ? product : null };
  if (!draft) return { draft: null, changes: [], canPublish: false, versions, business };
  const rows = await loadDraftChanges(ctx.db, draft.id);
  const checks = readChecks(draft.checks);
  const last = rows.at(-1)?.seq ?? 0;
  const publishing = Boolean(lockedBy(draft, ctx.now));
  return {
    draft: {
      id: draft.id,
      startedAt: draft.started_at,
      startedBy: draft.started_by,
      goingBackTo: draft.going_back_to,
      publishing,
      checks,
      copy:
        draft.copy_state === "filled"
          ? {
              filledAt: draft.copy_filled_at,
              made: [...new Set(copyIdsOf(draft).values())],
              samples: samplesOf(draft).length,
            }
          : null,
    },
    changes: await changeViews(ctx.db, rows),
    canPublish:
      rows.length > 0 &&
      !publishing &&
      checks?.state === "passed" &&
      checks.seq === last &&
      rows.every((r) => r.state === "draft"),
    versions,
    business,
  };
}

export const buildDraft = defineOperation({
  name: "build.draft",
  description:
    "The business's one builder draft (admins): its changes in order, each in plain words with " +
    "its kind, who asked for it, when, what it depends on and its state; the checks' state; and " +
    "whether Publish is enabled. Null when nothing is waiting to publish. Read-only.",
  input: z.object({}),
  output: draftSchema,
  permission: "extensions:manage",
  risk: "read",
  mcp: { expose: false },
  handler: (_input, ctx) => draftAnswer(ctx),
});

/** The draft, made when the first change arrives (statements queued on `ctx`). */
export async function ensureDraft(ctx: HandlerContext) {
  const draft = await loadDraft(ctx.db);
  if (draft) return draft;
  const row = {
    id: newId("buildDraft"),
    started_at: ctx.now,
    started_by: ctx.user.id,
    copy_state: "none",
    copy_filled_at: null,
    copy_bookmark: null,
    checks: null,
    publish_lock: null,
    publish_locked_at: null,
    going_back_to: null,
    copy_ids: "{}",
    samples: "[]",
  };
  ctx.write(ctx.db.insertInto("core_build_draft").values(row));
  return row;
}

export const buildChange = defineOperation({
  name: "build.change",
  description:
    "Record one change in the builder's draft: a builder tool's call (an operation whose " +
    "definition says how it is undone), checked now by a dry run of the whole draft and applied " +
    "to live data only when a person publishes. `words` is the plain-words line people see " +
    '("Business name: Acme Studio"). Called by the builder\'s turns only.',
  input: z.object({
    operation: z.string().min(3).max(100),
    input: z.record(z.string(), z.unknown()).default({}),
    words: z.string().trim().max(300).optional(),
  }),
  output: z.object({ change: changeSchema, output: z.unknown(), checks: checksSchema }),
  permission: "extensions:manage",
  risk: "write",
  // The builder's turns only: a person changes the setup in the app, or asks the builder.
  actors: ["assistant"],
  // It changes the draft, never live data: Publish is the review (ADR 1090).
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const op = ctx.pipeline.resolve(input.operation);
    const tool = buildToolOf(op);
    if (!op || !tool) {
      throw new ForbiddenError(
        `${input.operation} is not a builder tool: the builder changes the setup only through operations that say how their change is undone.`,
        { rule: "builder_tool" },
      );
    }
    const draft = await ensureDraft(ctx);
    const holder = lockedBy(draft, ctx.now);
    if (holder) throw new ConflictError("The draft is being published. Try again in a moment.");
    const rows = await loadDraftChanges(ctx.db, draft.id);
    const outcome = await dryRunDraft(ctx, draft.id, rows, {
      operation: op.name,
      input: input.input,
    });
    if (!outcome.next?.ok) {
      throw new ValidationError(
        `${op.name} would not apply: ${outcome.next?.ok === false ? outcome.next.message : "no answer"}`,
        { rule: "dry_run" },
      );
    }
    // Kept as the builder gave it: the ids it names are those of the answers recorded with the
    // earlier changes, which every later run (and Publish) carries to their new ones.
    const { result } = outcome.next;
    const callInput = input.input;
    const seq = (rows.at(-1)?.seq ?? 0) + 1;
    const row: BuildChangeRow = {
      id: newId("buildChange"),
      seq,
      kind: "operation",
      operation: op.name,
      input: JSON.stringify(callInput),
      result: JSON.stringify(result satisfies ChangeResult),
      words: input.words || tool.words(op.input.parse(callInput)),
      label: tool.label,
      asked_by: ctx.user.id,
      made_at: ctx.now,
      depends_on: JSON.stringify(dependenciesOf(callInput, rows)),
      state: "draft",
      error: null,
      version_id: null,
      reverse: null,
    };
    // A screen's change leaves the extensions as they were: the sandbox's answer is kept.
    const sandbox = await sandboxFor(ctx, rows, keptSandbox(draft.checks));
    const checks = checksOf(outcome, rows, seq, ctx.now, sandbox);
    // Applied to the preview copy as it is made (ADR 1090 decision 19), when the draft has one.
    const preview = ctx.buildPreview;
    if (preview && draft.copy_state === "filled") {
      const applied = await applyToCopy(
        ctx,
        preview,
        draft.id,
        { operation: op.name, input: callInput, result },
        copyIdsOf(draft),
      );
      if (!applied.ok) {
        throw new ValidationError(`${op.name} does not apply to the preview: ${applied.message}`, {
          rule: "copy",
        });
      }
      ctx.write(
        ctx.db
          .updateTable("core_build_draft")
          .set({ copy_ids: JSON.stringify(Object.fromEntries(applied.ids)) })
          .where("id", "=", draft.id),
      );
    }
    ctx.write(
      ctx.db.insertInto("core_build_change").values({ ...row, draft_id: draft.id }),
      ctx.db
        .updateTable("core_build_draft")
        .set({ checks: JSON.stringify(checks) })
        .where("id", "=", draft.id),
      ...failedStatements(ctx, outcome.earlier),
    );
    const [view] = await changeViews(ctx.db, [row]);
    return { change: view as BuildChangeView, output: result.output, checks };
  },
});

/** Marks the earlier changes a dry run found no longer apply as failed, with why. */
export function failedStatements(
  ctx: HandlerContext,
  earlier: readonly { id: string; ok: boolean; message?: string }[],
) {
  return earlier.map((e) =>
    ctx.db
      .updateTable("core_build_change")
      .set(e.ok ? { state: "draft", error: null } : { state: "failed", error: e.message ?? null })
      .where("id", "=", e.id)
      .where("state", "in", ["draft", "failed"]),
  );
}

/**
 * Runs the checks again over what is left in the draft, and records them. The sandbox runs again
 * when the extensions changed, or always when `fresh` (a person pressing Check again).
 */
async function recheck(
  ctx: HandlerContext,
  draftId: string,
  rows: readonly BuildChangeRow[],
  options: { fresh?: boolean } = {},
) {
  const outcome = await dryRunDraft(ctx, draftId, rows);
  const kept = keptSandbox((await loadDraft(ctx.db))?.checks);
  const sandbox = await sandboxFor(ctx, rows, kept, options);
  const checks = checksOf(outcome, rows, rows.at(-1)?.seq ?? 0, ctx.now, sandbox);
  ctx.write(
    ctx.db
      .updateTable("core_build_draft")
      .set({ checks: JSON.stringify(checks) })
      .where("id", "=", draftId),
    ...failedStatements(ctx, outcome.earlier),
  );
  return checks;
}

export const buildUndo = defineOperation({
  name: "build.undo",
  description:
    "Undo one change in the builder's draft, with every later change that uses what it made. " +
    "Without confirm, a change others depend on is not undone: the answer lists them so the " +
    'page can ask first ("Undo this and the 2 changes that use it?"). Live data is not touched.',
  input: z.object({ change: z.string().min(1).max(64), confirm: z.boolean().default(false) }),
  output: z.object({
    undone: z.array(z.object({ id: z.string(), words: z.string() })),
    needsConfirm: z.array(z.object({ id: z.string(), words: z.string() })),
  }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["human"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const draft = await loadDraft(ctx.db);
    if (!draft) throw new ValidationError("There is no draft.");
    if (lockedBy(draft, ctx.now)) throw new ConflictError("The draft is being published.");
    const rows = await loadDraftChanges(ctx.db, draft.id);
    if (!rows.some((r) => r.id === input.change)) {
      throw new ValidationError("That change is not in the draft.", { field: "change" });
    }
    const going = withDependents(input.change, rows);
    const listed = going.map((r) => ({ id: r.id, words: r.words }));
    if (going.length > 1 && !input.confirm) return { undone: [], needsConfirm: listed };
    const left = rows.filter((r) => !going.some((g) => g.id === r.id));
    ctx.write(
      ctx.db
        .updateTable("core_build_change")
        .set({ state: "undone" })
        .where(
          "id",
          "in",
          going.map((r) => r.id),
        ),
    );
    if (left.length) {
      await recheck(ctx, draft.id, left);
      // The copy goes back to its bookmark (or is filled again) and the rest is replayed on it.
      const preview = ctx.buildPreview;
      if (preview && draft.copy_state === "filled") {
        const copy = await rebuildCopy(
          ctx,
          preview,
          draft.id,
          left,
          samplesOf(draft),
          draft.copy_bookmark,
        );
        ctx.write(copyRecorded(ctx, draft.id, copy), ...copyFailedStatements(ctx, copy.failed));
      }
    } else {
      ctx.write(...endDraftStatements(ctx, draft.id));
      await ctx.buildPreview?.discard().catch(() => {});
    }
    return { undone: listed, needsConfirm: [] };
  },
});

/** Marks the changes a replay on the copy found no longer apply as failed, with why. */
export function copyFailedStatements(
  ctx: HandlerContext,
  failed: readonly { id: string; message: string }[],
) {
  return failed.map((f) =>
    ctx.db
      .updateTable("core_build_change")
      .set({ state: "failed", error: f.message })
      .where("id", "=", f.id)
      .where("state", "in", ["draft", "failed"]),
  );
}

/** Ends the draft: its row goes, and changes never published go with it. */
function endDraftStatements(ctx: HandlerContext, draftId: string) {
  return [
    ctx.db
      .deleteFrom("core_build_change")
      .where("draft_id", "=", draftId)
      .where("version_id", "is", null),
    ctx.db.deleteFrom("core_build_draft").where("id", "=", draftId),
  ];
}

export const buildDiscard = defineOperation({
  name: "build.discard",
  description:
    "Discard the builder's draft: every change in it is thrown away and nothing reaches live " +
    "data. The chat stays. Published versions are not touched.",
  input: z.object({}),
  output: z.object({ discarded: z.number() }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["human"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    const draft = await loadDraft(ctx.db);
    if (!draft) return { discarded: 0 };
    if (lockedBy(draft, ctx.now)) throw new ConflictError("The draft is being published.");
    const rows = await loadDraftChanges(ctx.db, draft.id);
    ctx.write(...endDraftStatements(ctx, draft.id));
    // The copy goes with it (ADR 1090 decision 23).
    await ctx.buildPreview?.discard().catch(() => {});
    return { discarded: rows.length };
  },
});

export const buildLock = defineOperation({
  name: "build.lock",
  description:
    "Take or let go of the builder draft's publish lock (used by build.publish, so two people " +
    "never publish the same draft at once, and the builder records nothing while it runs).",
  input: z.object({ token: z.string().min(1).max(64), take: z.boolean() }),
  output: z.object({ held: z.boolean() }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["human"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const draft = await loadDraft(ctx.db);
    if (!draft) return { held: false };
    const holder = lockedBy(draft, ctx.now);
    if (input.take) {
      if (holder && holder !== input.token) return { held: false };
      ctx.write(
        ctx.db
          .updateTable("core_build_draft")
          .set({ publish_lock: input.token, publish_locked_at: ctx.now })
          .where("id", "=", draft.id),
      );
      return { held: true };
    }
    if (holder === input.token) {
      ctx.write(
        ctx.db
          .updateTable("core_build_draft")
          .set({ publish_lock: null, publish_locked_at: null })
          .where("id", "=", draft.id),
      );
    }
    return { held: false };
  },
});

const publishOutput = z.object({
  /** The version published, or null when the first change failed. */
  version: z.number().nullable(),
  published: z.number(),
  /** The change that failed on live, which stopped the publish there, and why. */
  failed: z.object({ change: z.string(), words: z.string(), message: z.string() }).nullable(),
  /** Changes still in the draft (the failed one and those after it, and any made meanwhile). */
  left: z.number(),
});

export const buildPublish = defineOperation({
  name: "build.publish",
  description:
    "Publish the builder's draft (a person with extensions:manage only): runs the checks over " +
    "the list again, then replays each change on live data in order as the person publishing, " +
    "records the version with what undoes each change, and ends the draft. `through` is the " +
    "last change the person saw in the dialog: a change made since waits in the draft. A change " +
    "that fails on live stops the publish there: what applied is a version, and the rest stays " +
    "in the draft with the reason.",
  input: z.object({ through: z.number().int().min(1) }),
  output: publishOutput,
  permission: "extensions:manage",
  risk: "extension",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const draft = await loadDraft(ctx.db);
    if (!draft) throw new ValidationError("There is nothing to publish.");
    const token = crypto.randomUUID();
    const lock = (take: boolean) =>
      ctx.pipeline.invoke(
        "build.lock",
        { token, take },
        { actor: "human", user: ctx.user, origin: ctx.origin },
      ) as Promise<{ held: boolean }>;
    if (!(await lock(true)).held) {
      throw new ConflictError("Someone else is publishing this draft.");
    }
    try {
      return await publishDraft(ctx, draft.id, input.through, draft.going_back_to);
    } finally {
      await lock(false).catch(() => {});
    }
  },
});

/** Steps 2 to 4 of Publish (ADR 1090, Part G), with the lock held. */
async function publishDraft(
  ctx: HandlerContext,
  draftId: string,
  through: number,
  goingBackTo: number | null,
): Promise<z.infer<typeof publishOutput>> {
  const all = await loadDraftChanges(ctx.db, draftId);
  const rows = all.filter((r) => r.seq <= through);
  if (!rows.length) throw new ValidationError("There is nothing to publish.");
  // 2. The checks again, over exactly this list, so what is published applies to today's data:
  // the dry run, and the checks sandbox run again on the extensions as they are published.
  const outcome = await dryRunDraft(ctx, draftId, rows);
  const sandbox = await sandboxFor(ctx, rows, null, { fresh: true });
  const checks = checksOf(outcome, rows, through, ctx.now, sandbox);
  if (checks.state === "failed") {
    ctx.write(
      ctx.db
        .updateTable("core_build_draft")
        .set({ checks: JSON.stringify(checks) })
        .where("id", "=", draftId),
      ...failedStatements(ctx, outcome.earlier),
    );
    throw new ValidationError(
      `The checks failed: ${checks.issues.map((i) => `${i.words ?? "a change"}: ${i.message}`).join("; ")}`,
      { rule: "checks", issues: checks.issues },
    );
  }
  // 2b. On a fresh copy of today's live data first (ADR 1090 decision 25): the whole list
  // replayed, so what is published is known to apply. A change that does not stops it here.
  const preview = ctx.buildPreview;
  if (preview) {
    const draftRow = await loadDraft(ctx.db);
    const copy = await rebuildCopy(ctx, preview, draftId, rows, samplesOf(draftRow ?? {}));
    if (copy.failed.length) {
      ctx.write(
        copyRecorded(ctx, draftId, copy),
        ...copyFailedStatements(ctx, copy.failed),
        ctx.db.updateTable("core_build_draft").set({ checks: null }).where("id", "=", draftId),
      );
      throw new ValidationError(
        `These changes do not apply to today's data: ${copy.failed.map((f) => `${f.words}: ${f.message}`).join("; ")}`,
        { rule: "copy", failed: copy.failed },
      );
    }
  }
  // 3. Each change on live, in order, as the person publishing.
  const read = (operation: string, readInput: unknown) =>
    ctx.pipeline.invoke(operation, readInput, {
      actor: "human",
      user: ctx.user,
      origin: { surface: "build" },
    });
  const ids = new Map<string, string>();
  const applied: { row: BuildChangeRow; result: ChangeResult; reverse: BuildUndo | null }[] = [];
  let failed: { row: BuildChangeRow; message: string } | null = null;
  for (const row of rows) {
    if (row.kind === "extension") {
      // An extension change (stage 87 step 3): extension.apply as the person publishing, never
      // queued (the gate lets a person's call on the builder's surface through), over what live
      // has installed now; its reverse is what was installed before.
      const change = extensionChangeInput(row.input);
      if (!change) {
        failed = { row, message: "This change names no extension commit." };
        break;
      }
      try {
        const before = await installedOnLive(ctx, change.id);
        const call = extensionCall(change, before);
        const output = call
          ? await ctx.pipeline.invoke(call[0], call[1], {
              actor: "human",
              user: ctx.user,
              origin: { surface: "build", change: row.id, askedBy: row.asked_by },
            })
          : null;
        const recorded = jsonColumnOr<ChangeResult | null>(row.result, null);
        applied.push({
          row,
          result: {
            output,
            made: [],
            writes: [],
            ...(recorded?.names ? { names: recorded.names } : {}),
            ...(recorded?.live ? { live: recorded.live } : {}),
          },
          reverse: extensionReverse(change, before),
        });
      } catch (error) {
        failed = { row, message: toOperationError(error).message };
        break;
      }
      continue;
    }
    const op = row.operation ? ctx.pipeline.resolve(row.operation) : undefined;
    const tool = buildToolOf(op);
    if (row.kind !== "operation" || !op || !tool) {
      failed = { row, message: "This kind of change cannot be published yet." };
      break;
    }
    const callInput = withIds(jsonColumnOr(row.input, {}), ids);
    try {
      const parsed = op.input.parse(callInput);
      const earlier = tool.reverse.earlier ? await tool.reverse.earlier(parsed, read) : undefined;
      const output = await ctx.pipeline.invoke(op.name, callInput, {
        actor: "human",
        user: ctx.user,
        origin: { surface: "build", change: row.id, askedBy: row.asked_by },
      });
      idsMapped(jsonColumnOr<ChangeResult | null>(row.result, null)?.output, output, ids);
      applied.push({
        row,
        result: {
          output,
          made: [],
          writes: jsonColumnOr<ChangeResult | null>(row.result, null)?.writes ?? [],
        },
        reverse: tool.reverse.undo(parsed, output, earlier),
      });
    } catch (error) {
      failed = { row, message: toOperationError(error).message };
      break;
    }
  }
  // 4. The version, each change's reverse, and the draft ended (or what is left kept).
  let version: number | null = null;
  if (applied.length) {
    const last = await ctx.db
      .selectFrom("core_build_version")
      .select((eb) => eb.fn.max("number").as("n"))
      .executeTakeFirst();
    version = Number(last?.n ?? 0) + 1;
    const product = currentProduct();
    ctx.write(
      ctx.db.insertInto("core_build_version").values({
        number: version,
        published_by: ctx.user.id,
        published_at: ctx.now,
        changes: applied.length,
        product: JSON.stringify({ start: product?.id ?? null }),
        went_back_to: failed ? null : goingBackTo,
      }),
      ...applied.map(({ row, result, reverse }) =>
        ctx.db
          .updateTable("core_build_change")
          .set({
            state: "published",
            draft_id: null,
            version_id: version,
            result: JSON.stringify(result),
            reverse: JSON.stringify(reverse),
            error: null,
          })
          .where("id", "=", row.id),
      ),
    );
  }
  const left = all.filter((r) => !applied.some((a) => a.row.id === r.id));
  if (failed) {
    ctx.write(
      ctx.db
        .updateTable("core_build_change")
        .set({ state: "failed", error: failed.message })
        .where("id", "=", failed.row.id),
      // What is left is a new list: its checks run again before it can be published.
      ctx.db.updateTable("core_build_draft").set({ checks: null }).where("id", "=", draftId),
    );
  } else if (!left.length) {
    ctx.write(...endDraftStatements(ctx, draftId));
    // The copy is thrown away at Publish (ADR 1090 decision 23).
    await ctx.buildPreview?.discard().catch(() => {});
  } else {
    ctx.write(
      ctx.db.updateTable("core_build_draft").set({ checks: null }).where("id", "=", draftId),
    );
  }
  return {
    version,
    published: applied.length,
    failed: failed
      ? { change: failed.row.id, words: failed.row.words, message: failed.message }
      : null,
    left: left.length,
  };
}

export const buildCheck = defineOperation({
  name: "build.check",
  description:
    "Run the builder draft's checks again (admins): the whole list is dry-run in order, a " +
    "change that no longer applies is marked failed with the reason, and the draft's extensions " +
    "go to the checks sandbox again (their tests, every tool and automation named in a test, " +
    "and the screen rules). Publish is enabled only when every change passes. Changes nothing " +
    "live.",
  input: z.object({}),
  output: z.object({ checks: checksSchema.nullable() }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["human"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    const draft = await loadDraft(ctx.db);
    if (!draft) return { checks: null };
    const rows = await loadDraftChanges(ctx.db, draft.id);
    if (!rows.length) return { checks: null };
    return { checks: await recheck(ctx, draft.id, rows, { fresh: true }) };
  },
});

const versionSchema = z.object({
  number: z.number(),
  publishedBy: z.string(),
  publishedByName: z.string().nullable(),
  publishedAt: z.string(),
  wentBackTo: z.number().nullable(),
  changes: z.array(
    z.object({ id: z.string(), words: z.string(), label: z.string(), undoable: z.boolean() }),
  ),
});

export const buildHistory = defineOperation({
  name: "build.history",
  description:
    "The business's published builder versions, newest first (admins): number, who published " +
    "it, when, and its changes in plain words, each saying whether it can be undone. Read-only.",
  input: z.object({ limit: z.number().int().min(1).max(100).default(50) }),
  output: z.object({ versions: z.array(versionSchema) }),
  permission: "extensions:manage",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    const versions = await ctx.db
      .selectFrom("core_build_version as v")
      .leftJoin("core_user as u", "u.id", "v.published_by")
      .select([
        "v.number",
        "v.published_by",
        "v.published_at",
        "v.went_back_to",
        "u.name as published_by_name",
      ])
      .orderBy("v.number", "desc")
      .limit(input.limit)
      .execute();
    const numbers = versions.map((v) => v.number);
    const changes = numbers.length
      ? await ctx.db
          .selectFrom("core_build_change")
          .select(["id", "words", "label", "version_id", "reverse", "seq"])
          .where("version_id", "in", numbers)
          .orderBy("seq")
          .execute()
      : [];
    return {
      versions: versions.map((v) => ({
        number: v.number,
        publishedBy: v.published_by,
        publishedByName: v.published_by_name ?? null,
        publishedAt: v.published_at,
        wentBackTo: v.went_back_to,
        changes: changes
          .filter((c) => c.version_id === v.number)
          .map((c) => ({
            id: c.id,
            words: c.words,
            label: c.label,
            undoable: jsonColumnOr<BuildUndo | null>(c.reverse, null) !== null,
          })),
      })),
    };
  },
});

export const buildGoBack = defineOperation({
  name: "build.goBack",
  description:
    "Go back to an earlier published version (a person with extensions:manage): makes a draft " +
    "of the reverses of every change published after it, newest first, for the person to see " +
    "in the publish dialog and publish. Needs an empty draft: discard: true throws the current " +
    "one away first. Data people wrote since stays; nothing is dropped.",
  input: z.object({ version: z.number().int().min(0), discard: z.boolean().default(false) }),
  output: z.object({ changes: z.number() }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["human"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const current = await loadDraft(ctx.db);
    if (current) {
      if (lockedBy(current, ctx.now)) throw new ConflictError("The draft is being published.");
      // A draft with no change in it (the preview opened its copy) is empty: it is replaced.
      const waiting = (await loadDraftChanges(ctx.db, current.id)).length;
      if (waiting && !input.discard) {
        throw new ConflictError("Discard the draft first: going back needs an empty draft.", {
          rule: "draft_not_empty",
        });
      }
    }
    const later = await ctx.db
      .selectFrom("core_build_change")
      .select(["id", "words", "label", "reverse", "version_id", "seq"])
      .where("version_id", ">", input.version)
      .orderBy("version_id", "desc")
      .orderBy("seq", "desc")
      .execute();
    const reverses = later
      .map((c) => ({ change: c, undo: jsonColumnOr<BuildUndo | null>(c.reverse, null) }))
      .filter((r): r is { change: (typeof later)[number]; undo: BuildUndo } => r.undo !== null);
    if (!reverses.length) {
      throw new ValidationError(`Nothing was published after version ${input.version}.`);
    }
    const draftId = newId("buildDraft");
    const rows: BuildChangeRow[] = reverses.map(({ change, undo }, i) => ({
      id: newId("buildChange"),
      seq: i + 1,
      // An extension's reverse is an extension change: its earlier commit, or disabled.
      kind: isExtensionUndo(undo) ? ("extension" as const) : ("operation" as const),
      operation: undo.operation,
      input: JSON.stringify(isExtensionUndo(undo) ? undoInput(undo) : undo.input),
      result: null,
      words: `Undo: ${change.words}`,
      label: change.label,
      asked_by: ctx.user.id,
      made_at: ctx.now,
      depends_on: "[]",
      state: "draft",
      error: null,
      version_id: null,
      reverse: null,
    }));
    const outcome = await dryRunDraft(ctx, draftId, rows);
    const sandbox = await sandboxFor(ctx, rows, null);
    const checks = checksOf(outcome, rows, rows.length, ctx.now, sandbox);
    ctx.write(
      ...(current ? endDraftStatements(ctx, current.id) : []),
      ctx.db.insertInto("core_build_draft").values({
        id: draftId,
        started_at: ctx.now,
        started_by: ctx.user.id,
        copy_state: "none",
        copy_filled_at: null,
        copy_bookmark: null,
        checks: JSON.stringify(checks),
        publish_lock: null,
        publish_locked_at: null,
        going_back_to: input.version,
      }),
      ...rows.map((row) => {
        const failure = outcome.earlier.find((e) => e.id === row.id && !e.ok);
        const extension = row.kind === "extension" ? extensionChangeInput(row.input) : null;
        return ctx.db.insertInto("core_build_change").values({
          ...row,
          draft_id: draftId,
          ...(extension
            ? {
                extension_id: extension.id,
                extension_commit: "commit" in extension ? extension.commit : null,
              }
            : {}),
          ...(failure ? { state: "failed" as const, error: failure.message ?? null } : {}),
        });
      }),
    );
    return { changes: rows.length };
  },
});

export const buildOperations = [
  buildDraft,
  buildChange,
  buildUndo,
  buildDiscard,
  buildLock,
  buildPublish,
  buildCheck,
  buildHistory,
  buildGoBack,
] as const;

/** The extension `id` as live has it installed, or null. */
export async function installedOnLive(
  ctx: HandlerContext,
  id: string,
): Promise<InstalledExtension | null> {
  const row = await ctx.db
    .selectFrom("core_extensions")
    .select(["commit_oid", "version", "status"])
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? { commit: row.commit_oid, version: row.version, status: row.status } : null;
}
