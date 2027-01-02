// Accounting sync's operations, settings and mapping (stage 61 step 2). The host sends its own
// money to the books a human admin connected; core speaks one contract and never names a system
// (ADR 0880).
//
//   accounting.settings.get     accounting:manage: the books chosen, the start date, approval, the
//                               settle delay, on or off, the mapping, the connections to choose
//   accounting.settings.update  a human admin (settings:manage): choose the books, the start date,
//                               approval, the settle delay, turn the sync on or off
//   accounting.map.set          accounting:manage, a person: which books account or tax rate one
//                               kind of host money goes to
//   accounting.map.clear        accounting:manage, a person: forget one mapping row
//   accounting.approveDay       accounting:manage, a person: a day's entries go to the books
//                               (step 4, ADR 0882); the fourteenth approved day ends approval
//   accounting.post.retry       accounting:manage, a person: a held entry is tried again
//   accounting.post.skip        accounting:manage, a person: an entry is never sent, with why
//
// Every write is a person's whatever is granted (`actors: ["human"]`): no assistant, MCP client,
// automation or extension changes where the business's money goes in its books. None is open to
// customers or the public (ADR 0402), and none writes an order, a payment or a refund.

import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { CompiledQuery, type Kysely } from "kysely";
import { z } from "zod";
import {
  ACCOUNTING_MAP_KINDS,
  booksChoices,
  DEFAULT_APPROVE_UNTIL,
  loadAccountingSettings,
  loadMapping,
  MAX_APPROVE_UNTIL,
  MAX_SETTLE_DAYS,
  mapKey,
  mapTarget,
  requireBooks,
  requireConnection,
} from "../accounting/settings.ts";
import { rejectOnFacets } from "../approvals/facets.ts";
import { ConflictError, NotFoundError, type OperationError, ValidationError } from "../errors.ts";
import { afterCommit, defineOperation, type HandlerContext } from "../operation.ts";
import { parseLocalDate } from "../time/local.ts";

const localDate = z
  .string()
  .refine((d) => parseLocalDate(d) !== null, "A date as YYYY-MM-DD")
  .describe("A date, YYYY-MM-DD");

const mapKind = z
  .enum(ACCOUNTING_MAP_KINDS)
  .describe(
    "What is mapped: `category` (a kind of sale, by its category key), `tax` (a tax code, to a " +
      "tax rate), `fees` (the payment provider's fees), `clearing` (card money on its way to the " +
      "bank), `bank` (where payouts land), `method` (a recorded-payment kind: transfer, cash, " +
      "cheque, card machine, other), `rounding`, `refunds`, `invoice_default` (an invoice line " +
      "with no category)",
  );

const mappingRow = z.object({
  kind: z.enum(ACCOUNTING_MAP_KINDS),
  hostKey: z.string().nullable(),
  target: z.enum(["account", "tax_rate"]),
  booksRef: z.string(),
  booksName: z.string(),
  setBy: z.string(),
  setAt: z.string(),
});

