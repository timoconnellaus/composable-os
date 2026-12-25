// A person's date of birth (stage 144, ADR 2040): the one reader and writer of
// `core_person_birth_date` (migration 2240). The full date is never a field of Person: no view,
// list, filter, search, export, dashboard or assistant reads it, and the audit log says that it was
// set, changed or removed, never the date. What the rest of the platform is told is an age.
//
// The day and month stay on the Person (ADR 0803: a birthday message needs them). Setting the date
// sets them, and while a date is held they change only with it, so the two never disagree.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.ts";
import { type Birthday, queueSetBirthday } from "../journeys/birthday.ts";
import type { HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts, parseLocalDate } from "../time/local.ts";
import { ageOn } from "./dates.ts";

type Db = Kysely<CoreDatabase>;

/** The field a change of the date is recorded under: whether one is held, never what it is. */
export const BIRTH_DATE_FIELD = "birthDate";

export type GivenBy = "person" | "guardian" | "staff";
export interface HeldBirthDate {
  birthDate: string;
  givenBy: GivenBy;
}

/** The dates of birth held for these People, by id. Host code only: an operation decides who is told. */
export async function birthDatesOf(
  db: Db,
  personIds: readonly string[],
): Promise<Map<string, HeldBirthDate>> {
  if (!personIds.length) return new Map();
  const rows = await db
    .selectFrom("core_person_birth_date")
    .select(["person_id", "birth_date", "given_by"])
    .where("person_id", "in", [...new Set(personIds)])
    .execute();
  return new Map(
    rows.map((row) => [row.person_id, { birthDate: row.birth_date, givenBy: row.given_by }]),
  );
}

export async function birthDateOf(db: Db, personId: string): Promise<HeldBirthDate | null> {
  return (await birthDatesOf(db, [personId])).get(personId) ?? null;
}

/** The business's own day at an instant, in `zone` or the organisation's zone. */
export async function businessDayAt(db: Db, at: string, zone?: string | null): Promise<string> {
  return localParts(at, zone || (await loadGeneralSettings(db)).timezone).date;
}

/**
 * How old a person is on a day (`YYYY-MM-DD`), in whole years, or null when no date of birth is
 * held. The platform's one way to ask someone's age.
 */
export async function personAgeOn(db: Db, personId: string, day: string): Promise<number | null> {
  const held = await birthDateOf(db, personId);
  return held ? ageOn(held.birthDate, day) : null;
}

/** A date's day and month, as the Person's birthday. */
export function birthdayFrom(birthDate: string): Birthday {
  const parts = parseLocalDate(birthDate);
  if (!parts) throw new RangeError("Not a date");
  return { day: parts.day, month: parts.month };
}

/**
 * Queues setting a person's date of birth (null removes it), and their birthday's day and month
 * with it. `birthday` is the one they have now. Removing the date leaves the birthday as it is.
 */
export async function queueSetBirthDate(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  record: HandlerContext["recordChange"],
  input: {
    personId: string;
    before: HeldBirthDate | null;
    after: string | null;
    birthday: Birthday | null;
    givenBy: GivenBy;
    setBy: string | null;
  },
): Promise<boolean> {
  const { personId, before, after } = input;
  if ((before?.birthDate ?? null) === after) return false;
  if (after !== null && after > (await businessDayAt(ctx.db, ctx.now))) {
    throw new ValidationError("A date of birth cannot be in the future", {
      field: "birthDate",
      rule: "birth_date_future",
    });
  }
  const table = "core_person_birth_date" as const;
  if (after === null) {
    ctx.write(ctx.db.deleteFrom(table).where("person_id", "=", personId));
  } else {
    const values = {
      birth_date: after,
      given_by: input.givenBy,
      set_by: input.setBy,
      set_at: ctx.now,
    };
    // One given meanwhile fails the batch: the first insert wins, never overwritten unseen.
    ctx.write(
      before
        ? ctx.db.updateTable(table).set(values).where("person_id", "=", personId)
        : ctx.db.insertInto(table).values({ person_id: personId, ...values }),
    );
    queueSetBirthday(ctx, record, personId, input.birthday, birthdayFrom(after));
  }
  record({
    object: "person",
    id: personId,
    action: "update",
    before: { [BIRTH_DATE_FIELD]: before ? "held" : null },
    after: { [BIRTH_DATE_FIELD]: after === null ? null : before ? "changed" : "held" },
  });
  return true;
}

/** Refuses a birthday other than the date of birth's own while one is held. */
export async function assertBirthdayMatchesDate(
  db: Db,
  personId: string,
  birthday: Birthday | null,
): Promise<void> {
  const held = await birthDateOf(db, personId);
  if (!held) return;
  const own = birthdayFrom(held.birthDate);
  if (birthday && birthday.day === own.day && birthday.month === own.month) return;
  throw new ConflictError(
    "Their date of birth is held, and the birthday comes from it: change the date of birth instead.",
    { rule: "birth_date_held", personId },
  );
}

/**
 * A merge's date of birth: the survivor's, or the duplicate's when the survivor has none, with who
 * gave it. The survivor's row is written by the caller's batch; the duplicate's goes. Only a person
 * may merge one away or across: it can change who is a child.
 */
export async function planMergeBirthDate(
  ctx: Pick<HandlerContext, "db" | "actor">,
  survivorId: string,
  mergedId: string,
): Promise<{ birthDate: string | null; queue: (write: HandlerContext["write"]) => void }> {
  const held = await birthDatesOf(ctx.db, [survivorId, mergedId]);
  const own = held.get(survivorId) ?? null;
  const theirs = held.get(mergedId) ?? null;
  if (theirs && ctx.actor !== "human" && theirs.birthDate !== own?.birthDate) {
    throw new ForbiddenError(
      "Someone's date of birth would change or be lost: only a person may merge these two",
      { rule: "merge_birth_date" },
    );
  }
  return {
    birthDate: (own ?? theirs)?.birthDate ?? null,
    queue(write) {
      if (!theirs) return;
      const table = ctx.db;
      write(
        own
          ? table.deleteFrom("core_person_birth_date").where("person_id", "=", mergedId)
          : table
              .updateTable("core_person_birth_date")
              .set({ person_id: survivorId })
              .where("person_id", "=", mergedId),
      );
    },
  };
}
