// The builder's preview (stage 87 step 2, ADR 1090 Parts C and D, ADR 1091): its tickets, a fresh
// copy on request, and the builder's sample rows. The copy and the draft scope are the host's
// (`ctx.buildPreview`); without one these operations say the preview is not available here.
import { z } from "zod";
import {
  type BuildPreview,
  copyRecorded,
  oneRebuildAtATime,
  rebuildCopyHeld,
  sampleCall,
  samplesOf,
} from "../build/copy.ts";
import { loadDraft, loadDraftChanges } from "../build/draft.ts";
import { PREVIEW_VIEWERS, previewViewersOf } from "../build/preview.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { copyFailedStatements } from "./build.ts";

/** The most sample rows one call makes (ADR 1090 Part D). */
export const SAMPLE_ROWS_MAX = 20;

function previewOf(ctx: HandlerContext): BuildPreview {
  const preview = ctx.buildPreview;
  if (!preview) {
    throw new ConflictError(
      "The preview is not available on this deployment: it has no second database for the copy.",
    );
  }
  return preview;
}

/** The draft, made when the preview is first opened (it is a draft's copy). */
async function draftFor(ctx: HandlerContext) {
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
  await ctx.db.insertInto("core_build_draft").values(row).execute();
  return row;
}

/** A new copy of today's live data, with the draft replayed on it; the failures recorded. */
function refreshCopy(ctx: HandlerContext, preview: BuildPreview) {
  return oneRebuildAtATime(preview, () => refreshCopyHeld(ctx, preview));
}

/**
 * The draft with its copy filled: as it is when it has one, else filled now. Several asking at
 * once (the preview opened twice while its first fill runs) fill it once: each waits for the fill
 * before it and finds the copy filled.
 */
async function filledDraft(ctx: HandlerContext, preview: BuildPreview) {
  const draft = await loadDraft(ctx.db);
  if (draft?.copy_state === "filled") return draft;
  return oneRebuildAtATime(preview, async () => {
    const now = await loadDraft(ctx.db);
    if (now?.copy_state === "filled") return now;
    return (await refreshCopyHeld(ctx, preview)).draft;
  });
}

/** `refreshCopy` inside `oneRebuildAtATime`. */
async function refreshCopyHeld(ctx: HandlerContext, preview: BuildPreview) {
  const draft = await draftFor(ctx);
  if (draft.publish_lock) throw new ConflictError("The draft is being published.");
  const copy = await rebuildCopyHeld(
    ctx,
    preview,
    draft.id,
    () => loadDraftChanges(ctx.db, draft.id),
    samplesOf(draft),
  );
  // Written now, not at the end of the call: the copy is already filled whatever happens next.
  await ctx.db.executeQuery(copyRecorded(ctx, draft.id, copy).compile());
  for (const statement of copyFailedStatements(ctx, copy.failed)) {
    await ctx.db.executeQuery(statement.compile());
  }
  return { draft: { ...draft, copy_state: "filled" }, copy };
}

const failedSchema = z.array(z.object({ id: z.string(), words: z.string(), message: z.string() }));