const settingsShape = z.object({
  books: z
    .object({
      connectionId: z.string(),
      resource: z.string(),
      title: z.string().nullable(),
      status: z.string().nullable(),
    })
    .nullable()
    .describe("The accounting connection and the books on it, or null when none is chosen"),
  startDate: z.string().nullable().describe("Nothing dated before it is ever sent"),
  enabled: z.boolean(),
  approval: z.object({
    approvedDays: z.number().int(),
    approveUntil: z.number().int(),
    automatic: z.boolean().describe("Approval is over: entries go without a person approving"),
  }),
  settleDays: z.number().int(),
  updatedBy: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

export const accountingSettingsGet = defineOperation({
  name: "accounting.settings.get",
  description:
    "The accounting sync's settings: the books chosen (an accounting connection and the books on " +
    "it), the start date (nothing dated before it is sent), whether it is on, approval (how many " +
    "days a person has approved and after how many sending is automatic), the settle delay, the " +
    "mapping (which of the books' accounts and tax rates each kind of sale, tax, fee, payout and " +
    "recorded payment goes to) and the accounting connections an admin may choose. Read-only.",
  input: z.object({}),
  output: settingsShape.extend({
    mapping: z.array(mappingRow),
    choices: z.array(
      z.object({
        connectionId: z.string(),
        vendor: z.string(),
        title: z.string(),
        status: z.string(),
        resources: z.array(z.object({ key: z.string(), url: z.string().nullable() })),
      }),
    ),
  }),
  permission: "accounting:manage",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const settings = await loadAccountingSettings(ctx.db);
    const choices = await booksChoices(ctx.db);
    const mapping = settings.connectionId ? await loadMapping(ctx.db, settings.connectionId) : [];
    const chosen = choices.find((c) => c.connectionId === settings.connectionId);
    return {
      books:
        settings.connectionId && settings.resource
          ? {
              connectionId: settings.connectionId,
              resource: settings.resource,
              title: chosen?.title ?? null,
              status: chosen?.status ?? null,
            }
          : null,
      startDate: settings.startDate,
      enabled: settings.enabled,
      approval: {
        approvedDays: settings.approvedDays,
        approveUntil: settings.approveUntil,
        automatic: settings.automatic,
      },
      settleDays: settings.settleDays,
      updatedBy: settings.updatedBy,
      updatedAt: settings.updatedAt,
      mapping: mapping.map((m) => ({ ...m, target: mapTarget(m.kind) })),
      choices,
    };
  },
});

/**
 * A change of books (ADR 0882). Nothing already in the old books is posted again to the new ones:
 * the old books' entries not sent are skipped, with why, by the admin making the change, and the
 * new books get their own entries from their own start date. Refused while an entry may be on its
 * way to the old books (being sent, or of unknown outcome), and, on one connection, for other books
 * once that connection has entries: references are unique per connection.
 */
async function changeOfBooks(
  ctx: import("../operation.ts").HandlerContext,
  from: string,
  to: string | null,
): Promise<void> {
  const inFlight = await ctx.db
    .selectFrom("core_accounting_post")
    .select("id")
    .where("connection_id", "=", from)
    .where("state", "in", ["sending", "unknown"])
    .limit(1)
    .executeTakeFirst();
  if (inFlight) {
    throw new ConflictError(
      "An entry is on its way to the current books: try again once it is settled (a few minutes)",
      { rule: "accounting_books_in_flight" },
    );
  }
  if (to === from) {
    const any = await ctx.db
      .selectFrom("core_accounting_post")
      .select("id")
      .where("connection_id", "=", from)
      .limit(1)
      .executeTakeFirst();
    if (any) {
      throw new ConflictError(
        "Entries were made for these books: connect the other books as their own connection",
        { rule: "accounting_books_same_connection" },
      );
    }
    return;
  }
  ctx.write(
    ctx.db
      .updateTable("core_accounting_post")
      .set({
        state: "skipped",
        skipped_by: ctx.user.id,
        skipped_at: ctx.now,
        skip_reason: "The books were changed: not sent to the old books",
        next_attempt_at: null,
        updated_at: ctx.now,
      })
      .where("connection_id", "=", from)
      .where("state", "in", ["awaiting_approval", "queued", "retrying", "held"])
      .where("applied_at", "is", null),
  );
}

export const accountingSettingsUpdate = defineOperation({
  name: "accounting.settings.update",
  description:
    "Change the accounting sync's settings (a human admin): choose the books (an accounting " +
    "connection made in Settings → Integrations, and the books bound on it), the start date " +
    "(nothing dated before it is ever sent; fixed once anything was sent), the number of days a " +
    `person approves before sending is automatic (${DEFAULT_APPROVE_UNTIL} to ${MAX_APPROVE_UNTIL}), ` +
    "putting approval back on (`restartApproval`: the count starts again), the settle delay in " +
    "days, and turning it on or off. Turning it on needs the books, an active connection and a " +
    "start date; the books change only while it is off.",
  input: z.object({
    books: z
      .object({
        connectionId: z.string().min(1).max(64),
        resource: z.string().min(1).max(200).describe("The books' resource key on the connection"),
      })
      .nullable()
      .optional()
      .describe("The books; null clears them (only while off)"),
    startDate: localDate.optional(),
    approveUntil: z.number().int().min(DEFAULT_APPROVE_UNTIL).max(MAX_APPROVE_UNTIL).optional(),
    restartApproval: z
      .literal(true)
      .optional()
      .describe(
        "Put approval back on: every day waits for a person again until the count is reached",
      ),
    settleDays: z.number().int().min(1).max(MAX_SETTLE_DAYS).optional(),
    enabled: z.boolean().optional(),
  }),
  output: settingsShape,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const before = await loadAccountingSettings(ctx.db);
    let connectionId = before.connectionId;
    let resource = before.resource;
    let title: string | null = null;
    let status: string | null = null;
    let booksChanged = false;
    if (input.books !== undefined) {
      const same =
        input.books?.connectionId === before.connectionId &&
        input.books?.resource === before.resource;
      if (!same && before.enabled && input.enabled !== false) {
        throw new ConflictError("Turn the sync off before choosing other books", {
          rule: "accounting_books_while_on",
        });
      }
      if (input.books) {
        const books = await requireBooks(ctx.db, input.books.connectionId, input.books.resource);
        connectionId = books.connectionId;
        resource = input.books.resource;
        title = books.title;
        status = books.status;
      } else {
        connectionId = null;
        resource = null;
      }
      booksChanged = !same;
      if (!same && before.connectionId) {
        await changeOfBooks(ctx, before.connectionId, connectionId);
      }
    } else if (connectionId && resource) {
      const books = await requireBooks(ctx.db, connectionId, resource).catch(() => null);
      title = books?.title ?? null;
      status = books?.status ?? null;
    }

    const startDate = input.startDate ?? before.startDate;
    if (input.startDate !== undefined && input.startDate !== before.startDate && connectionId) {
      // Moving it once an entry to these books may be in them (sent, being sent, or its outcome
      // not known) would send days again or leave a gap. The database refuses it too
      // (core_accounting_settings_start), so an entry claimed meanwhile fails this write whole.
      const inBooks = await ctx.db
        .selectFrom("core_accounting_post")
        .select("id")
        .where("connection_id", "=", connectionId)
        .where("state", "in", ["sending", "sent", "unknown"])
        .limit(1)
        .executeTakeFirst();
      if (inBooks) {
        throw new ConflictError(
          "Entries were already sent from the start date, so it no longer changes",
          { rule: "accounting_start_fixed" },
        );
      }
    }

    const enabled = input.enabled ?? before.enabled;
    if (enabled) {
      if (!connectionId || !resource) {
        throw new ValidationError("Choose the books before turning the sync on", {
          field: "books",
          rule: "accounting_no_books",
        });
      }
      if (!startDate) {
        throw new ValidationError("Set the start date before turning the sync on", {
          field: "startDate",
          rule: "accounting_no_start",
        });
      }
      if (!before.enabled && status !== "active") {
        throw new ConflictError(
          "The accounting connection is not active: an admin reconnects it in Settings → Integrations",
          { rule: "accounting_connection_inactive" },
        );
      }
    }

    const approvedDays = input.restartApproval ? 0 : before.approvedDays;
    const approveUntil = input.approveUntil ?? before.approveUntil;
    const settleDays = input.settleDays ?? before.settleDays;
    // Only what this call changes is written over the row, so a count the runner or an approval
    // made since it was read (`approved_days`) is kept. The insert, for a first save, is whole.
    const changes = {
      // Other books: the daily pass starts again from their start date (ADR 0882).
      ...(input.books !== undefined
        ? { connection_id: connectionId, resource, ...(booksChanged ? { daily_date: null } : {}) }
        : {}),
      // A new start: the daily pass starts from it (only before anything was sent, above).
      ...(input.startDate !== undefined
        ? {
            start_date: startDate,
            ...(input.startDate !== before.startDate ? { daily_date: null } : {}),
          }
        : {}),
      // Approval put back on: the count starts again, and the admins are told again when it ends.
      ...(input.restartApproval ? { approved_days: 0, automatic_told_at: null } : {}),
      ...(input.approveUntil !== undefined ? { approve_until: approveUntil } : {}),
      ...(input.settleDays !== undefined ? { settle_days: settleDays } : {}),
      ...(input.enabled !== undefined ? { enabled: enabled ? 1 : 0 } : {}),
      updated_by: ctx.user.id,
      updated_at: ctx.now,
    };
    ctx.write(
      ctx.db
        .insertInto("core_accounting_settings")
        .values({
          id: 1,
          connection_id: connectionId,
          resource,
          start_date: startDate,
          approved_days: approvedDays,
          approve_until: approveUntil,
          settle_days: settleDays,
          enabled: enabled ? 1 : 0,
          updated_by: ctx.user.id,
          updated_at: ctx.now,
        })
        .onConflict((oc) => oc.column("id").doUpdateSet(changes)),
    );
    const audit = (s: {
      connectionId: string | null;
      resource: string | null;
      startDate: string | null;
      approvedDays: number;
      approveUntil: number;
      settleDays: number;
      enabled: boolean;
    }) => ({
      connectionId: s.connectionId,
      resource: s.resource,
      startDate: s.startDate,
      approvedDays: s.approvedDays,
      approveUntil: s.approveUntil,
      settleDays: s.settleDays,
      enabled: s.enabled,
    });
    const after = {
      connectionId,
      resource,
      startDate,
      approvedDays,
      approveUntil,
      settleDays,
      enabled,
    };
    ctx.recordChange({
      object: "accounting_settings",
      id: "accounting",
      action: "update",
      before: audit(before),
      after: audit(after),
    });
    return {
      books: connectionId && resource ? { connectionId, resource, title, status } : null,
      startDate,
      enabled,
      approval: { approvedDays, approveUntil, automatic: approvedDays >= approveUntil },
      settleDays,
      updatedBy: ctx.user.id,
      updatedAt: ctx.now,
    };
  },
});

