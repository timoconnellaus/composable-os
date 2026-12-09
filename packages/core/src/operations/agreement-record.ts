// Acceptance of a record (stage 39 step 4, ADR 0753): a point a pack declares on an object, asked
// every time, for one record (`agreements.record`: Jobs' variation and sign-off). agreements/
// record.ts holds the rules; these are its operations.
//
// Pack code, inside a tool a person called themselves (never an AI's, never an approval of one):
//   agreement.record.handover  starts the one-time page on the business's phone for one record:
//                              its URL on the desk origin and when it ends
//   agreement.record.office    the office's record of the customer's word (approved or declined),
//                              as the office's, never the customer's
// Staff:
//   agreement.record.acceptances  a record's acceptances: who, how, when, the fingerprint and
//                                 what was shown
// The page on the desk origin (its own handler only, `deskOnly`): handover.open (the URL's token,
// once, for the page's cookie), handover.show, handover.accept, handover.decline.
//
// Nothing here is for an AI: the pack's tools are `humanOnly`, the host refuses a call an
// approval made, and the page's calls are the customer's on the business's phone.

import { flag, jsonColumn } from "@composable-os/db";
import { z } from "zod";
import { signatureSchema, typedNameSchema } from "../agreements/capture.ts";
import { businessName, recordAcceptanceWords, sendCopiesNow } from "../agreements/copy.ts";
import { maskedAddress } from "../agreements/desk.ts";
import {
  endHandover,
  handoverDesk,
  handoverOf,
  handoverRequestOf,
  openHandover,
  startHandover,
} from "../agreements/handover.ts";
import {
  type AcceptanceInput,
  acceptanceStatements,
  acceptancesOfRecord,
  askable,
  effectValues,
  type RecordPoint,
  readShown,
  recordPointOf,
  wordingAt,
} from "../agreements/record.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import {
  defineOperation,
  type HandlerContext,
  type RecordChange,
  recordHostChange,
} from "../operation.ts";
import { orgReader } from "../visibility/index.ts";
import { versionOut, versionsById } from "./agreement-acceptance.ts";
import { loadRecord, updateRecordAsHost } from "./record.ts";

const id = (what: string) => z.string().min(1).max(64).describe(what);
const objectName = z
  .string()
  .min(1)
  .max(81)
  .describe("The pack's object that declares the point (jobs.variation)");

/** The calling pack's own record point, inside a tool a person called themselves. */
function packPoint(ctx: HandlerContext, object: string): { rp: RecordPoint; userId: string } {
  const caller = ctx.extension;
  const userId = caller?.tool?.startedBy;
  if (!caller?.tool || !userId || caller.tool.startedByApproval || ctx.actor !== "extension") {
    throw new ForbiddenError("Only a person, in the pack's own tool, does this.", {
      rule: "person_only",
    });
  }
  const rp = recordPointOf(object);
  if (!rp || rp.object.extension !== caller.id) {
    throw new ForbiddenError("A pack asks only at a record point it declares.", {
      rule: "not_a_record_point",
    });
  }
  return { rp, userId };
}

async function staffName(ctx: HandlerContext, userId: string): Promise<string> {
  const row = await ctx.db
    .selectFrom("core_user")
    .select("name")
    .where("id", "=", userId)
    .executeTakeFirst();
  return row?.name ?? "A person on the staff";
}

export const agreementRecordHandover = defineOperation({
  name: "agreement.record.handover",
  description:
    "Pack code, in a tool a person called themselves: starts the one-time page on the business's " +
    "phone for one record at a record point the pack declares (a variation to approve, a job to " +
    "sign off). Answers its URL on the desk origin and when it ends (15 minutes; it opens once). " +
    "Starting another for the same record ends the earlier one. Refused without the business's " +
    "wording at the point, a customer with an address, or the desk hostname.",
  input: z
    .object({
      object: objectName,
      id: id("The record"),
      customerPresent: z
        .boolean()
        .optional()
        .describe("The person handing the phone over confirms it is the record's customer"),
    })
    .strict(),
  output: z.object({ handoverId: z.string(), url: z.string(), endsAt: z.string() }),
  permission: "records:read",
  risk: "write",
  actors: ["extension"],
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    object: input.object,
    id: input.id,
    handoverId: output.handoverId,
  }),
  async handler(input, ctx) {
    const { rp, userId } = packPoint(ctx, input.object);
    const desk = handoverDesk(ctx.desk?.origin ?? ctx.deskOrigin);
    if (rp.spec.onSite === "customer" && input.customerPresent !== true) {
      throw new ForbiddenError(
        "Only the customer approves this on the phone: confirm they are the one in front of you, " +
          "or they approve by their link, or the office records their word.",
        { rule: "customer_only" },
      );
    }
    const read = await readShown(ctx.db, rp, input.id);
    const who = await askable(ctx.db, rp, read, { wording: true });
    const started = await startHandover(ctx.db, desk, {
      object: rp.object.name,
      recordId: input.id,
      point: rp.point,
      startedBy: userId,
      customerPresent: input.customerPresent === true,
      personId: who.customerId,
      email: who.email,
      now: ctx.now,
    });
    ctx.write(...started.statements);
    return { handoverId: started.id, url: started.url, endsAt: started.endsAt };
  },
});

