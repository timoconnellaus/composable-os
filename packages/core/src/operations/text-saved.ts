// Saved messages for texts (stage 98 step 4, ADR 1320 decision 15): the business's own starting
// texts, shared by everyone who sends texts, and the ones a product ships (its starters). They are
// saved replies that fit the `text` channel (`core_saved_reply`, migration 1891), written in the
// message writer's form (`{first name}`), and held to two texts long.
//
//   text.saved.list      staff (texts:read)             every saved message, by name
//   text.saved.save      staff (texts:send, a person)   a new one, or one reworded
//   text.saved.remove    staff (texts:send, a person)   one of the business's own; never a starter
//   text.saved.restore   staff (texts:send, a person)   a reworded starter's original, put back
//   text.saved.starter   a product's setup              a starter, made once under its key
//
// People only: a saved message is words the business sends in its name.

import { TEXT_MAX_SEGMENTS } from "@composable-os/sdk";
import { sql } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { MAX_SAVED_REPLY_TITLE } from "../inbox/saved-replies.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { bookingLinkOf, loadRoutineMailSettings } from "../routine-mail/index.ts";
import { fillText, textDetailList, textDetailSchema } from "../texts/send.ts";
import { rowUserId } from "../users.ts";

const TEXT_CHANNELS = JSON.stringify(["text"]);
/** A name stands in at this length when a saved message is counted: longer than most first names. */
const NAME_AT_ITS_LONGEST = "x".repeat(12);

const savedId = z.string().startsWith("svr_").max(64).describe("Saved message id (svr_…)");
const name = z.string().trim().min(1).max(MAX_SAVED_REPLY_TITLE).describe("Its name");
const words = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .describe(
    "The message, plain text. Details: {first name}, {business name}, {my first name}, {booking link}",
  );
const readyWhen = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z][a-z0-9_.]*$/)
  .nullable()
  .describe("The moment a screen starts the box with it, such as visit.running_late");

export const savedTextSchema = z.object({
  id: z.string(),
  name: z.string(),
  words: z.string(),
  starter: z.boolean().describe("The product ships it: it can be reworded, never removed"),
  reworded: z.boolean().describe("A starter whose name or words the business changed"),
  readyWhen: z.string().nullable(),
  version: z.number().int(),
  updatedAt: z.string(),
});
export type SavedText = z.infer<typeof savedTextSchema>;

type Row = {
  id: string;
  title: string;
  body: string;
  starter_key: string | null;
  starter_title: string | null;
  starter_body: string | null;
  ready_when: string | null;
  version: number | string;
  updated_at: string | Date;
};

function saved(ctx: HandlerContext) {
  return ctx.db
    .selectFrom("core_saved_reply")
    .select([
      "id",
      "title",
      "body",
      "starter_key",
      "starter_title",
      "starter_body",
      "ready_when",
      "version",
      "updated_at",
    ])
    .where(sql<boolean>`jsonb_exists(channels, 'text')`)
    .where("archived_at", "is", null);
}

