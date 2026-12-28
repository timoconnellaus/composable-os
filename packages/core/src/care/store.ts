// Photo answers, emergency contacts and care details (stage 178, ADRs 2382 and 2383): the one place
// that reads and writes them. Who may ask is the operations' (operations/care.ts).
import { type CoreDatabase, flag } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

type Db = Kysely<CoreDatabase>;

export const PHOTO_USES = ["app", "ads"] as const;
export type PhotoUse = (typeof PHOTO_USES)[number];

const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !/[\r\n]/.test(text), "One line only");

export const contactSchema = z
  .object({
    firstName: line(100),
    lastName: z.string().trim().max(100).default("").describe("Empty when they gave none"),
    relation: line(80).describe("What they are to the person: Mother, Partner, Friend"),
    phone: line(40).refine(
      (text) => /^\+?[\d\s().-]+$/.test(text) && text.replace(/\D/g, "").length >= 3,
      "Give a phone number",
    ),
  })
  .strict();
export type EmergencyContact = z.infer<typeof contactSchema>;

const words = (what: string) => z.string().trim().max(1000).nullable().describe(what);
export const detailsSchema = z
  .object({
    allergies: words("Allergies, in the parent's words"),
    medicine: words("Medicine, in the parent's words"),
    collect: words("Who can collect them, in the parent's words"),
  })
  .strict();
export type CareDetails = z.infer<typeof detailsSchema>;

/** What somebody answered about each use: null is not asked yet, which is never a yes. */
export type PhotoAnswers = Record<PhotoUse, boolean | null>;
export const NOT_ASKED: PhotoAnswers = { app: null, ads: null };

/**
 * The newest answers of these People. Who is not in the map has given none. A parent's yes for a
 * child ends when they grow up, who is then asked for themselves (ADR 2382); `given` keeps it.
 */
export async function photosOf(
  db: Db,
  personIds: readonly string[],
  now: string,
  given = false,
): Promise<Map<string, PhotoAnswers>> {
  const out = new Map<string, PhotoAnswers>();
  if (!personIds.length) return out;
  const { rows } = await sql<{
    person_id: string;
    use: PhotoUse;
    answer: boolean;
    outgrown: boolean;
  }>`
    SELECT DISTINCT ON (person_id, use) person_id, use, answer,
      answer AND "by" <> 'self'
        AND ("by" = 'guardian' OR core_person_child(person_id, answered_at))
        AND NOT core_person_child(person_id, CAST(${now} AS timestamptz))
        AND NOT EXISTS (SELECT 1 FROM core_agreement_minor m
          WHERE m.person_id = core_photo_consent.person_id) AS outgrown
    FROM core_photo_consent
    WHERE person_id IN ${jsonList(personIds)}
    ORDER BY person_id, use, answered_at DESC, id DESC`.execute(db);
  for (const row of rows) {
    if (!given && flag(row.outgrown)) continue;
    out.set(row.person_id, {
      ...(out.get(row.person_id) ?? NOT_ASKED),
      [row.use]: flag(row.answer),
    });
  }
  return out;
}

export async function contactOf(db: Db, personId: string): Promise<EmergencyContact | null> {
  const row = await db
    .selectFrom("core_emergency_contact")
    .select(["first_name as firstName", "last_name as lastName", "relation", "phone"])
    .where("person_id", "=", personId)
    .executeTakeFirst();
  return row ?? null;
}

export async function detailsOf(db: Db, personId: string): Promise<CareDetails | null> {
  const row = await db
    .selectFrom("core_care_detail")
    .select(["allergies", "medicine", "collect"])
    .where("person_id", "=", personId)
    .executeTakeFirst();
  return row ?? null;
}

type Writer = Pick<HandlerContext, "db" | "write" | "now">;

