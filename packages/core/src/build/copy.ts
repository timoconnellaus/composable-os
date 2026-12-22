// The draft on its preview copy (stage 87 step 2, ADR 1090 Part C, ADR 1091): the copy is filled
// from live, each change is applied to it as it is made, and Undo, Refresh and Publish fill it
// again and replay the draft (its changes, then its sample rows). The copy itself (its second
// database, the draft scope that runs operations on it, its tickets) is the host's: the app hands
// it to the operations as `ctx.buildPreview`. Without one (a deployment with no copy, the tests
// of step 1) the draft is checked by its dry run alone, as before.
//
// Ids. A record a change makes on the copy has the copy's id, and a record made on live another.
// A change's recorded answer is the one its dry run gave, which every run carries to its own ids
// (`withIds`, `idsMapped`); the draft keeps the copy's (`copy_ids`), so the next change applied to
// the copy names the copy's record.

import { type CrmDb, jsonColumnOr } from "@composable-os/db";
import { toOperationError } from "../errors.ts";
import { isCoreObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import type { ActingUser, Actor, Origin } from "../principals.ts";
import { type BuildChangeRow, type ChangeResult, idsMapped, withIds } from "./draft.ts";
import { extensionCall, extensionChangeInput, installedIn } from "./extension.ts";
import { makePreviewViewers, type PreviewViewer } from "./preview.ts";

/** The preview copy as the host hands it to the builder's operations. */
export interface BuildPreview {
  /** Empties the copy and fills it from live. */
  fill(): Promise<{ filledAt: string; bookmark: string | null; heldMs: number; method: string }>;
  /** Throws the copy away. */
  discard(): Promise<void>;
  /** Puts the copy back to `bookmark`; false where that is not available (fill again instead). */
  restore(bookmark: string): Promise<boolean>;
  /** The copy's database: the copy's schema's handle. */
  database(): CrmDb;
  /** Runs `operation` in the draft scope (the copy, every store the draft's, nothing sent). */
  invoke(
    operation: string,
    input: unknown,
    as: { actor: Actor; user: ActingUser; origin: Origin },
  ): Promise<unknown>;
  /** A ticket that signs a preview frame in as `viewer`, signing in as `subject`. */
  ticket(viewer: PreviewViewer, subject: string): Promise<{ ticket: string; expiresAt: string }>;
  /** The preview's origin (`https://<id>-preview.<domain>`), or null when it has none. */
  readonly origin: string | null;
  /**
   * Which copy this is (the client's), so rebuilds of one copy run one at a time in a process
   * (`rebuildCopy`). Without it, each call is its own.
   */
  readonly key?: string;
}

/**
 * The rebuilds under way in this process, by copy: each waits for the one before it. Two fills of
 * one copy with their replays interleaved lose a change (the second fill empties a copy the first
 * replayed onto) or replay one twice (stage 68 step 12, seen on the Node host: the preview opened
 * twice while its first fill ran, then Publish beside a refresh).
 */
const rebuilding = new Map<string, Promise<void>>();

/** Runs `run` once the rebuilds of `preview`'s copy before it in this process have ended. */
export function oneRebuildAtATime<T>(preview: BuildPreview, run: () => Promise<T>): Promise<T> {
  const { key } = preview;
  if (key === undefined) return run();
  const mine = (rebuilding.get(key) ?? Promise.resolve()).then(run);
  const settled = mine.then(
    () => {},
    () => {},
  );
  rebuilding.set(key, settled);
  void settled.then(() => {
    if (rebuilding.get(key) === settled) rebuilding.delete(key);
  });
  return mine;
}

/** A sample row the builder made on the copy: replayed on every new copy, never on live. */
export interface BuildSample {
  object: string;
  values: Record<string, unknown>;
}

/**
 * How a sample row is made: a core object by its own operation (`organisation.create`), an
 * extension's object by `record.create`.
 */
export function sampleCall(sample: BuildSample): [string, unknown] {
  return isCoreObject(sample.object)
    ? [`${sample.object}.create`, sample.values]
    : ["record.create", { object: sample.object, values: sample.values }];
}

/** A change a replay found no longer applies to today's data, and why. */
export interface CopyFailure {
  id: string;
  words: string;
  message: string;
}

/** How a change is run on the copy: as the admin, on the builder's surface (never queued). */
export function asOnCopy(ctx: HandlerContext, draftId: string) {
  return {
    actor: "human" as const,
    user: ctx.user,
    origin: { surface: "build" as const, sessionId: draftId },
  };
}

/**
 * Applies one change to the copy (ADR 1090 decision 19: "the builder applies each change to the
 * preview copy as it is made"), with the ids earlier changes made there. Answers the copy's new id
 * map, or the reason it did not apply.
 */
export async function applyToCopy(
  ctx: HandlerContext,
  preview: BuildPreview,
  draftId: string,
  change: { operation: string; input: unknown; result: ChangeResult },
  ids: Map<string, string>,
): Promise<{ ok: true; ids: Map<string, string> } | { ok: false; message: string }> {
  try {
    const output = await preview.invoke(
      change.operation,
      withIds(change.input, ids),
      asOnCopy(ctx, draftId),
    );
    idsMapped(change.result.output, output, ids);
    return { ok: true, ids };
  } catch (error) {
    return { ok: false, message: toOperationError(error).message };
  }
}

/**
 * Installs an `extension` change on the copy (stage 87 step 3): `extension.apply` over what the
 * copy has installed, as the admin on the builder's surface (never queued), or disables it.
 */
export async function applyExtensionToCopy(
  ctx: HandlerContext,
  preview: BuildPreview,
  draftId: string,
  input: unknown,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const change = extensionChangeInput(input);
  if (!change) return { ok: false, message: "This change names no extension commit." };
  try {
    const call = extensionCall(change, await installedIn(preview.database(), change.id));
    if (call) await preview.invoke(call[0], call[1], asOnCopy(ctx, draftId));
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toOperationError(error).message };
  }
}