const mapInput = z.object({
  kind: mapKind,
  hostKey: z
    .string()
    .max(100)
    .nullable()
    .optional()
    .describe("For category, tax and method: the category key, tax code or recorded-payment kind"),
});

export const accountingMapSet = defineOperation({
  name: "accounting.map.set",
  description:
    "Choose which of the books' accounts (or, for a tax code, which tax rate) one kind of host " +
    "money goes to, from the books' own lists: a category of sale, a tax code, the provider's " +
    "fees, the clearing account, the bank account payouts land in, a recorded-payment kind, " +
    "rounding, refunds, or an invoice line with no category. `booksName` is the name the books " +
    "gave it when it was chosen. A change applies only to entries not yet sent; a person only.",
  input: mapInput.extend({
    booksRef: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .describe("The books' own id for the account or rate"),
    booksName: z.string().trim().min(1).max(200).describe("Its name in the books, as read"),
  }),
  output: z.object({ changed: z.boolean(), row: mappingRow }),
  permission: "accounting:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const connectionId = requireConnection(await loadAccountingSettings(ctx.db));
    const hostKey = mapKey(input.kind, input.hostKey);
    const before = await ctx.db
      .selectFrom("core_accounting_map")
      .selectAll()
      .where("connection_id", "=", connectionId)
      .where("kind", "=", input.kind)
      .where("host_key", "=", hostKey)
      .executeTakeFirst();
    const row = {
      kind: input.kind,
      hostKey: hostKey || null,
      target: mapTarget(input.kind),
      booksRef: input.booksRef,
      booksName: input.booksName,
      setBy: ctx.user.id,
      setAt: ctx.now,
    };
    if (before && before.books_ref === input.booksRef && before.books_name === input.booksName) {
      return {
        changed: false,
        row: { ...row, setBy: before.set_by, setAt: before.set_at },
      };
    }
    const values = {
      books_ref: input.booksRef,
      books_name: input.booksName,
      set_by: ctx.user.id,
      set_at: ctx.now,
    };
    ctx.write(
      ctx.db
        .insertInto("core_accounting_map")
        .values({ connection_id: connectionId, kind: input.kind, host_key: hostKey, ...values })
        .onConflict((oc) => oc.columns(["connection_id", "kind", "host_key"]).doUpdateSet(values)),
    );
    // Entries held for a mapping are tried again: the runner resolves every mapping when it sends,
    // so one still missing holds it again, with what is still to map.
    ctx.write(
      ctx.db
        .updateTable("core_accounting_post")
        .set({
          state: "queued",
          error_code: null,
          error_text: null,
          next_attempt_at: null,
          updated_at: ctx.now,
        })
        .where("connection_id", "=", connectionId)
        .where("state", "=", "held")
        .where("error_code", "=", "unmapped"),
    );
    ctx.recordChange({
      object: "accounting_map",
      id: `${input.kind}:${hostKey}`,
      action: before ? "update" : "create",
      before: before ? { booksRef: before.books_ref, booksName: before.books_name } : null,
      after: { connectionId, booksRef: input.booksRef, booksName: input.booksName },
    });
    return { changed: true, row };
  },
});

export const accountingMapClear = defineOperation({
  name: "accounting.map.clear",
  description:
    "Forget which books account or tax rate one kind of host money goes to. Entries not yet " +
    "sent that need it are held until it is mapped again; nothing sent changes. A person only.",
  input: mapInput,
  output: z.object({ cleared: z.boolean() }),
  permission: "accounting:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const connectionId = requireConnection(await loadAccountingSettings(ctx.db));
    const hostKey = mapKey(input.kind, input.hostKey);
    const before = await ctx.db
      .selectFrom("core_accounting_map")
      .selectAll()
      .where("connection_id", "=", connectionId)
      .where("kind", "=", input.kind)
      .where("host_key", "=", hostKey)
      .executeTakeFirst();
    if (!before) throw new NotFoundError("accounting mapping", `${input.kind}:${hostKey}`);
    ctx.write(
      ctx.db
        .deleteFrom("core_accounting_map")
        .where("connection_id", "=", connectionId)
        .where("kind", "=", input.kind)
        .where("host_key", "=", hostKey),
    );
    ctx.recordChange({
      object: "accounting_map",
      id: `${input.kind}:${hostKey}`,
      action: "delete",
      before: { connectionId, booksRef: before.books_ref, booksName: before.books_name },
      after: null,
    });
    return { cleared: true };
  },
});

// --- The outbox (stage 61 step 4, ADR 0882) ----------------------------------------------------

