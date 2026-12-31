// Photos, an emergency contact and what a coach needs to know about a child (stage 178, ADRs 2382
// and 2383).
//
//   care.settings              staff (records:read): what the business asks
//   care.updateSettings        admins, a person only
//   me.care.view, .update      a signed-in customer's own, and each child's they act for
//   person.care                staff (records:read), a person only, recorded: one person's; a
//                              child's care details with agreements:health only
//   person.care.update         staff (records:write), a person only: write down what they were told
//   care.listMarks             pack code a person started: marks for a list the pack declares
//   person.careOnList          the same, recorded: one person on that list, in full
//
// No AI, automation or MCP client reads or writes any of it but the settings, and the audit log says
// who read or changed whose, never what it says.
import { sql } from "kysely";
import { z } from "zod";
import { firstNameOf } from "../agreements/copy.ts";
import {
  isMinor,
  NO_PERSON,
  type PersonFacts,
  peopleFacts,
  personFacts,
} from "../agreements/due.ts";
import { agreementManagers } from "../agreements/enforce.ts";
import { healthListOf } from "../agreements/health-list.ts";
import {
  CARE_KEYS,
  type CareSettings,
  careSettingsSchema,
  loadCareSettings,
} from "../care/settings.ts";
import {
  contactOf,
  contactSchema,
  detailsOf,
  detailsSchema,
  NOT_ASKED,
  type PhotoUse,
  photosOf,
  queueContact,
  queueDetails,
  queuePhotos,
} from "../care/store.ts";
import { ForbiddenError, NotFoundError, OperationError, ValidationError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { guestsOfRecord, whoseIdToCheck } from "../guests/shown.ts";
import { locationOfRecord } from "../locations/index.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { holdsPermission } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { rowUserId } from "../users.ts";
import { ownOrDependant, requireSeen } from "./ages.ts";
import { standings } from "./agreement-acceptance.ts";
import { loadNoteKind } from "./note-kind.ts";

const person = z.string().min(1).max(64).describe("The person (per_…)");

const photosOut = z
  .object({
    app: z.boolean().nullable().describe("Photos in the business's app; null: not asked yet"),
    ads: z.boolean().nullable().describe("Photos in ads and social media; null: not asked yet"),
  })
  .describe("Whether photos of them may be used. Not asked yet is never a yes");
const photosIn = z
  .object({ app: z.boolean().optional(), ads: z.boolean().optional() })
  .strict()
  .describe("Whether photos of them may be used, those named only");
const contactOut = z.object({
  firstName: z.string(),
  lastName: z.string(),
  relation: z.string(),
  phone: z.string(),
});
const detailsOut = z.object({
  allergies: z.string().nullable(),
  medicine: z.string().nullable(),
  collect: z.string().nullable().describe("Who can collect them"),
});

const changes = {
  photos: photosIn.optional(),
  contact: contactSchema.nullable().optional().describe("Whom to call; null takes it off"),
  details: detailsSchema.optional().describe("A child's care details, in the parent's words"),
};
/** What was changed, by name, for the audit log. */
const changed = (input: { photos?: unknown; contact?: unknown; details?: unknown }) =>
  (["photos", "contact", "details"] as const).filter((part) => input[part] !== undefined);

// --- Settings -------------------------------------------------------------------------------------

export const careSettings = defineOperation({
  name: "care.settings",
  description:
    "What the business asks people beside its agreements: whether photos of them may be used, whom " +
    "to call in an emergency (off, asked or needed), the kind of note an accident is written as, " +
    "and whether documents may add words by location. Read-only.",
  input: z.object({}),
  output: careSettingsSchema,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  handler: (_input, ctx) => loadCareSettings(ctx.db),
});

export const careUpdateSettings = defineOperation({
  name: "care.updateSettings",
  description:
    "Change what the business asks about photos, emergencies and accidents (care.settings), those " +
    "named only. Turning a question off hides it and keeps what was answered. Admins, and only a " +
    "person: never the assistant, an MCP client or code.",
  input: careSettingsSchema.partial().strict(),
  output: careSettingsSchema,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const before = await loadCareSettings(ctx.db);
    if (input.accidentKind && !(await loadNoteKind(ctx, input.accidentKind))) {
      throw new NotFoundError("noteKind", input.accidentKind);
    }
    const after: CareSettings = { ...before };
    for (const name of Object.keys(CARE_KEYS) as (keyof CareSettings)[]) {
      const value = input[name];
      if (value === undefined || value === before[name]) continue;
      Object.assign(after, { [name]: value });
      const row = {
        value: JSON.stringify(value),
        updated_at: ctx.now,
        updated_by: rowUserId(ctx.user),
      };
      const key = CARE_KEYS[name];
      ctx.write(
        value === null
          ? ctx.db.deleteFrom("core_settings").where("key", "=", key)
          : ctx.db
              .insertInto("core_settings")
              .values({ key, ...row })
              .onConflict((oc) => oc.column("key").doUpdateSet(row)),
      );
      ctx.recordChange({
        object: "settings",
        id: key,
        action: "update",
        before: { value: before[name] },
        after: { value },
      });
    }
    return after;
  },
});