/**
 * Fills a new copy (or, given a bookmark, puts the copy back to it) and replays `changes` (a list,
 * or a read of the draft's changes made once the copy is filled), then the sample rows, then makes
 * the copy's viewers, one rebuild of a copy at a time in this process. Answers what it filled, the
 * copy's id map, and the changes that no longer apply (the caller marks them failed).
 */
export function rebuildCopy(
  ctx: HandlerContext,
  preview: BuildPreview,
  draftId: string,
  changes: readonly BuildChangeRow[] | (() => Promise<readonly BuildChangeRow[]>),
  samples: readonly BuildSample[],
  bookmark?: string | null,
): Promise<RebuiltCopy> {
  return oneRebuildAtATime(preview, () =>
    rebuildCopyHeld(ctx, preview, draftId, changes, samples, bookmark),
  );
}

/** What `rebuildCopy` answers. */
interface RebuiltCopy {
  filledAt: string;
  bookmark: string | null;
  ids: Map<string, string>;
  failed: CopyFailure[];
}

/** `rebuildCopy` inside `oneRebuildAtATime`, which the caller already holds for the copy. */
export async function rebuildCopyHeld(
  ctx: HandlerContext,
  preview: BuildPreview,
  draftId: string,
  changes: readonly BuildChangeRow[] | (() => Promise<readonly BuildChangeRow[]>),
  samples: readonly BuildSample[],
  bookmark?: string | null,
): Promise<RebuiltCopy> {
  const restored = bookmark ? await preview.restore(bookmark) : false;
  const filled = restored
    ? { filledAt: ctx.now, bookmark: bookmark as string }
    : await preview.fill();
  const ids = new Map<string, string>();
  const failed: CopyFailure[] = [];
  // A list given as a read is read once the copy is filled: a change made while the fill ran is
  // replayed, not lost with the copy the fill emptied.
  const replayed = typeof changes === "function" ? await changes() : changes;
  for (const row of replayed) {
    if (row.kind === "extension") {
      const applied = await applyExtensionToCopy(ctx, preview, draftId, row.input);
      if (!applied.ok) failed.push({ id: row.id, words: row.words, message: applied.message });
      continue;
    }
    if (row.kind !== "operation" || !row.operation) continue;
    const result = jsonColumnOr<ChangeResult | null>(row.result, null) ?? {
      output: null,
      made: [],
      writes: [],
    };
    const applied = await applyToCopy(
      ctx,
      preview,
      draftId,
      { operation: row.operation, input: jsonColumnOr(row.input, {}), result },
      ids,
    );
    if (!applied.ok) failed.push({ id: row.id, words: row.words, message: applied.message });
  }
  for (const sample of samples) {
    const [operation, input] = sampleCall(sample);
    await preview.invoke(operation, input, asOnCopy(ctx, draftId)).catch(() => {});
  }
  await makePreviewViewers(preview.database());
  return { filledAt: filled.filledAt, bookmark: filled.bookmark, ids, failed };
}

/** The statements that record a rebuilt copy on the draft. */
export function copyRecorded(
  ctx: HandlerContext,
  draftId: string,
  copy: { filledAt: string; bookmark: string | null; ids: Map<string, string> },
) {
  return ctx.db
    .updateTable("core_build_draft")
    .set({
      copy_state: "filled",
      copy_filled_at: copy.filledAt,
      copy_bookmark: copy.bookmark,
      copy_ids: JSON.stringify(Object.fromEntries(copy.ids)),
    })
    .where("id", "=", draftId);
}

/** The copy's id map the draft holds. */
export function copyIdsOf(draft: { copy_ids?: string | null }): Map<string, string> {
  return new Map(Object.entries(jsonColumnOr<Record<string, string>>(draft.copy_ids, {})));
}

/** The sample rows the draft holds. */
export function samplesOf(draft: { samples?: string | null }): BuildSample[] {
  return jsonColumnOr<BuildSample[]>(draft.samples, []);
}