export const accountingApproveDay = defineOperation({
  name: "accounting.approveDay",
  description:
    "Approve one day's entries for the books (a person): while approval is on, each day's " +
    "entries (its summary, transfers, contacts and documents) wait until a person approves the " +
    "whole day; then they are sent. Skip an entry first to leave it out. Each day approved for " +
    "the first time counts towards the days after which entries go on their own; a day nobody " +
    "approved does not count.",
  input: z.object({ day: localDate.describe("The day the entries belong to, YYYY-MM-DD") }),
  output: z.object({
    day: z.string(),
    approved: z.number().int().describe("Entries now queued to send"),
    approvedDays: z.number().int(),
    approveUntil: z.number().int(),
    automatic: z.boolean(),
  }),
  permission: "accounting:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const settings = await loadAccountingSettings(ctx.db);
    const connectionId = requireConnection(settings);
    const waiting = await ctx.db
      .selectFrom("core_accounting_post")
      .select(["id", "amount"])
      .where("connection_id", "=", connectionId)
      .where("belongs_date", "=", input.day)
      .where("state", "=", "awaiting_approval")
      .limit(1000)
      .execute();
    if (!waiting.length) {
      throw new ConflictError("Nothing on that day waits for approval", {
        rule: "accounting_nothing_to_approve",
      });
    }
    const counted = await ctx.db
      .selectFrom("core_accounting_post")
      .select("id")
      .where("connection_id", "=", connectionId)
      .where("belongs_date", "=", input.day)
      .where("approved_at", "is not", null)
      .limit(1)
      .executeTakeFirst();
    // Counted the first time the day is approved, decided in the same batch as the approval, so
    // two people approving the day at once count it once.
    ctx.write(
      ctx.db
        .updateTable("core_accounting_settings")
        .set((eb) => ({ approved_days: eb("approved_days", "+", 1) }))
        .where("id", "=", 1)
        .where("connection_id", "=", connectionId)
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom("core_accounting_post")
                .select("id")
                .where("connection_id", "=", connectionId)
                .where("belongs_date", "=", input.day)
                .where("approved_at", "is not", null),
            ),
          ),
        ),
    );
    ctx.write(
      ctx.db
        .updateTable("core_accounting_post")
        .set({
          state: "queued",
          approved_by: ctx.user.id,
          approved_at: ctx.now,
          next_attempt_at: null,
          updated_at: ctx.now,
        })
        .where("connection_id", "=", connectionId)
        .where("belongs_date", "=", input.day)
        .where("state", "=", "awaiting_approval"),
    );
    const approvedDays = settings.approvedDays + (counted ? 0 : 1);
    ctx.recordChange({
      object: "accounting_day",
      id: input.day,
      action: "update",
      before: { state: "awaiting_approval", entries: waiting.length },
      after: {
        state: "approved",
        entries: waiting.length,
        amount: waiting.reduce((sum, p) => sum + p.amount, 0),
        approvedDays,
      },
    });
    return {
      day: input.day,
      approved: waiting.length,
      approvedDays,
      approveUntil: settings.approveUntil,
      automatic: approvedDays >= settings.approveUntil,
    };
  },
});

const postId = z.string().min(1).max(64).describe("The entry's id");

async function loadPost(db: Kysely<CoreDatabase>, id: string) {
  const post = await db
    .selectFrom("core_accounting_post")
    .select([
      "id",
      "state",
      "reference",
      "amount",
      "error_code",
      "belongs_date",
      "applied_at",
      "pending_action_id",
    ])
    .where("id", "=", id)
    .executeTakeFirst();
  if (!post) throw new NotFoundError("accounting entry", id);
  return post;
}

/**
 * Fails the whole batch, its audit row included, when the move it checks did not land: the runner
 * claimed or settled the entry between the read and the write (an insert over the entry's own id,
 * which the outbox's insert trigger refuses). So a raced retry or skip never says it happened.
 */
function landed(
  id: string,
  state: string,
  now: string,
  reason: string | null = null,
): CompiledQuery {
  return CompiledQuery.raw(
    `INSERT INTO core_accounting_post (id) SELECT ?1 WHERE NOT EXISTS (
       SELECT 1 FROM core_accounting_post WHERE id = ?1 AND state = ?2 AND updated_at = ?3
         AND (CAST(?4 AS text) IS NULL OR skip_reason = ?4))`,
    [id, state, now, reason],
  );
}

/** What a raced retry or skip answers: the entry moved meanwhile, and nothing was changed. */
async function moved(error: OperationError, input: { id: string }, ctx: HandlerContext) {
  if ((error.details as { rule?: unknown } | undefined)?.rule !== "accounting_post_fixed") {
    return null;
  }
  const now = await loadPost(ctx.db, input.id).catch(() => null);
  return new ConflictError(
    `The entry moved to ${now?.state ?? "another state"} while you acted: nothing was changed`,
    { rule: "accounting_post_moved" },
  );
}

/** A pending action in Approvals, by id. */
async function pendingAction(db: Kysely<CoreDatabase>, id: string | null) {
  if (!id) return null;
  return (
    (await db
      .selectFrom("core_pending_action")
      .select(["id", "status", "connection_id", "facet_key", "gk_action"])
      .where("id", "=", id)
      .executeTakeFirst()) ?? null
  );
}

