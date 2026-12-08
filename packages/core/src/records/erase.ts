// GDPR erase (ADR 0019): hard-delete records now and redact the personal data the audit log holds
// about them through the sanctioned path (markers in core_audit_redactions; migration 0008).
import { type CoreDatabase, jsonColumn, onPostgres, typed } from "@composable-os/db";
import { type Kysely, type SqlBool, sql } from "kysely";
import { z } from "zod";
import { scrubErasedCopies } from "../agreements/copy.ts";
import { type AgreementsErased, queueEraseAgreements } from "../agreements/people.ts";
import { enqueueEmbeddings } from "../ai/embedding.ts";
import { deleteSummariesStatement } from "../ai/summaries.ts";
import { queueEraseAllowances } from "../allowance/people.ts";
import { queueScrubAgentJobs } from "../assistant/agent-jobs.ts";
import { queueScrubConversations } from "../assistant/erase.ts";
import { queueEraseMemory } from "../assistant/memory.ts";
import { queueEraseRoutines } from "../assistant/routines.ts";
import { emailRef } from "../assistant/scrub.ts";
import { queueEraseBuild } from "../build/erase.ts";
import { queueEraseFinance } from "../finance/erase.ts";
import { conversationsOf, eraseConversationStatements } from "../inbox/index.ts";
import { eraseJourneyStatements } from "../journeys/entries.ts";
import { queueEraseMeasures } from "../journeys/measures.ts";
import { queueEraseSignals } from "../journeys/signals.ts";
import type { HandlerContext } from "../operation.ts";
import { type OutsideErased, outsideOf, queueEraseOutside } from "../outside/erase.ts";
import { queueErasePersonCodes } from "../people-codes/people.ts";
import { chunk, jsonList } from "./common.ts";
import { drainAllBlobDeletions, writeEraseLog } from "./erase-log.ts";
import {
  customerAddresses,
  jsonText,
  queueEraseCustomers,
  queueEraseExtensions,
  queueEraseOrders,
  queueEraseRuns,
  queueEraseSync,
} from "./erase-stores.ts";
import {
  addressesHeldByOthers,
  ERASED,
  MIN_TERM_LENGTH,
  mentionsSql,
  scrubJson,
  subjectMatcher,
} from "./erase-subject.ts";
import { deleteFilesOfNotes } from "./files.ts";
import { findOwnedActivitiesAndTasks } from "./links.ts";

export interface EraseRequest {
  object: "person" | "organisation";
  /** The record the caller asked to erase; markers name it. */
  recordId: string;
  /** It plus any records merged into it (all hard-deleted). */
  recordIds: readonly string[];
  /**
   * Extra strings that identify the subject in audit content (emails, phone numbers), matched
   * case-insensitively. Short strings are ignored so that redaction stays targeted.
   */
  terms: readonly string[];
  /**
   * The subject's names (a person's display, given and family names; an organisation's name).
   * Used only in assistant conversations that referenced the subject, where a name in free text
   * is about them (ADR 0019 amendment, 2026-11-05).
   */
  names?: readonly string[];
  /** A person's email addresses, current and former, for the erased-address list. */
  addresses?: readonly string[];
}

export interface EraseCounts {
  activities: number;
  tasks: number;
  /** Assistant conversations that referenced the subject and were scrubbed. */
  conversations: number;
  /** Suggested contacts removed (people). */
  suggestions: number;
  /** Extension rows deleted or scrubbed. */
  extensionRows: number;
  /** Automation runs redacted. */
  runs: number;
  /** Notifications deleted. */
  notifications: number;
  /** Assistant memory lines that named the subject, deleted. */
  memoryLines: number;
  /** Open erase requests closed (and deleted with the person's customer account). */
  eraseRequests: number;
  /** A person's agreements: what is kept, until when, and what went (ADR 0646). */
  agreements: AgreementsErased | null;
  /** A person's copy from the booking system, removed and suppressed (stage 65, ADR 0926). */
  outside: OutsideErased | null;
}