function toSaved(row: Row): SavedText {
  return {
    id: row.id,
    name: row.title,
    words: row.body,
    starter: row.starter_key !== null,
    reworded:
      row.starter_key !== null &&
      (row.title !== row.starter_title || row.body !== row.starter_body),
    readyWhen: row.ready_when,
    version: Number(row.version),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

async function requireSaved(ctx: HandlerContext, id: string): Promise<Row> {
  const row = (await saved(ctx).where("id", "=", id).executeTakeFirst()) as Row | undefined;
  if (!row) throw new NotFoundError("savedMessage", id);
  return row;
}

async function readBack(ctx: HandlerContext, id: string): Promise<SavedText> {
  return toSaved(await requireSaved(ctx, id));
}

/**
 * A saved message is held to the most a text may be, counted with each name at its longest and
 * the business's own name as it is set.
 */
async function assertFits(ctx: HandlerContext, message: string): Promise<void> {
  const settings = await loadRoutineMailSettings(ctx.db);
  const counted = fillText(message, {
    "first name": NAME_AT_ITS_LONGEST,
    "my first name": NAME_AT_ITS_LONGEST,
    "business name": settings.senderName?.trim() || NAME_AT_ITS_LONGEST,
    "booking link": bookingLinkOf(settings) ?? NAME_AT_ITS_LONGEST,
  });
  if (!counted.text) throw new ValidationError("The message is empty", { field: "words" });
  if (counted.segments > TEXT_MAX_SEGMENTS) {
    throw new ValidationError(
      `This is ${counted.segments} texts long. The most is ${TEXT_MAX_SEGMENTS}.`,
      { field: "words", reason: "too_long", texts: counted.segments, most: TEXT_MAX_SEGMENTS },
    );
  }
}

export const textSavedList = defineOperation({
  name: "text.saved.list",
  description:
    "The business's saved messages for texts, by name: its own and the ones its product ships " +
    "(starter: true), each with its words as written (details unfilled) and the moment a screen " +
    "starts with it, if any. People only. Read-only.",
  input: z.object({}).strict(),
  output: z.object({
    items: z.array(savedTextSchema),
    details: z
      .array(textDetailSchema)
      .describe(
        "The details a message may hold, with the business's name and the caller's first name " +
          "for a sample (the person's first name has no value here)",
      ),
  }),
  // A read, so a read permission; the same people hold both (admins and members).
  permission: "texts:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const rows = (await saved(ctx)
      .orderBy(sql`lower(title)`)
      .orderBy("id")
      .limit(500)
      .execute()) as Row[];
    const settings = await loadRoutineMailSettings(ctx.db);
    const values = {
      "business name": settings.senderName?.trim() || null,
      "my first name": ctx.user.name?.trim().split(/\s+/)[0] || null,
      "booking link": bookingLinkOf(settings),
    };
    return {
      items: rows.map(toSaved),
      details: textDetailList(values),
    };
  },
});

export const textSavedSave = defineOperation({
  name: "text.saved.save",
  description:
    "Saves a message for texts, for everyone who sends them: without id a new one, with id that " +
    "one reworded (a starter too). name and words are required; readyWhen is optional (null " +
    "clears it). Refused when it is more than two texts long with each name at its longest. " +
    "People only. Returns the saved message.",
  input: z
    .object({
      id: savedId.optional(),
      name,
      words,
      readyWhen: readyWhen.optional(),
      version: z.number().int().min(0).optional().describe("The version you read"),
    })
    .strict(),
  output: savedTextSchema,
  permission: "texts:send",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  redact: ["words"],
  async handler(input, ctx) {
    await assertFits(ctx, input.words);
    const by = rowUserId(ctx.user);
    if (input.id) {
      const row = await requireSaved(ctx, input.id);
      if (input.version !== undefined && input.version !== Number(row.version)) {
        throw new ConflictError("The saved message changed since you read it. Read it again.", {
          reason: "saved_message_changed",
          version: Number(row.version),
        });
      }
      ctx.write(
        ctx.db
          .updateTable("core_saved_reply")
          .set({
            title: input.name,
            body: input.words,
            ...(input.readyWhen !== undefined ? { ready_when: input.readyWhen } : {}),
            updated_by: by,
            updated_at: ctx.now,
            version: Number(row.version) + 1,
          })
          .where("id", "=", row.id),
      );
      ctx.recordChange({
        object: "savedReply",
        id: row.id,
        action: "update",
        before: { title: row.title },
        after: { title: input.name, bodyChanged: input.words !== row.body },
      });
      return ctx.afterCommit(() => readBack(ctx, row.id));
    }
    const id = newId("savedReply");
    ctx.write(
      ctx.db.insertInto("core_saved_reply").values({
        id,
        title: input.name,
        body: input.words,
        channels: TEXT_CHANNELS,
        owner_id: null,
        slots: "[]",
        ready_when: input.readyWhen ?? null,
        created_by: by,
        updated_by: by,
        created_at: ctx.now,
        updated_at: ctx.now,
        version: 0,
      }),
    );
    ctx.recordChange({
      object: "savedReply",
      id,
      action: "create",
      after: { title: input.name, channels: ["text"], shared: true },
    });
    return ctx.afterCommit(() => readBack(ctx, id));
  },
});