export const accountingPostRetry = defineOperation({
  name: "accounting.post.retry",
  description:
    "Try a held entry again, or one waiting to retry, now (a person), once what held it is put " +
    "right (a contact, an account in the books, a refusal). An entry already in the books whose " +
    "reference was not found is looked up again, never sent again; any other is looked up by its " +
    "reference before anything is written, so it is never in the books twice. One waiting in " +
    "Approvals is decided there. An entry before the start date is never sent.",
  input: z.object({ id: postId }),
  output: z.object({ id: z.string(), state: z.enum(["queued", "unknown"]) }),
  permission: "accounting:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  explainFailure: moved,
  async handler(input, ctx) {
    const post = await loadPost(ctx.db, input.id);
    if (post.state !== "held" && post.state !== "retrying") {
      throw new ConflictError(`Only a held entry is tried again; this one is ${post.state}`, {
        rule: "accounting_not_held",
      });
    }
    if (post.error_code === "before_start") {
      // Retryable once the start date is moved earlier than its day (before anything was sent).
      const { startDate } = await loadAccountingSettings(ctx.db);
      if (!startDate || post.belongs_date < startDate) {
        throw new ConflictError("Its day is before the start date: it is never sent", {
          rule: "accounting_not_held",
        });
      }
    }
    if (post.error_code === "pending_review") {
      const action = await pendingAction(ctx.db, post.pending_action_id);
      if (action?.status === "pending") {
        throw new ConflictError(
          "It waits in Approvals: approve or reject it there, and the books' answer is recorded",
          { rule: "accounting_in_approvals" },
        );
      }
    }
    // In the books (the host knew it was applied): looked up again, never sent again.
    const state: "unknown" | "queued" = post.applied_at ? "unknown" : "queued";
    ctx.write(
      ctx.db
        .updateTable("core_accounting_post")
        .set({
          state,
          attempts: post.applied_at ? undefined : 0,
          lookups: 0,
          unknowns: 0,
          next_attempt_at: null,
          error_code: post.applied_at ? "applied" : null,
          error_text: post.applied_at ? "A person asked to look it up again" : null,
          pending_action_id: null,
          updated_at: ctx.now,
        })
        .where("id", "=", post.id)
        .where("state", "=", post.state),
      landed(post.id, state, ctx.now),
    );
    ctx.recordChange({
      object: "accounting_post",
      id: post.id,
      action: "update",
      before: { state: post.state, reference: post.reference, error: post.error_code },
      after: { state, reference: post.reference },
    });
    return { id: post.id, state };
  },
});

/** The states a person may skip from: never one that may be in the books. */
const SKIPPABLE = ["awaiting_approval", "queued", "retrying", "held"] as const;

export const accountingPostSkip = defineOperation({
  name: "accounting.post.skip",
  description:
    "Leave one entry out of the books for good (a person), with why: one waiting for approval, " +
    "queued, held or waiting to retry. Never one being sent, sent, in the books, or whose " +
    "outcome is not yet known. One waiting in Approvals is turned down there with it. Its money " +
    "is listed on the log as not in the books; an entry that depends on it is held.",
  input: z.object({
    id: postId,
    reason: z.string().trim().min(1).max(500).describe("Why it is left out"),
  }),
  output: z.object({ id: z.string(), state: z.literal("skipped") }),
  permission: "accounting:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  explainFailure: moved,
  async handler(input, ctx) {
    const post = await loadPost(ctx.db, input.id);
    if (!(SKIPPABLE as readonly string[]).includes(post.state) || post.applied_at) {
      throw new ConflictError(
        post.applied_at
          ? "This entry is in the books: it is never skipped"
          : `This entry is ${post.state}: only one not sent and not being sent is skipped`,
        { rule: "accounting_not_skippable" },
      );
    }
    ctx.write(
      ctx.db
        .updateTable("core_accounting_post")
        .set({
          state: "skipped",
          skipped_by: ctx.user.id,
          skipped_at: ctx.now,
          skip_reason: input.reason,
          next_attempt_at: null,
          updated_at: ctx.now,
        })
        .where("id", "=", post.id)
        .where("state", "=", post.state),
      landed(post.id, "skipped", ctx.now, input.reason),
    );
    // Waiting in Approvals: turned down with it, so nothing approvable is left behind.
    const action = await pendingAction(ctx.db, post.pending_action_id);
    const rejecting = action?.status === "pending" ? action : null;
    if (rejecting) {
      ctx.write(
        ctx.db
          .updateTable("core_pending_action")
          .set({
            status: "rejected",
            status_reason: `Skipped in the accounting outbox by ${ctx.user.name}: ${input.reason}`,
            decided_by: ctx.user.id,
            decided_at: ctx.now,
            decided_via: "tap",
          })
          .where("id", "=", rejecting.id)
          .where("status", "=", "pending"),
      );
    }
    ctx.recordChange({
      object: "accounting_post",
      id: post.id,
      action: "update",
      before: { state: post.state, reference: post.reference, amount: post.amount },
      after: {
        state: "skipped",
        reference: post.reference,
        reason: input.reason,
        ...(rejecting ? { rejectedAction: rejecting.id } : {}),
      },
    });
    const output = { id: post.id, state: "skipped" as const };
    if (!rejecting) return output;
    const integrations = ctx.integrations;
    return afterCommit(async () => {
      await rejectOnFacets(integrations, [rejecting]);
      return output;
    });
  },
});

const matchCandidate = z.object({
  ref: z.string().describe("The contact's ref in the books"),
  name: z.string(),
  email: z.string().nullable(),
  taxNumber: z.string().nullable(),
  archived: z.boolean().describe("Archived in the books: chosen only by a person"),
});

export const accountingContactsPending = defineOperation({
  name: "accounting.contacts.pending",
  description:
    "The customers whose contact in the books a person must choose: each has contacts in the " +
    "books that may be the same customer (the same email on several, or only a name alike). " +
    "Their invoices wait until one is chosen or a new contact is asked for. Candidates carry " +
    "the books' own name, email and tax number.",
  input: z.object({}),
  output: z.object({
    matches: z.array(
      z.object({
        id: z.string(),
        object: z.enum(["person", "organisation"]),
        objectId: z.string(),
        name: z.string().describe("The customer's name as the invoice bills it"),
        candidates: z.array(matchCandidate),
        createdAt: z.string(),
      }),
    ),
  }),
  permission: "accounting:manage",
  risk: "read",
  mcp: { expose: false },
  async handler(_input, ctx) {
    const { connectionId } = await loadAccountingSettings(ctx.db);
    if (!connectionId) return { matches: [] };
    const rows = await ctx.db
      .selectFrom("core_accounting_match as m")
      .leftJoin("core_accounting_post as p", "p.id", "m.post_id")
      .select(["m.id", "m.object", "m.object_id", "m.candidates", "m.created_at", "p.detail"])
      .where("m.connection_id", "=", connectionId)
      .where("m.state", "=", "open")
      .where("m.reason", "=", "unsure")
      .orderBy("m.created_at")
      .limit(100)
      .execute();
    return {
      matches: rows.map((row) => {
        const detail = (row.detail === null ? {} : jsonColumn(row.detail)) as { name?: unknown };
        return {
          id: row.id,
          object: row.object as "person" | "organisation",
          objectId: row.object_id,
          name: typeof detail.name === "string" ? detail.name : "",
          candidates: z.array(matchCandidate).parse(jsonColumn(row.candidates)),
          createdAt: String(row.created_at),
        };
      }),
    };
  },
});