/** The counts person.erase and organisation.erase report beyond the audit and conversations. */
export const eraseCountsOutput = {
  suggestionsRemoved: z
    .number()
    .describe("Suggested contacts removed (a person's addresses; an organisation's domains)"),
  extensionRowsErased: z.number().describe("Extension rows deleted or scrubbed"),
  runsRedacted: z.number().describe("Automation runs redacted"),
  notificationsDeleted: z.number(),
  memoryLinesDeleted: z.number().describe("Assistant memory lines that named the subject"),
  eraseRequestsClosed: z
    .number()
    .describe("Open erase requests the erase closed (a person's customer account goes with them)"),
  agreementsKept: z
    .object({
      count: z.number().describe("Acceptances kept, no longer theirs, as the business's evidence"),
      until: z
        .string()
        .nullable()
        .describe(
          "When the retention purge deletes them (agreement.retention); null: none kept, or the setting keeps them",
        ),
      deleted: z
        .number()
        .describe("A buyer's acceptances on an unpaid order or unconfirmed checkout, deleted"),
    })
    .optional()
    .describe(
      "A person's agreements (ADR 0646): health answers and the minor mark are deleted; each acceptance is kept, detached, until the retention period ends",
    ),
  bodiesDeleted: z
    .number()
    .describe("Synced email bodies deleted from blob storage now (the rest are retried)"),
  bookingSystem: z
    .object({
      deletedLinked: z
        .number()
        .describe(
          "Outside people linked to them (by address or by staff): deleted, their refs suppressed",
        ),
      deletedUnlinked: z
        .number()
        .describe(
          "Outside people linked to nobody on an address only they held (their household's unmatched copies): deleted, no ref suppressed, as one may be a family member's: such a row comes back if the booking system later lists it under another address",
        ),
      coaches: z
        .number()
        .describe(
          "Coaches on their address with no staff account: deleted, their refs suppressed unless someone else holds the address",
        ),
      keptLinkedToOthers: z
        .number()
        .describe(
          "Outside people and coaches on their address kept, because linked to another Person or a staff account: kept at later loads too while that link holds, though their address is on the erased-address list",
        ),
      keptWaiting: z
        .number()
        .describe(
          "Outside people on their address left waiting in To match, because another Person holds the address too: the next load drops them while they list an address of theirs on the erased-address list",
        ),
      keptNamedElsewhere: z
        .number()
        .describe(
          "Outside people linked to nobody that list their full name on an address someone else holds (a child on a parent's mailbox): left, as they cannot be told from a namesake; staff decide",
        ),
      sharedAddresses: z
        .number()
        .describe(
          "Their addresses another Person, customer account or kept outside person also holds: not suppressed in the copy (a count only). Their own live addresses are on the erased-address list and redacted from the audit whatever this says",
        ),
      textScrubbed: z
        .number()
        .describe(
          "Classes and class types whose text named them (a full name of two words or more, whole words, any case), scrubbed. A later timetable scrubs an erased coach's name again; a member's name a later list writes into a title is not matched (no name is kept after the erase)",
        ),
      copyRemains: z
        .literal(true)
        .describe("The booking system itself still holds them: the host cannot remove it there"),
      note: z.string(),
    })
    .optional()
    .describe(
      "Whenever the host holds a booking system's copy (stage 65): what the erase did to it. Present even when nothing of theirs was found. A copy remains in the booking system, for staff to deal with there",
    ),
};

/** What an erase's result says of the booking system's copy. */
export const BOOKING_SYSTEM_COPY_NOTE =
  "A copy remains in the booking system: the host cannot remove it there, so staff deal with it in the booking system.";

/**
 * After the commit: the reported counts, and the R2 bodies the erase queued for deletion are
 * deleted now (core_blob_deletion). A failure here leaves them queued for the 10-minute cron's
 * retry; the erase itself has committed.
 */
export async function afterErase(
  ctx: HandlerContext,
  counts: EraseCounts,
): Promise<{
  suggestionsRemoved: number;
  extensionRowsErased: number;
  runsRedacted: number;
  notificationsDeleted: number;
  memoryLinesDeleted: number;
  eraseRequestsClosed: number;
  bodiesDeleted: number;
  agreementsKept?: { count: number; until: string | null; deleted: number };
  bookingSystem?: {
    deletedLinked: number;
    deletedUnlinked: number;
    coaches: number;
    keptLinkedToOthers: number;
    keptWaiting: number;
    keptNamedElsewhere: number;
    sharedAddresses: number;
    textScrubbed: number;
    copyRemains: true;
    note: string;
  };
}> {
  let bodiesDeleted = 0;
  if (ctx.blobs && !ctx.simulation) {
    try {
      bodiesDeleted = (await drainAllBlobDeletions(ctx.db, ctx.blobs)).deleted;
    } catch {
      // Left queued for the cron.
    }
  }
  // What the email gatekeeper holds of their copies, scrubbed now (ADR 0646); what is not done
  // here stays owed for the minute cron's copy step.
  if (counts.agreements && ctx.integrations && !ctx.simulation) {
    try {
      await scrubErasedCopies({ db: ctx.db, integrations: ctx.integrations });
    } catch {
      // Owed: the minute cron asks again.
    }
  }
  return {
    ...(counts.outside?.exists
      ? {
          bookingSystem: {
            deletedLinked: counts.outside.deletedLinked,
            deletedUnlinked: counts.outside.deletedUnlinked,
            coaches: counts.outside.coaches,
            keptLinkedToOthers: counts.outside.keptLinkedToOthers,
            keptWaiting: counts.outside.keptWaiting,
            keptNamedElsewhere: counts.outside.keptNamedElsewhere,
            sharedAddresses: counts.outside.sharedAddresses,
            textScrubbed: counts.outside.textScrubbed,
            copyRemains: true as const,
            note: BOOKING_SYSTEM_COPY_NOTE,
          },
        }
      : {}),
    ...(counts.agreements
      ? {
          agreementsKept: {
            count: counts.agreements.kept,
            until: counts.agreements.keptUntil,
            deleted: counts.agreements.deleted,
          },
        }
      : {}),
    suggestionsRemoved: counts.suggestions,
    extensionRowsErased: counts.extensionRows,
    runsRedacted: counts.runs,
    notificationsDeleted: counts.notifications,
    memoryLinesDeleted: counts.memoryLines,
    eraseRequestsClosed: counts.eraseRequests,
    bodiesDeleted,
  };
}

