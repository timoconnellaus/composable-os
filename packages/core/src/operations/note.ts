// note.open (stage 56, ADR 0830): the text of a note the caller may read, above all a sensitive
// one, which timelines list as a locked row. A person only; every opening is an audit row naming
// the note and no text (`auditReads`, ADR 0643), and no AI actor lists those rows.
//
// note.share and note.unshare (stage 56 step 5, ADR 1730): a person shares one note about one
// Person with that client, who then reads it and its files in their account (me.documents.*),
// and takes it back. Nothing is shared until a person does this; taking it back is immediate.
import { sql } from "kysely";
import { z } from "zod";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { type NoteViewer, noteLevelGuard, noteRights } from "../visibility/index.ts";
import {
  type Activity,
  activitySchema,
  levelOf,
  loadActivity,
  restrictedChange,
} from "./activity.ts";

export const noteOpen = defineOperation({
  name: "note.open",
  description:
    "Open a note to read its text: a sensitive note is listed on timelines without it. Only a " +
    "person who may read the note (its author, admins, and people the business named one by " +
    "one) can open it; anyone else gets not found. Every opening is recorded in the audit log, " +
    "without the text. Read-only.",
  input: z.object({ id: z.string().startsWith("act_").max(64).describe("The note (act_…)") }),
  output: activitySchema,
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  auditReads: true,
  auditSummary: (_output, input) => ({ notes: [input.id] }),
  mcp: { expose: false },
  async handler(input, ctx) {
    const note = await loadActivity(ctx, input.id, { unlock: true });
    if (note?.type !== "note" || (note.private && note.authorUserId !== ctx.user.id)) {
      throw new NotFoundError("activity", input.id);
    }
    return note;
  },
});

const noteId = z.string().startsWith("act_").max(64).describe("The note (act_…)");

const shareOutput = z.object({
  id: z.string(),
  personId: z.string().describe("The person the note is about, who reads it when it is shared"),
  sharedAt: z.string().nullable().describe("Since when it is shared; null when it is not"),
});

/**
 * The note a share or unshare is about, read through the seam as this caller: a live note they
 * may read now, not a private one of someone else's, about exactly one Person. Anything else is
 * the one not-found, so the call tells nobody that a note exists.
 */
async function noteToShare(
  ctx: HandlerContext,
  id: string,
): Promise<{ note: Activity; personId: string }> {
  const note = await loadActivity(ctx, id, { unlock: true });
  if (note?.type !== "note" || (note.private && note.authorUserId !== ctx.user.id)) {
    throw new NotFoundError("activity", id);
  }
  const people = note.links.filter((link) => link.object === "person");
  const [person] = people;
  if (people.length !== 1 || !person) {
    throw new ValidationError(
      "A note is shared with the one person it is about: link it to exactly one person",
      { field: "links", rule: "note_one_person" },
    );
  }
  return { note, personId: person.id };
}

/** Sets or clears the note's share in the caller's batch, and records it by field name only. */
function writeShare(ctx: HandlerContext, note: Activity, sharedAt: string | null): void {
  const level = levelOf(note);
  ctx.write(
    // Planned from the level read above: a note raised to sensitive meanwhile fails the batch.
    noteLevelGuard(note.id, level).compile(ctx.db),
    ctx.db
      .updateTable("core_activity")
      .set({ shared_at: sharedAt, shared_by: sharedAt ? ctx.user.id : null, updated_at: ctx.now })
      .where("id", "=", note.id)
      .where("deleted_at", "is", null),
  );
  if (!sharedAt) {
    // Shared again later, it is new to the client again.
    ctx.write(sql`DELETE FROM core_note_share_seen WHERE activity_id = ${note.id}`.compile(ctx.db));
  }
  const before = { shared: Boolean(note.sharedAt) };
  const after = { shared: Boolean(sharedAt) };
  ctx.recordChange({
    object: "activity",
    id: note.id,
    action: "update",
    ...(restrictedChange([level], before, after) ?? { before, after }),
  });
}

export const noteShare = defineOperation({
  name: "note.share",
  description:
    "Share one note, and its files, with the client it is about: they (and a parent or " +
    "guardian linked to a child) can then read it in their account. The note must be about " +
    "exactly one person. Only a person who may read the note can share it, and a sensitive " +
    "note only someone allowed to read sensitive notes. Nothing is shared until this is " +
    "called; note.unshare takes it back at once.",
  input: z.object({ id: noteId }),
  output: shareOutput,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const { note, personId } = await noteToShare(ctx, input.id);
    if (levelOf(note) === "sensitive" && !noteRights(ctx as NoteViewer)?.sensitive) {
      throw new ForbiddenError(
        "Only someone allowed to read sensitive notes can share a sensitive note with the client",
        { permission: "notes:sensitive", rule: "note_share_sensitive" },
      );
    }
    if (note.sharedAt) return { id: note.id, personId, sharedAt: note.sharedAt };
    writeShare(ctx, note, ctx.now);
    return { id: note.id, personId, sharedAt: ctx.now };
  },
});

export const noteUnshare = defineOperation({
  name: "note.unshare",
  description:
    "Stop sharing a note with the client it is about: from this moment they can no longer " +
    "read it or its files in their account. Anyone who may read the note and write records " +
    "can take it back, its author included.",
  input: z.object({ id: noteId }),
  output: shareOutput,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const { note, personId } = await noteToShare(ctx, input.id);
    if (note.sharedAt) writeShare(ctx, note, null);
    return { id: note.id, personId, sharedAt: null };
  },
});

export const noteOperations = [noteOpen, noteShare, noteUnshare] as const;