export const accountingContactMatch = defineOperation({
  name: "accounting.contact.match",
  description:
    "Decide which contact in the books a customer is (a person): one of the candidates listed " +
    "by accounting.contacts.pending, or a new contact. The customer's invoices then go under " +
    "it. A chosen contact takes the customer's name, email, address and tax number from here. " +
    "Nothing is merged or deleted in the books.",
  input: z.object({
    id: z.string().min(1).max(64).describe("The match's id"),
    choice: z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("link"), ref: z.string().min(1).max(200) }),
        z.object({ kind: z.literal("create") }),
      ])
      .describe("Link one of the candidates by its ref, or create a new contact"),
  }),
  output: z.object({ id: z.string(), state: z.enum(["linked", "created"]) }),
  permission: "accounting:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const match = await ctx.db
      .selectFrom("core_accounting_match")
      .select(["id", "state", "candidates", "post_id", "object", "object_id"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!match) throw new NotFoundError("accounting match", input.id);
    if (match.state !== "open") {
      throw new ConflictError("This customer's contact was already chosen", {
        rule: "accounting_match_decided",
      });
    }
    const chosen = input.choice.kind === "link" ? input.choice.ref : null;
    if (chosen !== null) {
      const candidates = z.array(matchCandidate).parse(jsonColumn(match.candidates));
      if (!candidates.some((candidate) => candidate.ref === chosen)) {
        throw new ValidationError("Choose one of the contacts listed for this customer", {
          field: "choice.ref",
          rule: "accounting_match_candidate",
        });
      }
    }
    const state = chosen === null ? ("created" as const) : ("linked" as const);
    ctx.write(
      ctx.db
        .updateTable("core_accounting_match")
        .set({ state, chosen_ref: chosen, decided_by: ctx.user.id, decided_at: ctx.now })
        .where("id", "=", match.id)
        .where("state", "=", "open"),
    );
    if (match.post_id) {
      // Its contact entry goes on the next run; the invoices waiting for it follow.
      ctx.write(
        ctx.db
          .updateTable("core_accounting_post")
          .set({
            state: "queued",
            attempts: 0,
            next_attempt_at: null,
            error_code: null,
            error_text: null,
            updated_at: ctx.now,
          })
          .where("id", "=", match.post_id)
          .where("state", "=", "held")
          .where("error_code", "=", "contact_match"),
        CompiledQuery.raw(
          `UPDATE core_accounting_post SET state = 'queued', next_attempt_at = NULL,
             error_code = NULL, error_text = NULL, updated_at = ?2
           WHERE depends_on = ?1 AND state = 'held' AND error_code = 'waits_for'`,
          [match.post_id, ctx.now],
        ),
      );
    }
    ctx.recordChange({
      object: "accounting_match",
      id: match.id,
      action: "update",
      before: { state: "open", object: match.object, objectId: match.object_id },
      after: { state, ...(chosen ? { booksRef: chosen } : {}) },
    });
    return { id: match.id, state };
  },
});

export const accountingVoidRequest = defineOperation({
  name: "accounting.void.request",
  description:
    "Ask for an invoice or a credit note the host sent to be voided in the books (a person), " +
    "with why. Nothing is voided by this: the void waits in Approvals for a human admin, " +
    "whatever the approval settings. Only a document the host posted can be voided, and only " +
    "while no money is recorded against it in the books. Nothing is deleted, and the invoice " +
    "here is not changed.",
  input: z.object({
    id: postId,
    reason: z.string().trim().min(1).max(500).describe("Why it is voided, shown to the approver"),
  }),
  output: z.object({
    id: z.string(),
    waiting: z.boolean().describe("The void waits in Approvals for a person"),
  }),
  permission: "accounting:manage",
  risk: "outbound",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const post = await ctx.db
      .selectFrom("core_accounting_post")
      .select(["id", "kind", "state", "reference", "books_ref", "connection_id"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!post) throw new NotFoundError("accounting entry", input.id);
    if (
      (post.kind !== "invoice" && post.kind !== "credit_note") ||
      post.state !== "sent" ||
      !post.books_ref
    ) {
      throw new ConflictError("Only an invoice or a credit note that is in the books is voided", {
        rule: "accounting_void_not_sent",
      });
    }
    const settings = await loadAccountingSettings(ctx.db);
    const call = ctx.integrations?.callAsHost?.bind(ctx.integrations);
    if (!call || !settings.resource || settings.connectionId !== post.connection_id) {
      throw new ConflictError("These books are not the ones connected now", {
        rule: "accounting_void_other_books",
      });
    }
    ctx.recordChange({
      object: "accounting_post",
      id: post.id,
      action: "update",
      before: { reference: post.reference, booksRef: post.books_ref },
      after: { voidRequested: true, reason: input.reason },
    });
    const connectionId = post.connection_id;
    const resource = settings.resource;
    const output = { id: post.id };
    return afterCommit(async () => {
      const result = await call({
        connectionId,
        resource,
        method: "voidDocument",
        args: [{ reference: post.reference, ref: post.books_ref, reason: input.reason }],
        purpose: "accounting",
      });
      return { ...output, waiting: result.pending.length > 0 };
    });
  },
});

const readbackRow = z.object({
  id: z.string(),
  invoiceId: z.string(),
  paidOn: z.string().describe("The day the books show (YYYY-MM-DD)"),
  amount: z.number().int().describe("In the currency's minor unit (cents)"),
  booksRef: z.string().describe("The payment's own reference in the books"),
  state: z.enum(["open", "recorded", "dismissed"]),
});