/**
 * Queues the erase: redaction markers for every audit row and field-change row that mentions the
 * records, deletion of the activities and tasks they own, and the hard delete itself (child rows,
 * affiliations, tags, links and search rows go by cascade and trigger).
 */
export async function queueErase(ctx: HandlerContext, request: EraseRequest): Promise<EraseCounts> {
  const { object, recordId, recordIds } = request;
  // A person's customer sign-in addresses are theirs too (stage 22): redacted, and listed as erased.
  // Not one another identified Person holds now (#302, ADR 0712): staff may have moved it to them.
  const signInEmails = object === "person" ? await customerAddresses(ctx, recordIds) : [];
  const heldByOthers = await addressesHeldByOthers(ctx.db, signInEmails, recordIds);
  const accountEmails = signInEmails.filter((email) => !heldByOthers.has(email));
  // Their copy from the booking system (stage 65, ADR 0926): the addresses and names their own
  // outside rows list are theirs too, so the audit, approvals and conversations lose them as well.
  // Never the refs: a booking system's ids (often numbers) would blank unrelated text.
  const outside =
    object === "person"
      ? await outsideOf(
          ctx.db,
          recordIds,
          [...(request.addresses ?? []), ...accountEmails],
          request.names ?? [],
        )
      : null;
  const terms = [
    ...new Set(
      [...recordIds, ...request.terms, ...accountEmails, ...(outside?.addresses ?? [])].map((t) =>
        t.trim().toLowerCase(),
      ),
    ),
  ]
    .filter((t) => t.length >= MIN_TERM_LENGTH)
    .slice(0, 200);
  const marker = {
    object_type: sql<string>`${object}`.as("object_type"),
    record_id: sql<string>`${recordId}`.as("record_id"),
    operation: sql<string>`${ctx.operation}`.as("operation"),
    user_id: sql<string>`${ctx.user.id}`.as("user_id"),
    at: typed(ctx.db, ctx.now, "timestamptz").as("at"),
  };
  const columns = [
    "audit_id",
    "change_id",
    "object_type",
    "record_id",
    "operation",
    "user_id",
    "at",
  ] as const;

  // 1. Field-change rows about the records, or whose diff mentions them.
  ctx.write(
    ctx.db
      .insertInto("core_audit_redactions")
      .orIgnore()
      .columns(columns)
      .expression(
        ctx.db
          .selectFrom("core_audit_changes as c")
          .select([
            sql<string | null>`NULL`.as("audit_id"),
            "c.id as change_id",
            marker.object_type,
            marker.record_id,
            marker.operation,
            marker.user_id,
            marker.at,
          ])
          .where(
            sql<SqlBool>`(c.object_type = ${object} AND c.record_id IN (${sql.join(recordIds)}))
              OR ${mentionsSql(terms, sql`c.diff`, ctx.db)}`,
          ),
      ),
  );
  // 2. Audit rows that own one of those change rows, or whose input/result/error mentions them.
  ctx.write(
    ctx.db
      .insertInto("core_audit_redactions")
      .orIgnore()
      .columns(columns)
      .expression(
        ctx.db
          .selectFrom("core_audit as a")
          .select([
            "a.id as audit_id",
            sql<number | null>`CAST(NULL AS integer)`.as("change_id"),
            marker.object_type,
            marker.record_id,
            marker.operation,
            marker.user_id,
            marker.at,
          ])
          .where(
            sql<SqlBool>`a.id IN (SELECT c.audit_id FROM core_audit_changes c
                JOIN core_audit_redactions r ON r.change_id = c.id
                WHERE r.object_type = ${object} AND r.record_id = ${recordId})
              OR ${mentionsSql(
                terms,
                sql`CAST(a.input AS text) || ' ' || coalesce(CAST(a.result AS text), '') || ' '
                  || coalesce(CAST(a.error AS text), '')`,
                ctx.db,
              )}`,
          ),
      ),
  );

  // 2b. Pending actions (the approval queue) that touch or mention the subject: their inputs,
  // reasons, previews and simulated records are redacted, and any still waiting are rejected
  // (they could no longer apply), with everything depending on them.
  await queueRedactPending(ctx, object, recordIds, terms);
  // 2c. The builder's changes (stage 87): its draft and what it published name the subject too.
  await queueEraseBuild(ctx, terms);

  // 3. Activities and tasks that are about only these records. A Person's conversations go
  // whole (stage 36, ADR 0740): every message and note in them, whatever else they are linked
  // to, and their bodies in R2 by trigger.
  const owned = await findOwnedActivitiesAndTasks(ctx, object, recordIds);
  const inbox =
    object === "person"
      ? await conversationsOf(ctx.db, recordIds, [...(request.addresses ?? []), ...accountEmails])
      : { conversationIds: [], activityIds: [] };
  const activityIds = [...new Set([...owned.activityIds, ...inbox.activityIds])];
  const { taskIds } = owned;
  for (const ids of chunk(owned.activityIds)) {
    ctx.write(ctx.db.deleteFrom("core_activity").where("id", "in", ids));
  }
  ctx.write(...eraseConversationStatements(ctx.db, inbox));
  for (const ids of chunk(taskIds)) {
    ctx.write(ctx.db.deleteFrom("core_task").where("id", "in", ids));
  }

  // 3b. Shared activities and tasks stay (they are also about other records), but lose what
  // identifies the subject: payload entries naming them (meeting attendees, email from/to/cc, a
  // call's phone number) and exact mentions of their emails, phone numbers and ids in the text.
  // The search index follows by trigger.
  await queueScrubShared(ctx, object, recordIds, terms, { activityIds, taskIds });

  // 3c. AI (ADR 0153, 0154): summaries about, or built from, the subject and its activities and
  // tasks are deleted; every embedded record that held their text (the records, their own and
  // shared activities and tasks) is queued, so the drain right after the commit deletes or
  // re-embeds its vector. A record with no text left has its vector deleted.
  const linked = await ctx.db
    .selectFrom("core_activity_links")
    .select("activity_id as id")
    .where("object_type", "=", object)
    .where("record_id", "in", recordIds)
    .execute();
  const linkedTasks = await ctx.db
    .selectFrom("core_task_links")
    .select("task_id as id")
    .where("object_type", "=", object)
    .where("record_id", "in", recordIds)
    .execute();
  // 3d. Record files (stage 56 step 3, ADR 0834): the files of every note the erase deletes, and
  // a Person's, of every note about them, kept or not (a photo cannot be scrubbed of whom it
  // shows). Their R2 objects are queued by trigger in this batch. Stage 56 step 7 keeps an
  // evidence kind's notes and files detached instead.
  const fileNotes =
    object === "person" ? [...new Set([...activityIds, ...linked.map((l) => l.id)])] : activityIds;
  if (fileNotes.length) ctx.write(deleteFilesOfNotes(ctx.db, fileNotes));
  ctx.write(deleteSummariesStatement(ctx.db, [...recordIds, ...activityIds, ...taskIds]));
  const touched = [
    ...recordIds.map((id) => ({ object, id })),
    ...[...activityIds, ...linked.map((l) => l.id)].map((id) => ({ object: "activity", id })),
    ...[...taskIds, ...linkedTasks.map((l) => l.id)].map((id) => ({ object: "task", id })),
  ];
  // Only records that have a vector need the drain (to delete or refresh it): a queue row for
  // one that never had a vector would only keep the erased id around until a drain runs, which
  // is never when semantic search is off. Looked up by primary key, per object.
  const embedded = new Set<string>();
  for (const kind of new Set(touched.map((t) => t.object))) {
    for (const part of chunk(touched.filter((t) => t.object === kind).map((t) => t.id))) {
      const rows = await ctx.db
        .selectFrom("core_embedding")
        .select("record_id")
        .where("object_type", "=", kind)
        .where("record_id", "in", part)
        .execute();
      for (const row of rows) embedded.add(row.record_id);
    }
  }
  const enqueue = enqueueEmbeddings(
    ctx.db,
    touched.filter((t) => embedded.has(t.id)),
    ctx.now,
  );
  if (enqueue) ctx.write(enqueue);
  // Deleted records without a vector: any queue row for them (from earlier writes, waiting for a
  // drain) has nothing left to do and only holds the id.
  const deleted = [
    ...recordIds.map((id) => ({ object: object as string, id })),
    ...activityIds.map((id) => ({ object: "activity", id })),
    ...taskIds.map((id) => ({ object: "task", id })),
  ].filter((t) => !embedded.has(t.id));
  for (const kind of new Set(deleted.map((t) => t.object))) {
    for (const part of chunk(deleted.filter((t) => t.object === kind).map((t) => t.id))) {
      ctx.write(
        ctx.db
          .deleteFrom("core_embedding_queue")
          .where("object_type", "=", kind)
          .where("record_id", "in", part),
      );
    }
  }

  // 3d. Assistant conversations that referenced the records (ADR 0200): their objects redact
  // their stored history now (before the commit, so an unreachable one fails the erase), and
  // their list rows and the subject's refs follow in this batch.
  const names = [...new Set([...(request.names ?? []), ...(outside?.names ?? [])])];
  const conversations = await queueScrubConversations(ctx, {
    recordIds,
    terms: request.terms,
    names,
  });

  // 3d'. Agents (ADR 0344): what their rows say, and what running ones still hold.
  await queueScrubAgentJobs(ctx, {
    recordIds,
    terms: request.terms,
    names,
  });

  // 3e. Everything else that copied the subject (ADR 0320): sync's suggestions, signatures and
  // job-change signals and the erased-address list; extension data; automation runs,
  // notifications, integration events and the outbox. All in this batch.
  const subject = {
    object,
    recordId,
    recordIds,
    terms,
    names,
    addresses: [...new Set([...(request.addresses ?? []), ...accountEmails])],
  };
  const suggestions = await queueEraseSync(ctx, subject);
  const extensionRows = await queueEraseExtensions(ctx, subject);
  const { runs, notifications } = await queueEraseRuns(ctx, subject);
  // Memory lines that named the subject (ADR 0342 decision 10).
  const memoryLines = await queueEraseMemory(ctx, {
    recordIds,
    terms,
    names: subject.names,
    refs: await Promise.all(terms.filter((t) => t.includes("@")).map(emailRef)),
  });

  // Routines that named the subject (ADR 0343): their words and filters, and they pause.
  await queueEraseRoutines(ctx, { terms: [...terms], names: [...subject.names] });

  // Their customer account, its sessions and codes, invites and erase requests (stage 22).
  const eraseRequests = await queueEraseCustomers(ctx, subject);

  // Their records' lifecycle history, and what ties an order to them (stage 25, ADR 0426).
  await queueEraseOrders(ctx, subject);
  // A reopened month's reason naming them, and closed finance rows about them (stage 52).
  await queueEraseFinance(ctx, subject);
  // Their passes' and memberships' uses, and the uses they spent (stage 32b, ADR 0494).
  if (subject.object === "person") queueEraseAllowances(ctx, [...recordIds]);
  // Their journey entries and step log (stage 53, ADR 0800).
  if (subject.object === "person") {
    const journeys = eraseJourneyStatements(ctx.db, [...recordIds]);
    if (journeys.length) ctx.write(...journeys);
  }
  // Their journey signals: when they last did each thing (stage 53, ADR 0802).
  if (subject.object === "person") queueEraseSignals(ctx, [...recordIds]);
  // Their tallies (a visit history) and answers kept as facts (stage 82, ADR 1020).
  if (subject.object === "person") queueEraseMeasures(ctx, [...recordIds]);
  // Their check-in codes, cards and PIN, and the dependants' codes on their app (stage 51, ADR 0783).
  if (subject.object === "person") queueErasePersonCodes(ctx, [...recordIds]);
  // Their copy from the booking system, and its suppression (stage 65, ADR 0926).
  const outsideErased = outside ? await queueEraseOutside(ctx, recordIds, outside) : null;

  // 3f. The erase log outside D1 (R2), so an erasure can be re-applied after a restore. Written
  // before the commit: if it cannot be written the erase fails and can be retried.
  if (!ctx.simulation) {
    await writeEraseLog(ctx, {
      ...subject,
      ...(outsideErased
        ? {
            outside: outsideErased.suppressed,
            outsideErase: outsideErased.eraseId,
            fingerprint: outsideErased.fingerprint,
          }
        : {}),
    });
  }

  // 3g. Duplicate pairs (ADR 0247): the subject's own, whatever their status, and any other pair
  // whose stored reason names them (a shared organisation, domain or number).
  const subjectIds = jsonList(recordIds);
  ctx.write(
    ctx.db.deleteFrom("core_duplicate_pair").where(
      sql<SqlBool>`(object = ${object} AND (a_id IN ${subjectIds} OR b_id IN ${subjectIds}))
          OR ${mentionsSql(terms, sql`details`, ctx.db)}`,
    ),
  );

  // 3h. What imports last wrote (ADR 0470): a key or its stored values naming the subject (an
  // imported set's person, its notes) go. A re-run then finds no person for those rows.
  ctx.write(
    ctx.db.deleteFrom("core_import_key").where(
      // One search over both columns: the terms are bound once (at most 100 values a statement).
      sql<SqlBool>`record_id IN ${subjectIds} OR ${mentionsSql(terms, sql`import_key || ' ' || coalesce(CAST(written AS text), '')`, ctx.db)}`,
    ),
  );

  // 4. The records. Merged-away records first: they point at the survivor.
  const ordered = [...recordIds.filter((id) => id !== recordId), recordId];
  for (const ids of chunk(ordered)) {
    ctx.write(
      object === "person"
        ? ctx.db.deleteFrom("core_person").where("id", "in", ids)
        : ctx.db.deleteFrom("core_organisation").where("id", "in", ids),
    );
  }
  // Their health answers and minor mark go now; their acceptances stay, detached, for the
  // retention period (ADRs 0642 and 0646); a buyer's unpaid ones go; a copy's waiting approval is
  // turned down. After the Person's row and their orders' addresses are deleted: the acceptance
  // triggers allow a detach only then.
  const agreements =
    subject.object === "person"
      ? await queueEraseAgreements(ctx, [...recordIds], subject.addresses)
      : null;

  // 5. FTS5 keeps deleted terms in older index segments until they are merged. Merge now, after
  // every delete above, so the erased values leave the search index's storage, not just its
  // results. (Linear in index size; erase is rare.) D1 only: Postgres's words are a generated
  // column of the row (search.sql), gone with it.
  if (!onPostgres(ctx.db)) {
    const optimize = sql`INSERT INTO core_search (core_search) VALUES ('optimize')`.compile(ctx.db);
    ctx.write({ compile: () => optimize });
  }
  return {
    activities: activityIds.length,
    tasks: taskIds.length,
    conversations,
    suggestions,
    extensionRows,
    runs,
    notifications,
    memoryLines,
    eraseRequests,
    agreements,
    outside: outsideErased,
  };
}