const decisionOut = z.object({
  acceptanceId: z.string(),
  decision: z.enum(["accepted", "declined"]),
  fingerprint: z.string(),
  acceptedAt: z.string(),
});

/**
 * The context the host sets the record's facts with on the phone's call (the public's): org-wide
 * reads (the public reads no job), the change recorded as the host's own (ADR 0428), and an author
 * for the row. Not a spread: on the public's call the context has members that throw when read.
 */
function hostView(ctx: HandlerContext): HandlerContext {
  if (ctx.principal.kind === "staff") return ctx;
  return Object.create(ctx, {
    principal: { value: orgReader(ctx.db).principal },
    onBehalfOf: { value: ctx.principal },
    actor: { value: "automation" },
    user: { value: { id: "public", email: "", name: "public", role: "viewer" } },
    recordChange: { value: (change: RecordChange) => recordHostChange(ctx, change) },
  }) as HandlerContext;
}

/** The accepting batch: the acceptance (checked against what was read), then the record's facts. */
async function decide(
  ctx: HandlerContext,
  input: AcceptanceInput,
  also: Parameters<HandlerContext["write"]> = [],
) {
  const planned = acceptanceStatements(ctx.db, input);
  ctx.write(...planned.statements, ...also);
  await updateRecordAsHost(
    hostView(ctx),
    input.rp.object.name,
    input.read.snapshot.record,
    effectValues(input),
  );
  const output = {
    acceptanceId: planned.id,
    decision: input.decision,
    fingerprint: input.read.fingerprint,
    acceptedAt: input.now,
  };
  // The copy (ADR 0645): queued with the acceptance by migration 1071, sent after the commit.
  const integrations = ctx.integrations;
  return ctx.afterCommit(async () => {
    await sendCopiesNow({ db: ctx.db, integrations }, [planned.id]);
    return output;
  });
}

export const agreementRecordOffice = defineOperation({
  name: "agreement.record.office",
  description:
    "Pack code, in a tool a person called themselves: records the customer's decision on their " +
    "word (a phone call, an email) at a record point that lets the office (a variation): an " +
    "acceptance shown as the office's, never the customer's, with what the record says now; the " +
    "record's facts are set in the same write, what it covers is held, and the customer is " +
    "emailed a copy saying so.",
  input: z
    .object({
      object: objectName,
      id: id("The record"),
      decision: z.enum(["accepted", "declined"]),
      note: z.string().trim().min(1).max(500).describe("How the customer said so"),
    })
    .strict(),
  output: decisionOut,
  permission: "records:write",
  risk: "write",
  actors: ["extension"],
  mcp: { expose: false },
  redact: ["note"],
  auditSummary: (output, input) => ({
    object: input.object,
    id: input.id,
    decision: output.decision,
    acceptanceId: output.acceptanceId,
  }),
  async handler(input, ctx) {
    const { rp, userId } = packPoint(ctx, input.object);
    if (!rp.spec.office) {
      throw new ForbiddenError("The office does not record this for the customer.", {
        rule: "not_office",
      });
    }
    const read = await readShown(ctx.db, rp, input.id);
    const who = await askable(ctx.db, rp, read, { wording: false });
    return decide(ctx, {
      rp,
      read,
      decision: input.decision,
      by: "office",
      channel: "office",
      how: "office",
      personId: who.customerId,
      email: who.email,
      wording: null,
      note: input.note,
      recordedBy: userId,
      recordedByName: await staffName(ctx, userId),
      now: ctx.now,
    });
  },
});

const shownValue = z.object({
  name: z.string(),
  label: z.string(),
  type: z.string(),
  value: z.union([z.string(), z.number(), z.boolean()]).nullable(),
  text: z.string().optional(),
});
const snapshotOut = z.object({
  point: z.string(),
  object: z.string(),
  record: z.string(),
  label: z.string(),
  title: z.string().nullable(),
  currency: z.string(),
  fields: z.array(shownValue),
  from: z.array(z.object({ relation: z.string(), label: z.string(), fields: z.array(shownValue) })),
  lists: z.array(
    z.object({
      name: z.string(),
      label: z.string(),
      items: z.array(z.object({ id: z.string(), fields: z.array(shownValue) })),
      total: z.object({ currency: z.string(), minor: z.number().nullable() }).optional(),
    }),
  ),
});