export const accountingPaidInBooksList = defineOperation({
  name: "accounting.paidInBooks.list",
  description:
    "The payments the books show on invoices sent from here that nobody recorded here: for each, " +
    "the invoice, the day, the amount and the books' reference. Read twice a day. Nothing is " +
    "marked paid by this: a person records each on its invoice, or dismisses it. Pass an invoice " +
    "to see only its own.",
  input: z.object({
    invoiceId: z.string().min(1).max(64).optional(),
    state: z.enum(["open", "recorded", "dismissed"]).default("open"),
  }),
  output: z.object({ payments: z.array(readbackRow) }),
  permission: "invoices:payments",
  risk: "read",
  async handler(input, ctx) {
    let query = ctx.db
      .selectFrom("core_accounting_readback")
      .select(["id", "invoice_id", "paid_on", "amount", "books_ref", "state"])
      .where("state", "=", input.state)
      .orderBy("paid_on", "desc")
      .orderBy("id")
      .limit(200);
    if (input.invoiceId) query = query.where("invoice_id", "=", input.invoiceId);
    const rows = await query.execute();
    return {
      payments: rows.map((row) => ({
        id: row.id,
        invoiceId: row.invoice_id,
        paidOn: String(row.paid_on).slice(0, 10),
        amount: Number(row.amount),
        booksRef: row.books_ref,
        state: row.state,
      })),
    };
  },
});

export const accountingPaidInBooksResolve = defineOperation({
  name: "accounting.paidInBooks.resolve",
  description:
    "Decide a payment the books show that nobody recorded here (a person). Either name the " +
    "payment you have just recorded on the invoice for it (invoice.recordPayment, the same " +
    "amount): the two are linked and that payment is not sent to the books a second time. Or " +
    "dismiss it with why, when the books are wrong. Refused once the payment recorded here has " +
    "already gone to the books.",
  input: z.object({
    id: z.string().min(1).max(64).describe("The id from accounting.paidInBooks.list"),
    choice: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("recorded"),
        paymentId: z.string().min(1).max(64).describe("The payment recorded on the invoice"),
      }),
      z.object({ kind: z.literal("dismiss"), reason: z.string().trim().min(1).max(500) }),
    ]),
  }),
  output: z.object({ id: z.string(), state: z.enum(["recorded", "dismissed"]) }),
  permission: "invoices:payments",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_accounting_readback")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("payment in the books", input.id);
    if (row.state !== "open") {
      throw new ConflictError("This one is already decided", {
        rule: "accounting_readback_decided",
      });
    }
    const decided = { decided_by: ctx.user.id, decided_at: ctx.now };
    if (input.choice.kind === "dismiss") {
      ctx.write(
        ctx.db
          .updateTable("core_accounting_readback")
          .set({ state: "dismissed", reason: input.choice.reason, ...decided })
          .where("id", "=", row.id)
          .where("state", "=", "open"),
      );
    } else {
      const event = await ctx.db
        .selectFrom("core_invoice_event")
        .select(["seq", "amount"])
        .where("document_kind", "=", "invoice")
        .where("document_id", "=", row.invoice_id)
        .where("event", "=", "payment_applied")
        .where("payment_id", "=", input.choice.paymentId)
        .executeTakeFirst();
      if (!event || Number(event.amount) !== Number(row.amount)) {
        throw new ConflictError("Record a payment of the same amount on this invoice first", {
          rule: "accounting_readback_no_payment",
        });
      }
      // The payment recorded here is the one the books already hold: it is counted against the
      // invoice's entry, so the runner never queues it. Already queued and not yet sent: skipped.
      const seq = String(event.seq);
      const counted = await ctx.db
        .selectFrom("core_accounting_item as i")
        .innerJoin("core_accounting_post as p", "p.id", "i.post_id")
        .select(["p.id", "p.state", "p.kind"])
        .where("i.source_kind", "=", "invoice_event")
        .where("i.source_id", "=", seq)
        .executeTakeFirst();
      if (!counted) {
        ctx.write(
          ctx.db.insertInto("core_accounting_item").values({
            source_kind: "invoice_event",
            source_id: seq,
            post_id: row.post_id,
            belongs_date: String(row.paid_on).slice(0, 10),
            amount: Number(row.amount),
            created_at: ctx.now,
          }),
        );
      } else if (["queued", "held", "awaiting_approval", "retrying"].includes(counted.state)) {
        ctx.write(
          ctx.db
            .updateTable("core_accounting_post")
            .set({
              state: "skipped",
              skipped_by: ctx.user.id,
              skipped_at: ctx.now,
              skip_reason: "Paid in the books: the books already hold this payment",
              updated_at: ctx.now,
            })
            .where("id", "=", counted.id)
            .where("state", "=", counted.state),
        );
      } else {
        throw new ConflictError("That payment has already gone to the books", {
          rule: "accounting_readback_sent",
        });
      }
      ctx.write(
        ctx.db
          .updateTable("core_accounting_readback")
          .set({ state: "recorded", payment_id: input.choice.paymentId, ...decided })
          .where("id", "=", row.id)
          .where("state", "=", "open"),
      );
    }
    const state = input.choice.kind === "dismiss" ? ("dismissed" as const) : ("recorded" as const);
    ctx.recordChange({
      object: "accounting_readback",
      id: row.id,
      action: "update",
      before: { state: "open" },
      after: { state, invoiceId: row.invoice_id, amount: Number(row.amount) },
    });
    return { id: row.id, state };
  },
});

const logState = z.enum([
  "awaiting_approval",
  "queued",
  "sending",
  "sent",
  "retrying",
  "held",
  "unknown",
  "skipped",
]);

const logEntry = z.object({
  id: z.string(),
  kind: z.string().describe("summary, transfer, contact, invoice, credit_note, payment, refund"),
  reference: z.string().describe("The reference the entry carries in the books"),
  day: z.string().describe("The day it is dated in the books (YYYY-MM-DD)"),
  amount: z.number().int().describe("In the currency's minor unit (cents)"),
  state: logState,
  problem: z
    .object({ code: z.string().nullable(), text: z.string().nullable() })
    .nullable()
    .describe("Why it waits, when it does"),
  booksRef: z.string().nullable().describe("The books' own record, once sent"),
  sentAt: z.string().nullable(),
  skipReason: z.string().nullable(),
  lines: z.array(z.unknown()).describe("Exactly what was sent, or will be"),
});