/** Queues updates that strip the subject from activities and tasks that survive the erase. */
async function queueScrubShared(
  ctx: HandlerContext,
  object: string,
  recordIds: readonly string[],
  terms: readonly string[],
  removed: { activityIds: readonly string[]; taskIds: readonly string[] },
): Promise<void> {
  if (!terms.length) return;
  const m = subjectMatcher(terms);
  const mentions = (text: ReturnType<typeof sql>) => mentionsSql(terms, text, ctx.db);

  const activities = await ctx.db
    .selectFrom("core_activity as a")
    .select(["a.id", "a.subject", "a.body", "a.payload", "a.body_ref", "a.sections"])
    .where("a.id", "not in", jsonList(removed.activityIds))
    .where((eb) =>
      eb.or([
        sql<SqlBool>`a.id IN (SELECT l.activity_id FROM core_activity_links l
          WHERE l.object_type = ${object} AND l.record_id IN ${jsonList(recordIds)})`,
        mentions(
          sql`coalesce(a.subject, '') || ' ' || coalesce(a.body, '') || ' ' || CAST(a.payload AS text)
            || ' ' || coalesce(CAST(a.sections AS text), '')`,
        ),
      ]),
    )
    .execute();
  // An organisation erase keeps the full body of an email a person is still linked to (ADR 0320
  // amendment, 2026-11-06): the email is theirs as much as the organisation's.
  const keepBodies =
    object === "organisation" ? await personLinked(ctx, activities) : new Set<string>();
  for (const a of activities) {
    const subject = m.text(a.subject);
    const body = m.text(a.body);
    const payload = JSON.stringify(scrubJson(jsonColumn(a.payload), m).value);
    // A note from a template keeps its text twice: the body made from it, and its sections
    // (stage 56, ADR 0833). Both are scrubbed.
    const sections =
      a.sections === null
        ? null
        : JSON.stringify(
            (jsonColumn(a.sections) as { key: string; label: string; text: string }[]).map(
              (section) => ({ ...section, text: m.text(section.text) ?? "" }),
            ),
          );
    // A person erase drops the full email body in R2 rather than rewriting it: a body is mostly
    // about its sender and recipients (greetings, signatures, quoted replies) and names are not
    // matched in shared text, so a rewrite would leave them. So does an organisation erase when
    // no person is left on the email. The scrubbed snippet stays; the R2 object is queued for
    // deletion by trigger (core_blob_deletion, ADR 0320). Otherwise an organisation erase
    // rewrites the body without the organisation's terms, or, if it cannot, keeps the snippet only.
    const bodyRef =
      a.body_ref && keepBodies.has(a.id) && (await rewriteBody(ctx, a.body_ref, m))
        ? a.body_ref
        : null;
    if (
      subject === a.subject &&
      body === a.body &&
      payload === jsonText(ctx.db, a.payload) &&
      sections === jsonText(ctx.db, a.sections) &&
      bodyRef === a.body_ref
    ) {
      continue;
    }
    ctx.write(
      ctx.db
        .updateTable("core_activity")
        .set({ subject, body, payload, sections, body_ref: bodyRef, updated_at: ctx.now })
        .where("id", "=", a.id),
    );
  }

  const tasks = await ctx.db
    .selectFrom("core_task as t")
    .select(["t.id", "t.title", "t.notes"])
    .where("t.id", "not in", jsonList(removed.taskIds))
    .where(mentions(sql`t.title || ' ' || coalesce(t.notes, '')`))
    .execute();
  for (const t of tasks) {
    const title = m.text(t.title) ?? t.title;
    const notes = m.text(t.notes);
    if (title === t.title && notes === t.notes) continue;
    ctx.write(
      ctx.db
        .updateTable("core_task")
        .set({ title, notes, updated_at: ctx.now })
        .where("id", "=", t.id),
    );
  }
}