export const textSavedRemove = defineOperation({
  name: "text.saved.remove",
  description:
    "Removes one of the business's own saved messages for texts: it is no longer offered. A " +
    "starter the product ships is refused (reword it, or put its original back). People only.",
  input: z.object({ id: savedId }).strict(),
  output: z.object({ id: z.string() }),
  permission: "texts:send",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await requireSaved(ctx, input.id);
    if (row.starter_key !== null) {
      throw new ConflictError("A starter cannot be removed. You can reword it.", {
        reason: "starter",
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_saved_reply")
        .set({
          archived_at: ctx.now,
          updated_by: rowUserId(ctx.user),
          updated_at: ctx.now,
          version: Number(row.version) + 1,
        })
        .where("id", "=", row.id),
    );
    ctx.recordChange({
      object: "savedReply",
      id: row.id,
      action: "update",
      before: { title: row.title, archived: false },
      after: { title: row.title, archived: true },
    });
    return { id: row.id };
  },
});

export const textSavedRestore = defineOperation({
  name: "text.saved.restore",
  description:
    "Puts a reworded starter's original name and words back. Refused for a message that is not " +
    "a starter. People only. Returns the saved message.",
  input: z.object({ id: savedId }).strict(),
  output: savedTextSchema,
  permission: "texts:send",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await requireSaved(ctx, input.id);
    if (row.starter_key === null || row.starter_title === null || row.starter_body === null) {
      throw new ConflictError("Only a starter has an original to put back.", {
        reason: "not_a_starter",
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_saved_reply")
        .set({
          title: row.starter_title,
          body: row.starter_body,
          updated_by: rowUserId(ctx.user),
          updated_at: ctx.now,
          version: Number(row.version) + 1,
        })
        .where("id", "=", row.id),
    );
    ctx.recordChange({
      object: "savedReply",
      id: row.id,
      action: "update",
      before: { title: row.title },
      after: { title: row.starter_title, restored: true },
    });
    return ctx.afterCommit(() => readBack(ctx, row.id));
  },
});

export const textSavedStarter = defineOperation({
  name: "text.saved.starter",
  description:
    "A saved message the product ships, made once under its key: a second call with the same " +
    "key changes nothing, so the business's own wording is never overwritten. For a product's " +
    "setup. Admins only, people only. Returns its id.",
  input: z
    .object({
      key: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .regex(/^[a-z][a-z0-9_.:-]*$/)
        .describe("Unique for ever, such as jobs:running_late"),
      name,
      words,
      readyWhen: readyWhen.optional(),
    })
    .strict(),
  output: z.object({ id: z.string(), made: z.boolean() }),
  permission: "texts:send",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  redact: ["words"],
  async handler(input, ctx) {
    if (ctx.user.role !== "admin") {
      throw new ConflictError("Only an admin or a product's setup adds a starter.", {
        reason: "admins_only",
      });
    }
    await assertFits(ctx, input.words);
    const there = await ctx.db
      .selectFrom("core_saved_reply")
      .select("id")
      .where("starter_key", "=", input.key)
      .executeTakeFirst();
    if (there) return { id: there.id, made: false };
    const id = newId("savedReply");
    const by = rowUserId(ctx.user);
    ctx.write(
      ctx.db.insertInto("core_saved_reply").values({
        id,
        title: input.name,
        body: input.words,
        channels: TEXT_CHANNELS,
        owner_id: null,
        slots: "[]",
        starter_key: input.key,
        starter_title: input.name,
        starter_body: input.words,
        ready_when: input.readyWhen ?? null,
        created_by: by,
        updated_by: by,
        created_at: ctx.now,
        updated_at: ctx.now,
        version: 0,
      }),
    );
    ctx.recordChange({
      object: "savedReply",
      id,
      action: "create",
      after: { title: input.name, channels: ["text"], shared: true, starter: input.key },
    });
    return { id, made: true };
  },
});

export const textSavedOperations = [
  textSavedList,
  textSavedSave,
  textSavedRemove,
  textSavedRestore,
  textSavedStarter,
] as const;