export const accountingLog = defineOperation({
  name: "accounting.log",
  description:
    "What was sent to the books and what waits: one entry per daily summary, payout, customer, " +
    "invoice, payment, credit note and refund, newest day first, with its state, the books' " +
    "record once sent, why it waits when it does, and its lines exactly as sent. Filter by state " +
    "or by day. Reads only this business's own record; the books are not called.",
  input: z.object({
    state: logState.optional(),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("First day (YYYY-MM-DD)"),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Last day (YYYY-MM-DD)"),
    limit: z.number().int().min(1).max(200).default(50),
    offset: z.number().int().min(0).max(100_000).default(0),
  }),
  output: z.object({ entries: z.array(logEntry), more: z.boolean() }),
  permission: "accounting:manage",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const settings = await loadAccountingSettings(ctx.db);
    if (!settings.connectionId) return { entries: [], more: false };
    let query = ctx.db
      .selectFrom("core_accounting_post")
      .select([
        "id",
        "kind",
        "reference",
        "carries_date",
        "amount",
        "state",
        "error_code",
        "error_text",
        "books_ref",
        "sent_at",
        "skip_reason",
        "lines",
      ])
      .where("connection_id", "=", settings.connectionId)
      .orderBy("carries_date", "desc")
      .orderBy("created_at", "desc")
      .orderBy("id")
      .limit(input.limit + 1)
      .offset(input.offset);
    if (input.state) query = query.where("state", "=", input.state);
    if (input.from) query = query.where("carries_date", ">=", input.from);
    if (input.to) query = query.where("carries_date", "<=", input.to);
    const rows = await query.execute();
    const instant = (value: unknown) =>
      value === null || value === undefined ? null : new Date(value as string).toISOString();
    return {
      entries: rows.slice(0, input.limit).map((row) => {
        const lines = jsonColumn(row.lines);
        return {
          id: row.id,
          kind: row.kind,
          reference: row.reference,
          day: String(row.carries_date).slice(0, 10),
          amount: Number(row.amount),
          state: row.state,
          problem:
            row.state === "sent" || row.state === "skipped" || (!row.error_code && !row.error_text)
              ? null
              : { code: row.error_code ?? null, text: row.error_text ?? null },
          booksRef: row.books_ref ?? null,
          sentAt: instant(row.sent_at),
          skipReason: row.skip_reason ?? null,
          lines: Array.isArray(lines) ? lines : [],
        };
      }),
      more: rows.length > input.limit,
    };
  },
});

export const accountingIssues = defineOperation({
  name: "accounting.issues",
  description:
    "What needs a person before the books are right, as counts: entries held (by reason), " +
    "entries waiting for a day to be approved, entries whose outcome is unknown, customers " +
    "waiting to be matched to a contact, and payments the books show that nobody recorded " +
    "here. Reads only this business's own record; the books are not called.",
  input: z.object({}),
  output: z.object({
    held: z.array(z.object({ code: z.string().nullable(), count: z.number().int() })),
    awaitingApproval: z.number().int(),
    unknown: z.number().int(),
    contactsToMatch: z.number().int(),
    paidInBooks: z.number().int(),
  }),
  permission: "accounting:manage",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const settings = await loadAccountingSettings(ctx.db);
    const none = { held: [], awaitingApproval: 0, unknown: 0, contactsToMatch: 0, paidInBooks: 0 };
    if (!settings.connectionId) return none;
    const connectionId = settings.connectionId;
    const posts = await ctx.db
      .selectFrom("core_accounting_post")
      .select(["state", "error_code"])
      .select((eb) => eb.fn.countAll<number>().as("count"))
      .where("connection_id", "=", connectionId)
      .where("state", "in", ["held", "awaiting_approval", "unknown"])
      .groupBy(["state", "error_code"])
      .execute();
    const count = async (table: "core_accounting_match" | "core_accounting_readback") =>
      Number(
        (
          await ctx.db
            .selectFrom(table)
            .select((eb) => eb.fn.countAll<number>().as("count"))
            .where("connection_id", "=", connectionId)
            .where("state", "=", "open")
            .executeTakeFirst()
        )?.count ?? 0,
      );
    const total = (state: string) =>
      posts.filter((p) => p.state === state).reduce((sum, p) => sum + Number(p.count), 0);
    return {
      held: posts
        .filter((p) => p.state === "held")
        .map((p) => ({ code: p.error_code ?? null, count: Number(p.count) })),
      awaitingApproval: total("awaiting_approval"),
      unknown: total("unknown"),
      contactsToMatch: await count("core_accounting_match"),
      paidInBooks: await count("core_accounting_readback"),
    };
  },
});

export const accountingOptions = defineOperation({
  name: "accounting.options",
  description:
    "The books' own lists, read live from the connected books: their name, currency and lock " +
    "date, their accounts and their tax rates, for choosing where each kind of money goes. " +
    "Nothing is written. Fails when no books are connected or they cannot be reached.",
  input: z.object({}),
  output: z.object({
    books: z.unknown().describe("Name, base currency and lock date, as the books give them"),
    accounts: z.array(z.unknown()),
    taxRates: z.array(z.unknown()),
  }),
  permission: "accounting:manage",
  risk: "read",
  async handler(_input, ctx) {
    const settings = await loadAccountingSettings(ctx.db);
    const call = ctx.integrations?.callAsHost?.bind(ctx.integrations);
    if (!call || !settings.connectionId || !settings.resource) {
      throw new ConflictError("No books are connected", { rule: "accounting_no_books" });
    }
    const { connectionId, resource } = settings;
    const ask = async (method: string) => {
      const result = await call({
        connectionId,
        resource,
        method,
        args: [],
        purpose: "accounting",
      });
      if ((result.failed?.length ?? 0) > 0 || (result.denied?.length ?? 0) > 0) {
        throw new ConflictError("The books could not be read just now", {
          rule: "accounting_books_unreachable",
        });
      }
      return result.value;
    };
    const [books, accounts, taxRates] = [
      await ask("describeBooks"),
      await ask("listAccounts"),
      await ask("listTaxRates"),
    ];
    return {
      books: books ?? null,
      accounts: Array.isArray(accounts) ? accounts : [],
      taxRates: Array.isArray(taxRates) ? taxRates : [],
    };
  },
});

export const accountingOperations = [
  accountingSettingsGet,
  accountingSettingsUpdate,
  accountingMapSet,
  accountingMapClear,
  accountingApproveDay,
  accountingPostRetry,
  accountingPostSkip,
  accountingContactsPending,
  accountingContactMatch,
  accountingVoidRequest,
  accountingPaidInBooksList,
  accountingPaidInBooksResolve,
  accountingLog,
  accountingIssues,
  accountingOptions,
] as const;