// --- Changing somebody's ---------------------------------------------------------------------------

/** Tells staff to look for what shows somebody who took back their yes. */
async function tellPhotosOff(
  ctx: HandlerContext,
  personId: string,
  uses: readonly PhotoUse[],
): Promise<void> {
  if (!uses.length) return;
  const to = await agreementManagers(ctx);
  if (!to.length) return;
  const name = (await firstNameOf(ctx.db, personId)) || "Someone";
  const where =
    uses.length === 2
      ? "in the app, ads and social media"
      : uses[0] === "app"
        ? "in the app"
        : "in ads and social media";
  const plan = await notifyStatements(
    ctx.db,
    {
      to: to.map((userId) => ({ userId })),
      type: "system.message",
      title: `${name} said no to photos ${where}`,
      body: "Look for photos that show them there and take them down.",
      link: { kind: "record", object: "person", id: personId },
      dedupeKey: `photos-off:${personId}:${ctx.now}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

interface Changes {
  photos?: { app?: boolean | undefined; ads?: boolean | undefined } | undefined;
  contact?: z.infer<typeof contactSchema> | null | undefined;
  details?: z.infer<typeof detailsSchema> | undefined;
}

async function queueChanges(
  ctx: HandlerContext,
  personId: string,
  input: Changes,
  who: { by: "self" | "guardian" | "staff"; personId?: string; userId?: string | null },
): Promise<void> {
  if (!changed(input).length) throw new ValidationError("Say what to change.");
  if (input.photos) {
    await tellPhotosOff(ctx, personId, await queuePhotos(ctx, personId, input.photos, who));
  }
  if (input.contact !== undefined) queueContact(ctx, personId, input.contact, who.by);
  if (input.details) {
    if (who.by === "self" || !isMinor(await personFacts(ctx.db, personId, ctx.now))) {
      throw new ValidationError("Care details are for a child.", { rule: "care_child_only" });
    }
    queueDetails(ctx, personId, input.details, who.by);
  }
}

// --- A signed-in customer --------------------------------------------------------------------------

const mineSchema = z.object({
  personId: z.string(),
  firstName: z.string(),
  self: z.boolean(),
  child: z.boolean(),
  mayChange: z.boolean().describe("False for a child: a parent or guardian answers"),
  photos: photosOut,
  contact: contactOut.nullable(),
  details: detailsOut.nullable().describe("A child's; null when none are given"),
});

async function mine(ctx: HandlerContext, personId: string, self: boolean, facts: PersonFacts) {
  const child = isMinor(facts);
  const [firstName, photos, contact, details] = await Promise.all([
    firstNameOf(ctx.db, personId),
    photosOf(ctx.db, [personId], ctx.now),
    contactOf(ctx.db, personId),
    child ? detailsOf(ctx.db, personId) : null,
  ]);
  return {
    personId,
    firstName,
    self,
    child,
    mayChange: !(self && child),
    photos: photos.get(personId) ?? NOT_ASKED,
    contact,
    details,
  };
}

export const meCareView = defineOperation({
  name: "me.care.view",
  description:
    "What you told the business about photos and emergencies, as a signed-in customer, and what you " +
    "told it about each child you act for: photo answers, whom to call, and a child's allergies, " +
    "medicine and who can collect them. With which of them the business asks for. Read-only.",
  input: z.object({}),
  output: z.object({
    asks: z.object({ photos: z.boolean(), emergency: careSettingsSchema.shape.emergency }),
    people: z.array(mineSchema),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.principal.kind !== "customer") {
      throw new OperationError("internal", "me.care.view is for a customer's call");
    }
    const me = ctx.principal.personId;
    const [settings, family] = await Promise.all([loadCareSettings(ctx.db), ctx.records.family()]);
    const ids = [me, ...family.dependants.map((d) => d.personId)];
    const facts = await peopleFacts(ctx.db, ids, ctx.now);
    return {
      asks: { photos: settings.photos, emergency: settings.emergency },
      people: await Promise.all(
        ids.map((one) => mine(ctx, one, one === me, facts.get(one) ?? NO_PERSON)),
      ),
    };
  },
});

export const meCareUpdate = defineOperation({
  name: "me.care.update",
  description:
    "Change what the business knows about you, as a signed-in customer, or about a child you act " +
    "for: whether photos may be used (each use on its own), whom to call in an emergency, and a " +
    "child's allergies, medicine and who can collect them. Only what is given changes, at once. " +
    "Refused for a child's own account: their parent or guardian answers.",
  input: z
    .object({
      personId: person.optional().describe("A child you act for; out: yourself"),
      ...changes,
    })
    .strict(),
  output: mineSchema,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["photos", "contact", "details"],
  redactResult: ["firstName", "photos", "contact", "details"],
  auditSummary: (output, input) => ({ personId: output.personId, changed: changed(input) }),
  async handler(input, ctx) {
    const { personId, self } = await ownOrDependant(ctx, input.personId);
    const facts = await personFacts(ctx.db, personId, ctx.now);
    if (self && isMinor(facts)) {
      throw new ForbiddenError("Your parent or guardian answers this for you.", {
        rule: "care_guardian",
      });
    }
    const settings = await loadCareSettings(ctx.db);
    if (input.photos && !settings.photos) {
      throw new ForbiddenError("Photo questions are off here.", { rule: "photos_off" });
    }
    if ((input.contact || input.details) && settings.emergency === "off") {
      throw new ForbiddenError("Emergency contacts are off here.", { rule: "emergency_off" });
    }
    if (input.contact === null && settings.emergency === "needed") {
      throw new ValidationError("We need someone to call. Change them instead.", {
        rule: "emergency_contact_needed",
        field: "contact",
      });
    }
    await queueChanges(ctx, personId, input, {
      by: self ? "self" : "guardian",
      personId: ctx.principal.kind === "customer" ? ctx.principal.personId : personId,
    });
    return ctx.afterCommit(() => mine(ctx, personId, self, facts));
  },
});

// --- Staff -------------------------------------------------------------------------------------------

const heldSchema = z.object({
  personId: z.string(),
  child: z.boolean(),
  asks: z.object({ photos: z.boolean(), emergency: careSettingsSchema.shape.emergency }),
  photos: photosOut,
  history: z
    .array(
      z.object({
        use: z.enum(["app", "ads"]),
        answer: z.boolean(),
        by: z.enum(["self", "guardian", "staff"]),
        byName: z.string().nullable().describe("The parent who answered, or who wrote it down"),
        at: z.string(),
      }),
    )
    .describe("Every answer about photos, newest first"),
  contact: contactOut.nullable(),
  details: detailsOut
    .nullable()
    .describe("A child's; null when none are given or seesDetails is false"),
  seesDetails: z
    .boolean()
    .describe("You may read and write down a child's care details (agreements:health)"),
  mayChange: z.boolean(),
});

/** Care details are health information, so away from a class's list they are read as it is. */
const seesDetails = (ctx: HandlerContext) =>
  holdsPermission(ctx.user, ctx.permissionGrants, "agreements:health");

async function held(ctx: HandlerContext, personId: string): Promise<z.infer<typeof heldSchema>> {
  const [facts, settings, photos, contact, details, history] = await Promise.all([
    personFacts(ctx.db, personId, ctx.now),
    loadCareSettings(ctx.db),
    photosOf(ctx.db, [personId], ctx.now),
    contactOf(ctx.db, personId),
    seesDetails(ctx) ? detailsOf(ctx.db, personId) : null,
    ctx.db
      .selectFrom("core_photo_consent as c")
      .leftJoin("core_person as p", "p.id", "c.by_person_id")
      .leftJoin("core_user as u", "u.id", "c.by_user_id")
      .select(["c.use", "c.answer", "c.by", "c.answered_at", "p.display_name", "u.name"])
      .where("c.person_id", "=", personId)
      .orderBy("c.answered_at", "desc")
      .orderBy("c.id", "desc")
      .limit(100)
      .execute(),
  ]);
  const child = isMinor(facts);
  return {
    personId,
    child,
    asks: { photos: settings.photos, emergency: settings.emergency },
    photos: photos.get(personId) ?? NOT_ASKED,
    history: history.map((row) => ({
      use: row.use,
      answer: Boolean(row.answer),
      by: row.by,
      byName: row.by === "guardian" ? row.display_name : row.by === "staff" ? row.name : null,
      at: row.answered_at,
    })),
    contact,
    // Somebody who has turned 18 since says themselves what staff may know (ADR 2383).
    details: child ? details : null,
    seesDetails: seesDetails(ctx),
    mayChange: holdsPermission(ctx.user, ctx.permissionGrants, "records:write"),
  };
}

const whoseSummary = (output: { personId: string }) => ({ personId: output.personId });

export const personCare = defineOperation({
  name: "person.care",
  description:
    "Whom to call for a person in an emergency, what they answered about photos and when, and a " +
    "child's allergies, medicine and who can collect them (only with agreements:health). Only for a " +
    "person on the staff who may see them, in the app: never the assistant, an MCP client, an automation or code. Every read " +
    "is recorded: whose, never what. Read-only.",
  input: z.object({ personId: person }),
  output: heldSchema,
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  auditReads: true,
  auditSummary: whoseSummary,
  redactResult: ["photos", "history", "contact", "details"],
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    return held(ctx, input.personId);
  },
});

export const personCareUpdate = defineOperation({
  name: "person.care.update",
  description:
    "Write down what a person, or a child's parent, told you: a photo answer, whom to call, or a " +
    "child's care details (only with agreements:health). Kept as written by you. Only a person on " +
    "the staff: never the " +
    "assistant, an MCP client, an automation or code.",
  input: z.object({ personId: person, ...changes }).strict(),
  output: heldSchema,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  redact: ["photos", "contact", "details"],
  redactResult: ["photos", "history", "contact", "details"],
  auditSummary: (output, input) => ({ personId: output.personId, changed: changed(input) }),
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    // Written over what is there, so only by somebody who can read it.
    if (input.details && !seesDetails(ctx)) {
      throw new ForbiddenError("Only staff who can read health answers write these down.", {
        rule: "care_details_health",
      });
    }
    await queueChanges(ctx, input.personId, input, { by: "staff", userId: ctx.user.id });
    return ctx.afterCommit(() => held(ctx, input.personId));
  },
});

// --- A list a pack declares -------------------------------------------------------------------------

const onList = {
  records: z
    .string()
    .min(1)
    .max(80)
    .describe("The calling pack's object that declares healthNotes (bookings.booking)"),
  value: z.string().min(1).max(64).describe("The list's own record (the class's id)"),
};

/**
 * The People on a list the calling pack declares (`healthNotes`, ADR 0643), read by the host from
 * the list's own record, and where it is. For a tool a person called themselves only. `there` leaves
 * out who cancelled or waits for a place.
 */
async function peopleOnList(
  ctx: HandlerContext,
  input: { records: string; value: string },
  only: "all" | "there" = "all",
) {
  const caller = ctx.extension;
  if (!caller?.tool?.startedBy || caller.tool.startedByApproval) {
    throw new ForbiddenError("This is for a person on the staff to see");
  }
  const target = healthListOf(input.records);
  if (!target || target.object.extension !== caller.id) {
    throw new ForbiddenError("This is read for a list the calling pack declares only");
  }
  const parent = await sql<Record<string, unknown>>`SELECT * FROM ${sql.table(target.parent.source)}
    WHERE id = ${input.value}`.execute(ctx.db);
  const record = parent.rows[0];
  if (!record) throw new NotFoundError(target.parent.name, input.value);
  const { rows } = await sql<{ p: string | null }>`SELECT DISTINCT
      ${sql.ref(target.personColumn)} AS p FROM ${sql.table(target.object.source)}
    WHERE ${sql.ref(target.listColumn)} = ${input.value}
      ${only === "there" ? stateIsThere(target.object) : sql``} LIMIT 500`.execute(ctx.db);
  return {
    ids: rows.flatMap((r) => (typeof r.p === "string" && r.p ? [r.p] : [])),
    location: await locationOfRecord(ctx, target.parent, record),
  };
}

/** The states that put somebody on the list: those that hold a place, or else that book them. */
function stateIsThere(object: ObjectDefinition) {
  const states = object.states;
  const field = states && object.fields.find((f) => f.name === states.field);
  const column = field ? viewColumnOf(field) : null;
  const there = object.claims?.confirmed ?? object.personRules?.enter;
  return column && there ? sql`AND ${sql.ref(column)} IN ${jsonList(there)}` : sql``;
}

const notPack = {
  permission: "records:read",
  risk: "read",
  actors: ["extension"] as ["extension"],
  mcp: { expose: false },
  auditReads: true,
} as const;

export const careListMarks = defineOperation({
  ...notPack,
  name: "care.listMarks",
  description:
    "For a list a pack declares (healthNotes on its object: a class's bookings): marks for each " +
    "person on that list's own record. Whether photos of them may be used, whether something is " +
    "still to sign or to witness, and whether there is an emergency contact or a child's care " +
    "details to open (person.careOnList), never what they say; who brings a guest, and whose ID " +
    "to check for want of a photo. Pack code inside a tool a person " +
    "called themselves only; every call is audited. Read-only.",
  input: z.object(onList),
  output: z.object({
    marks: z.array(
      z.object({
        personId: z.string(),
        photos: photosOut.nullable().describe("Null when the business does not ask"),
        sign: z.enum(["due", "witness"]).nullable().describe("What a signature still waits for"),
        contact: z.boolean().describe("There is someone to call"),
        details: z.boolean().describe("There are care details for this child"),
        guestOf: z.string().nullable().describe("Who brings them, for somebody's guest"),
        checkId: z.boolean().describe("No photo is held of a guest, or of who said no to one"),
      }),
    ),
  }),
  auditSummary: (output, input) => ({ ...input, count: output.marks.length }),
  redactResult: ["marks"],
  async handler(input, ctx) {
    const { ids, location } = await peopleOnList(ctx, input);
    if (!ids.length) return { marks: [] };
    const wanted = jsonList(ids);
    const [guests, settings, facts, photos, contacts, details] = await Promise.all([
      guestsOfRecord(ctx.db, input.value),
      loadCareSettings(ctx.db),
      peopleFacts(ctx.db, ids, ctx.now),
      photosOf(ctx.db, ids, ctx.now),
      ctx.db
        .selectFrom("core_emergency_contact")
        .select("person_id")
        .where("person_id", "in", wanted)
        .execute(),
      ctx.db
        .selectFrom("core_care_detail")
        .select("person_id")
        .where("person_id", "in", wanted)
        .execute(),
    ]);
    const [stands, unseen] = await Promise.all([
      standings(ctx, facts, { location, takingPart: true }),
      whoseIdToCheck(ctx.db, ids, new Set(guests.keys()), ctx.now),
    ]);
    return {
      marks: ids.map((personId) => {
        const documents = stands.get(personId)?.documents ?? [];
        return {
          personId,
          photos: settings.photos ? (photos.get(personId) ?? NOT_ASKED) : null,
          sign: documents.some((d) => d.status === "due")
            ? ("due" as const)
            : documents.some((d) => d.toWitness)
              ? ("witness" as const)
              : null,
          contact: contacts.some((c) => c.person_id === personId),
          details:
            isMinor(facts.get(personId) ?? NO_PERSON) &&
            details.some((c) => c.person_id === personId),
          guestOf: guests.get(personId) ?? null,
          checkId: unseen.has(personId),
        };
      }),
    };
  },
});

export const personCareOnList = defineOperation({
  ...notPack,
  name: "person.careOnList",
  description:
    "Whom to call in an emergency for one person on a list a pack declares (a class's bookings), " +
    "and a child's allergies, medicine and who can collect them. Pack code inside a tool a person " +
    "called themselves only, for somebody on that list now; every read is recorded: whose, never " +
    "what. Read-only.",
  input: z.object({ ...onList, personId: person }),
  output: z.object({
    personId: z.string(),
    contact: contactOut.nullable(),
    details: detailsOut.nullable(),
  }),
  auditSummary: (_output, input) => ({ ...input }),
  redactResult: ["contact", "details"],
  async handler(input, ctx) {
    const { ids } = await peopleOnList(ctx, input, "there");
    if (!ids.includes(input.personId)) throw new NotFoundError("person", input.personId);
    const [facts, contact, details] = await Promise.all([
      personFacts(ctx.db, input.personId, ctx.now),
      contactOf(ctx.db, input.personId),
      detailsOf(ctx.db, input.personId),
    ]);
    return { personId: input.personId, contact, details: isMinor(facts) ? details : null };
  },
});

export const careOperations = [
  careSettings,
  careUpdateSettings,
  meCareView,
  meCareUpdate,
  personCare,
  personCareUpdate,
  careListMarks,
  personCareOnList,
] as const;