/** Queues each answer that differs from the newest, and says which were turned from yes to no. */
export async function queuePhotos(
  ctx: Writer,
  personId: string,
  answers: { [Use in PhotoUse]?: boolean | undefined },
  who: { by: "self" | "guardian" | "staff"; personId?: string | null; userId?: string | null },
): Promise<PhotoUse[]> {
  const [counts, given] = await Promise.all([
    photosOf(ctx.db, [personId], ctx.now),
    photosOf(ctx.db, [personId], ctx.now, true),
  ]);
  const before = counts.get(personId) ?? NOT_ASKED;
  const withdrawn: PhotoUse[] = [];
  for (const use of PHOTO_USES) {
    const answer = answers[use];
    if (answer === undefined || answer === before[use]) continue;
    // Photos may be up on a yes that a parent gave and no longer counts.
    if (!answer && given.get(personId)?.[use] === true) withdrawn.push(use);
    ctx.write(
      ctx.db.insertInto("core_photo_consent").values({
        id: newId("photoConsent"),
        person_id: personId,
        use,
        answer,
        by: who.by,
        by_person_id: who.personId ?? null,
        by_user_id: who.userId ?? null,
        answered_at: ctx.now,
      }),
    );
  }
  return withdrawn;
}

export function queueContact(
  ctx: Writer,
  personId: string,
  contact: EmergencyContact | null,
  by: "self" | "guardian" | "staff",
): void {
  if (!contact) {
    ctx.write(ctx.db.deleteFrom("core_emergency_contact").where("person_id", "=", personId));
    return;
  }
  const values = {
    first_name: contact.firstName,
    last_name: contact.lastName,
    relation: contact.relation,
    phone: contact.phone,
    updated_at: ctx.now,
    updated_by: by,
  };
  ctx.write(
    ctx.db
      .insertInto("core_emergency_contact")
      .values({ person_id: personId, ...values })
      .onConflict((oc) => oc.column("person_id").doUpdateSet(values)),
  );
}

export function queueDetails(
  ctx: Writer,
  personId: string,
  details: CareDetails,
  by: "guardian" | "staff",
): void {
  const told = {
    allergies: details.allergies || null,
    medicine: details.medicine || null,
    collect: details.collect || null,
  };
  if (!told.allergies && !told.medicine && !told.collect) {
    ctx.write(ctx.db.deleteFrom("core_care_detail").where("person_id", "=", personId));
    return;
  }
  const values = { ...told, updated_at: ctx.now, updated_by: by };
  ctx.write(
    ctx.db
      .insertInto("core_care_detail")
      .values({ person_id: personId, ...values })
      .onConflict((oc) => oc.column("person_id").doUpdateSet(values)),
  );
}

/**
 * Moves what the merged Person had to the survivor: every photo answer, of which the newest still
 * counts, and a contact and care details where the survivor has none.
 */
export function queueMergeCare(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  const { db } = ctx;
  ctx.write(
    db
      .updateTable("core_photo_consent")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_photo_consent")
      .set({ by_person_id: survivorId })
      .where("by_person_id", "=", mergedId),
    ...(["core_emergency_contact", "core_care_detail"] as const).flatMap((table) => [
      sql`DELETE FROM ${sql.table(table)} WHERE person_id = ${mergedId}
        AND EXISTS (SELECT 1 FROM ${sql.table(table)} s WHERE s.person_id = ${survivorId})`.compile(
        db,
      ),
      sql`UPDATE ${sql.table(table)} SET person_id = ${survivorId}
        WHERE person_id = ${mergedId}`.compile(db),
    ]),
  );
}

/** Deletes what these People had. An answer a parent gave for a child stays, without the parent. */
export function queueEraseCare(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  const { db } = ctx;
  ctx.write(
    db.deleteFrom("core_photo_consent").where("person_id", "in", erased),
    db
      .updateTable("core_photo_consent")
      .set({ by_person_id: null })
      .where("by_person_id", "in", erased),
    db.deleteFrom("core_emergency_contact").where("person_id", "in", erased),
    db.deleteFrom("core_care_detail").where("person_id", "in", erased),
  );
}