/** The activities (of those with a full body) that a person is linked to. */
async function personLinked(
  ctx: HandlerContext,
  activities: readonly { id: string; body_ref: string | null }[],
): Promise<Set<string>> {
  const out = new Set<string>();
  const withBody = activities.filter((a) => a.body_ref).map((a) => a.id);
  for (const part of chunk(withBody)) {
    const rows = await ctx.db
      .selectFrom("core_activity_links")
      .select("activity_id")
      .distinct()
      .where("object_type", "=", "person")
      .where("activity_id", "in", part)
      .execute();
    for (const row of rows) out.add(row.activity_id);
  }
  return out;
}

/**
 * Rewrites a full email body in R2 without the subject's terms (an organisation erase that keeps
 * the body). True when the body is kept: rewritten, already clean, or (in a simulation) would be.
 * False when it cannot be (no blob storage, the object is missing or unreadable, the write
 * fails): the caller then drops it and keeps the scrubbed snippet only. Written before the commit,
 * like the erase log: a failed commit leaves the body scrubbed, and a retry finds nothing to do.
 */
async function rewriteBody(
  ctx: HandlerContext,
  key: string,
  m: ReturnType<typeof subjectMatcher>,
): Promise<boolean> {
  if (!ctx.blobs) return false;
  if (ctx.simulation) return true;
  try {
    const text = await ctx.blobs.get(key);
    if (text === null) return false;
    const scrubbed = m.text(text) ?? text;
    if (scrubbed !== text) await ctx.blobs.put(key, scrubbed);
    return true;
  } catch {
    return false;
  }
}