export const agreementRecordAcceptances = defineOperation({
  name: "agreement.record.acceptances",
  description:
    "A record's acceptances at its record point (a variation's approval, a job's sign-off), " +
    "newest first: the decision, how it was made in words, the channel, when, the fingerprint of " +
    "what was shown and the snapshot itself. Read-only.",
  input: z.object({ object: objectName, id: id("The record") }).strict(),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        decision: z.enum(["accepted", "declined"]),
        by: z.enum(["self", "customer", "present", "office"]),
        how: z.enum(["typed", "drawn", "office"]),
        channel: z.enum(["handover", "link", "account", "office"]),
        words: z.string(),
        personId: z.string().nullable(),
        versionId: z.string().nullable(),
        fingerprint: z.string(),
        snapshot: snapshotOut,
        acceptedAt: z.string(),
        copy: z.enum(["queued", "sending", "sent", "waiting", "failed", "cancelled"]).nullable(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human", "extension"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const rp = recordPointOf(input.object);
    if (!rp) throw new NotFoundError("object", input.object);
    // Whoever may read the record reads its acceptances (as record.get finds it).
    if (!(await loadRecord(ctx, rp.object, input.id)))
      throw new NotFoundError(input.object, input.id);
    const rows = await acceptancesOfRecord(ctx.db, input.object, input.id);
    const copies = rows.length
      ? await ctx.db
          .selectFrom("core_record_copy")
          .select(["acceptance_id", "state"])
          .where(
            "acceptance_id",
            "in",
            rows.map((r) => r.id),
          )
          .execute()
      : [];
    const items = [];
    for (const r of rows) {
      items.push({
        id: r.id,
        decision: r.decision,
        by: r.by,
        how: r.how,
        channel: r.channel,
        words: await recordAcceptanceWords(ctx.db, r),
        personId: r.person_id,
        versionId: r.version_id,
        fingerprint: r.fingerprint,
        snapshot: jsonColumn(r.snapshot),
        acceptedAt: r.accepted_at,
        copy: copies.find((c) => c.acceptance_id === r.id)?.state ?? null,
      });
    }
    return { items };
  },
});

// --- The page on the business's phone (the desk origin's /accept) --------------------------------

const handoverCall = {
  permission: "records:write",
  risk: "write",
  audiences: ["public"],
  hostInternal: true,
  deskOnly: true,
  mcp: { expose: false },
} as const;

export const handoverOpen = defineOperation({
  ...handoverCall,
  name: "handover.open",
  description:
    "On the business's phone: opens the page started for one record with the token from its URL, " +
    "once, within 15 minutes. Sets the page's cookie (never in the answer). A second open, a late " +
    "one or a wrong token is not found.",
  input: z.object({ token: z.string().min(16).max(100) }).strict(),
  output: z.object({ opened: z.boolean() }),
  redact: ["token"],
  auditSummary: () => ({}),
  async handler(input, ctx) {
    const { desk, request } = handoverRequestOf(ctx.desk);
    await openHandover(ctx.db, desk, request, input.token, ctx.now);
    return { opened: true };
  },
});

/** The open hand-over the page's cookie names, with its record point and what it shows now. */
async function current(ctx: HandlerContext) {
  const { desk, request } = handoverRequestOf(ctx.desk);
  const row = await handoverOf(ctx.db, desk, request, ctx.now);
  const rp = recordPointOf(row.object);
  if (!rp) throw new NotFoundError("handover", "");
  const read = await readShown(ctx.db, rp, row.record_id);
  return { row, rp, read };
}

export const handoverShow = defineOperation({
  ...handoverCall,
  name: "handover.show",
  description:
    "On the business's phone, in an open page: the business's name, what is asked (approving a " +
    "change, signing off work), the record's title, exactly what the customer is shown (and its " +
    "fingerprint, sent back to accept), the business's wording, who must agree when only the " +
    "customer may, and where the copy goes, masked. Nothing else of anyone's record.",
  input: z.object({}).strict(),
  output: z.object({
    business: z.string(),
    act: z.enum(["approve", "signOff"]),
    label: z.string(),
    title: z.string().nullable(),
    snapshot: snapshotOut,
    fingerprint: z.string(),
    wording: versionOut,
    customerName: z
      .string()
      .nullable()
      .describe("Only the record's customer may agree: the page asks whether this is them"),
    startedBy: z.string(),
    copyTo: z.string().nullable(),
    endsAt: z.string(),
  }),
  auditSummary: () => ({}),
  async handler(_input, ctx) {
    const { row, rp, read } = await current(ctx);
    const who = await askable(ctx.db, rp, read, { wording: true });
    const wording = await wordingAt(ctx.db, rp.point);
    const version = wording
      ? (await versionsById(ctx, [wording.versionId])).get(wording.versionId)
      : undefined;
    if (!version) throw new NotFoundError("handover", "");
    return {
      business: (await businessName(ctx.db)).name,
      act: rp.spec.decline ? ("approve" as const) : ("signOff" as const),
      label: rp.label,
      title: read.snapshot.title,
      snapshot: read.snapshot,
      fingerprint: read.fingerprint,
      wording: version,
      customerName: rp.spec.onSite === "customer" ? who.customerName : null,
      startedBy: await staffName(ctx, row.started_by),
      copyTo: maskedAddress(who.email),
      endsAt: row.ends_at,
    };
  },
});