export const buildRefresh = defineOperation({
  name: "build.refresh",
  description:
    "Fill the builder's preview copy again from today's live data and replay the draft's " +
    "changes and sample rows on it (admins). A change that no longer applies is marked failed " +
    "with the reason. Live data is only read.",
  input: z.object({}),
  output: z.object({ filledAt: z.string(), failed: failedSchema }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["human"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    const { copy } = await refreshCopy(ctx, previewOf(ctx));
    return { filledAt: copy.filledAt, failed: copy.failed };
  },
});

export const buildPreview = defineOperation({
  name: "build.preview",
  description:
    "Open the builder's preview as a viewer (admins): Owner (yourself), Staff (a sample staff " +
    "member) or Customer (a sample customer), each existing only in the preview copy. Answers " +
    "the address that signs a frame in on the business's preview hostname for 15 minutes; the " +
    "copy is filled first when the draft has none.",
  input: z.object({
    viewer: z.enum(PREVIEW_VIEWERS).default("owner"),
    /** The page to open, a path on the preview hostname. */
    to: z
      .string()
      .max(500)
      .regex(/^\/(?![/\\])/)
      .default("/"),
  }),
  output: z.object({ url: z.string(), expiresAt: z.string(), filledAt: z.string().nullable() }),
  permission: "extensions:manage",
  risk: "read",
  actors: ["human"],
  // It may fill the copy: bookkeeping of the draft, never a change to live data.
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const preview = previewOf(ctx);
    if (!preview.origin) {
      throw new ConflictError("This business has no preview hostname yet (cos client preview).");
    }
    const draft = await filledDraft(ctx, preview);
    const viewers = await previewViewersOf(preview.database());
    const subject =
      input.viewer === "owner"
        ? ctx.user.id
        : input.viewer === "staff"
          ? viewers?.staff
          : viewers?.customer.customerId;
    if (!subject) throw new ConflictError("The preview's sample viewers are not made yet.");
    const { ticket, expiresAt } = await preview.ticket(input.viewer, subject);
    const url = new URL("/__preview/enter", preview.origin);
    url.searchParams.set("ticket", ticket);
    url.searchParams.set("to", input.to);
    return { url: url.toString(), expiresAt, filledAt: draft?.copy_filled_at ?? null };
  },
});

export const buildSample = defineOperation({
  name: "build.sample",
  description:
    "Make up to 20 made-up rows of one kind of record in the builder's preview copy, so a new " +
    "list or board has something to show ('three made-up projects'). They exist only in the " +
    "preview: they are never a change, never published, and the publish dialog says they stay " +
    "behind. `rows` are the records' values, as record.create takes them.",
  input: z.object({
    object: z.string().min(1).max(100),
    rows: z.array(z.record(z.string(), z.unknown())).min(1).max(SAMPLE_ROWS_MAX),
  }),
  output: z.object({ made: z.array(z.string()) }),
  permission: "extensions:manage",
  risk: "write",
  actors: ["assistant", "human"],
  // It writes the copy only: live data is never touched.
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const preview = previewOf(ctx);
    const draft = await filledDraft(ctx, preview);
    if (!draft) throw new ValidationError("There is no draft to make sample rows for.");
    const made: string[] = [];
    for (const values of input.rows) {
      const [operation, callInput] = sampleCall({ object: input.object, values });
      const created = (await preview.invoke(operation, callInput, {
        actor: "human",
        user: ctx.user,
        origin: { surface: "build", sessionId: draft.id },
      })) as { id?: unknown } | null;
      if (typeof created?.id === "string") made.push(created.id);
    }
    const samples = [
      ...samplesOf(draft),
      ...input.rows.map((values) => ({ object: input.object, values })),
    ];
    ctx.write(
      ctx.db
        .updateTable("core_build_draft")
        .set({ samples: JSON.stringify(samples) })
        .where("id", "=", draft.id),
    );
    return { made };
  },
});

export const buildWouldHaveSent = defineOperation({
  name: "build.wouldHaveSent",
  description:
    "What the draft's preview would have sent (admins): every email, text or other gatekeeper " +
    "call made on the preview copy was refused, and each is listed here in plain words, newest " +
    "first. Nothing is sent from a draft.",
  input: z.object({}),
  output: z.object({ items: z.array(z.object({ at: z.string(), words: z.string() })) }),
  permission: "extensions:manage",
  risk: "read",
  mcp: { expose: false },
  async handler(_input, ctx) {
    const preview = ctx.buildPreview;
    const draft = await loadDraft(ctx.db);
    if (!preview || draft?.copy_state !== "filled") return { items: [] };
    try {
      const items = await preview
        .database()
        .query.selectFrom("core_build_would_send")
        .select(["at", "words"])
        .orderBy("at", "desc")
        .limit(50)
        .execute();
      return { items };
    } catch {
      return { items: [] };
    }
  },
});

export const buildPreviewOperations = [
  buildRefresh,
  buildPreview,
  buildSample,
  buildWouldHaveSent,
] as const;