/**
 * Queues the redaction of pending actions about the subject (ADR 0032, amended): those whose
 * touched records include an erased one, or whose stored content mentions an erased id, email or
 * phone number. Their `input` becomes `"[erased]"`, `reason` `[erased]`, the preview and simulated
 * records empty, and `result`/`error` are blanked like audit rows. Still-pending ones are rejected,
 * as are pending actions that depend on them. Change set titles lose exact mentions.
 */
async function queueRedactPending(
  ctx: HandlerContext,
  object: string,
  recordIds: readonly string[],
  terms: readonly string[],
): Promise<void> {
  const matched = await ctx.db
    .selectFrom("core_pending_action as p")
    .select(["p.id", "p.status", "p.expires_at", "p.error", "p.status_reason", "p.result"])
    .where(
      sql<SqlBool>`p.id IN (SELECT r.action_id FROM core_pending_action_records r
          WHERE r.object_type = ${object} AND r.record_id IN ${jsonList(recordIds)})
        OR ${mentionsSql(
          terms,
          sql`CAST(p.input AS text) || ' ' || p.reason || ' ' || CAST(p.preview AS text) || ' '
            || CAST(p.simulated AS text) || ' ' || coalesce(CAST(p.error AS text), '') || ' '
            || coalesce(p.status_reason, '') || ' ' || coalesce(CAST(p.result AS text), '')`,
          ctx.db,
        )}`,
    )
    .execute();
  // (An empty pattern would match everywhere: with no terms, leave free text alone.)
  const scrub = (text: string | null) => (terms.length ? subjectMatcher(terms).text(text) : text);
  const waiting = (row: { status: string; expires_at: string }) =>
    row.status === "pending" && row.expires_at > ctx.now;
  const matchedIds = new Set(matched.map((r) => r.id));
  for (const row of matched) {
    let error: string | null = null;
    if (row.error !== null) {
      const code = (() => {
        try {
          return (jsonColumn(row.error) as { code?: unknown }).code ?? "internal";
        } catch {
          return "internal";
        }
      })();
      error = JSON.stringify({ code, message: ERASED });
    }
    const reject = waiting(row);
    ctx.write(
      ctx.db
        .updateTable("core_pending_action")
        .set({
          input: JSON.stringify(ERASED),
          reason: ERASED,
          preview: "[]",
          simulated: JSON.stringify({ output: null, records: [] }),
          result: row.result === null ? null : JSON.stringify(ERASED),
          error,
          ...(reject
            ? {
                status: "rejected" as const,
                status_reason: "Rejected: a record it mentions was erased",
                decided_by: ctx.user.id,
                decided_at: ctx.now,
              }
            : { status_reason: scrub(row.status_reason) }),
        })
        .where("id", "=", row.id),
    );
  }

  // The policy adjudicator's reasons may quote what the actions held (ADR 0204).
  if (matched.length) {
    ctx.write(
      ctx.db
        .updateTable("core_adjudication")
        .set({ reason: ERASED })
        .where("action_id", "in", jsonList(matched.map((r) => r.id))),
    );
  }

  // Pending actions that depend on a rejected one can never apply: reject them too.
  const roots = new Set(matched.filter(waiting).map((r) => r.id));
  if (roots.size) {
    const pending = await ctx.db
      .selectFrom("core_pending_action")
      .select(["id", "depends_on"])
      .where("status", "=", "pending")
      .where("expires_at", ">", ctx.now)
      .execute();
    const cascaded: string[] = [];
    let grew = true;
    while (grew) {
      grew = false;
      for (const row of pending) {
        if (roots.has(row.id) || matchedIds.has(row.id)) continue;
        let deps: string[] = [];
        try {
          deps = jsonColumn(row.depends_on) as string[];
        } catch {}
        if (deps.some((d) => roots.has(d))) {
          roots.add(row.id);
          cascaded.push(row.id);
          grew = true;
        }
      }
    }
    for (const ids of chunk(cascaded)) {
      ctx.write(
        ctx.db
          .updateTable("core_pending_action")
          .set({
            status: "rejected",
            status_reason: "Rejected because an action it depends on was rejected",
            decided_by: ctx.user.id,
            decided_at: ctx.now,
          })
          .where("id", "in", ids)
          .where("status", "=", "pending"),
      );
    }
  }

  // The erased records no longer exist: drop them from the pending-change index.
  for (const ids of chunk(recordIds)) {
    ctx.write(
      ctx.db
        .deleteFrom("core_pending_action_records")
        .where("object_type", "=", object)
        .where("record_id", "in", ids),
    );
  }

  if (terms.length) {
    const sets = await ctx.db
      .selectFrom("core_change_set")
      .select(["id", "title"])
      .where(sql<SqlBool>`title IS NOT NULL AND ${mentionsSql(terms, sql`title`, ctx.db)}`)
      .execute();
    for (const set of sets) {
      ctx.write(
        ctx.db
          .updateTable("core_change_set")
          .set({ title: scrub(set.title), updated_at: ctx.now })
          .where("id", "=", set.id),
      );
    }
  }
}

/** A record plus every record merged into it, transitively (bounded). */
export async function withMergedRecords(
  ctx: HandlerContext,
  object: "person" | "organisation",
  id: string,
): Promise<string[]> {
  const ids = [id];
  let frontier = [id];
  while (frontier.length && ids.length < 40) {
    const rows =
      object === "person"
        ? await ctx.db
            .selectFrom("core_person")
            .select("id")
            .where("merged_into_id", "in", frontier)
            .execute()
        : await ctx.db
            .selectFrom("core_organisation")
            .select("id")
            .where("merged_into_id", "in", frontier)
            .execute();
    frontier = rows.map((r) => r.id).filter((r) => !ids.includes(r));
    ids.push(...frontier);
  }
  return ids.slice(0, 40);
}

/** How many audit and change rows an erase of the record redacted. */
export async function countRedactions(
  db: Kysely<CoreDatabase>,
  object: string,
  recordId: string,
): Promise<number> {
  const row = await db
    .selectFrom("core_audit_redactions")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("object_type", "=", object)
    .where("record_id", "=", recordId)
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}