/** The page's acceptance or decline, checked against what it was shown. */
async function onPhone(
  ctx: HandlerContext,
  decision: "accepted" | "declined",
  input: {
    fingerprint: string;
    confirmed?: boolean | undefined;
    typedName?: string | undefined;
    signature?: unknown;
    reason?: string | undefined;
  },
) {
  const { row, rp, read } = await current(ctx);
  if (decision === "declined" && !rp.spec.decline) {
    throw new ValidationError("There is nothing to decline here: close the page instead.", {
      rule: "no_decline",
    });
  }
  const who = await askable(ctx.db, rp, read, { wording: true });
  // What was shown is what is there now, and the customer is the one the page was started for.
  if (read.fingerprint !== input.fingerprint || who.customerId !== row.person_id) {
    throw new ConflictError("This changed since it was shown. Look again.", { rule: "changed" });
  }
  const customer = rp.spec.onSite === "customer";
  if (customer && (!flag(row.customer_present) || input.confirmed !== true)) {
    throw new ForbiddenError(`Only ${who.customerName} can approve this.`, {
      rule: "customer_only",
    });
  }
  const wording = await wordingAt(ctx.db, rp.point);
  if (!wording) {
    throw new ConflictError("The business's wording is not published.", { rule: "no_wording" });
  }
  if (decision === "accepted") {
    if (wording.how === "drawn" && !input.signature) {
      throw new ValidationError("Draw your signature.", {
        rule: "agreement_signature",
        field: "signature",
      });
    }
    if (wording.how === "typed" && input.signature) {
      throw new ValidationError("Type your name only.", {
        rule: "agreement_signature",
        field: "signature",
      });
    }
    if (!input.typedName) {
      throw new ValidationError("Type your name.", { rule: "typed_name", field: "typedName" });
    }
  }
  return decide(
    ctx,
    {
      rp,
      read,
      decision,
      by: customer ? "customer" : "present",
      channel: "handover",
      how: decision === "accepted" && input.signature ? "drawn" : "typed",
      personId: who.customerId,
      email: who.email,
      wording: { documentId: wording.documentId, versionId: wording.versionId },
      typedName: input.typedName ?? null,
      signature: decision === "accepted" ? (input.signature ?? null) : null,
      note: input.reason ?? null,
      handoverId: row.id,
      startedBy: row.started_by,
      now: ctx.now,
    },
    [endHandover(ctx.db, row.id, decision, ctx.now)],
  );
}

export const handoverAccept = defineOperation({
  ...handoverCall,
  name: "handover.accept",
  description:
    "On the business's phone, in an open page: the customer (or, for a sign-off, someone present " +
    "for them) accepts exactly what handover.show answered, with a typed name or a drawn " +
    "signature as the business's wording asks. Refused when anything shown changed since " +
    "(`changed`); recorded with the fingerprint and the snapshot, the record's facts set in the " +
    "same write, and the copy emailed to the customer. The page then ends.",
  input: z
    .object({
      fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
      confirmed: z
        .boolean()
        .optional()
        .describe("Where only the customer may agree: they said this is them"),
      typedName: typedNameSchema,
      signature: signatureSchema.optional(),
    })
    .strict(),
  output: decisionOut,
  redact: ["typedName", "signature"],
  auditSummary: (output) => ({ acceptanceId: output.acceptanceId }),
  async handler(input, ctx) {
    return onPhone(ctx, "accepted", input);
  },
});

export const handoverDecline = defineOperation({
  ...handoverCall,
  name: "handover.decline",
  description:
    "On the business's phone, in an open page asking the customer to approve a change: they " +
    "decline it, with a reason if they give one. Recorded as their decision with what they were " +
    "shown; the page then ends.",
  input: z
    .object({
      fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
      confirmed: z.boolean().optional(),
      reason: z.string().trim().min(1).max(1000).optional(),
    })
    .strict(),
  output: decisionOut,
  redact: ["reason"],
  auditSummary: (output) => ({ acceptanceId: output.acceptanceId }),
  async handler(input, ctx) {
    return onPhone(ctx, "declined", input);
  },
});

export const agreementRecordOperations = [
  agreementRecordHandover,
  agreementRecordOffice,
  agreementRecordAcceptances,
  handoverOpen,
  handoverShow,
  handoverAccept,
  handoverDecline,
] as const;
