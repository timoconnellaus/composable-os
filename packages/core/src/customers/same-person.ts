// Who somebody is, from what is typed about them (ADR 2303, ADR 2411): the same address, the same
// mobile, or the same name and date of birth. Two ways to ask it:
//
//   peopleTyped   everyone on file who could be them, before they are on file themselves
//   codesOf       what was typed, as codes that find the same details again. An address may be on
//                 file for somebody else, and what a stranger types is not written on that Person as
//                 fact, so it is kept as codes beside whatever is counted (a guest's visit)
//
// `core_same_people` (migration 2500) answers the same for a Person already on file.
import { sha256Hex } from "@composable-os/db/digest";
import { sql } from "kysely";
import { birthdayFrom } from "../ages/store.ts";
import { personNameKey } from "../duplicates/normalise.ts";
import type { HandlerContext } from "../operation.ts";
import { peopleHoldingMobile } from "../texts/history.ts";
import { foldAddress, foldedSql } from "./accounts.ts";

type Db = HandlerContext["db"];

export interface Given {
  email?: string | null;
  mobile?: string | null;
  name?: string | null;
  birthDate?: string | null;
}
/** All of it, as a form for a first visit asks. */
export type Typed = { [K in keyof Given]-?: string };

/**
 * Everyone on file who could be who gave this. A mobile shared by people whose dates of birth differ
 * is a family's, and a name says nothing without one.
 */
export async function peopleTyped(db: Db, given: Given): Promise<string[]> {
  const mobiles = given.mobile ? [...(await peopleHoldingMobile(db, given.mobile))] : [];
  const email = given.email ? (foldAddress(given.email) ?? given.email) : null;
  const born = given.birthDate ?? null;
  const key = born && given.name ? personNameKey(given.name) : null;
  const { month, day } = born ? birthdayFrom(born) : { month: null, day: null };
  const { rows } = await sql<{ id: string }>`
    SELECT e.person_id AS id FROM core_person_emails e
      WHERE ${foldedSql("e.email")} = CAST(${email} AS text)
    UNION SELECT p.id FROM core_person p
      LEFT JOIN core_person_birth_date b ON b.person_id = p.id
      WHERE p.id IN (${mobiles.length ? sql.join(mobiles) : sql`NULL`})
        AND (b.birth_date IS NULL OR CAST(${born} AS date) IS NULL
          OR b.birth_date = CAST(${born} AS date))
    UNION SELECT p.id FROM core_person p
      LEFT JOIN core_person_birth_date b ON b.person_id = p.id
      WHERE p.name_key = CAST(${key} AS text) AND p.name_key <> ''
        AND (b.birth_date = CAST(${born} AS date)
          OR (b.birth_date IS NULL AND p.birth_day = CAST(${day} AS bigint)
            AND p.birth_month = CAST(${month} AS bigint)))
    LIMIT 200`.execute(db);
  return rows.map((row) => row.id);
}

/** The last nine digits: as `peopleHoldingMobile` compares one the business's countries can't read. */
const mobileTail = (number: string) => number.replace(/\D/g, "").slice(-9);

/**
 * What somebody gives, as codes that find the same details again: the address folded, and each
 * mobile and the name with the date of birth (a mobile alone may be a family's). `what` is what they
 * are kept for: codes of one thing never match another's.
 */
export async function codesOf(
  what: string,
  given: {
    emails: readonly string[];
    mobiles: readonly string[];
    name: string | null;
    birthDate: string | null;
  },
): Promise<string[]> {
  const { birthDate } = given;
  const name = given.name ? personNameKey(given.name) : null;
  const parts = [
    ...given.emails.map((email) => `email:${foldAddress(email) ?? email}`),
    ...(birthDate
      ? [
          ...given.mobiles
            .map(mobileTail)
            .filter((tail) => tail.length >= 8)
            .map((tail) => `mobile:${tail}:${birthDate}`),
          ...(name ? [`name:${name}:${birthDate}`] : []),
        ]
      : []),
  ];
  return Promise.all([...new Set(parts)].map((part) => sha256Hex(`${what}:${part}`)));
}

/** The same of a Person's own details on file. */
export async function codesOfPerson(
  db: Db,
  what: string,
  personId: string,
  birthDate: string | null,
): Promise<string[]> {
  const [emails, phones, person] = await Promise.all([
    db
      .selectFrom("core_person_emails")
      .select("email")
      .where("person_id", "=", personId)
      .limit(20)
      .execute(),
    db
      .selectFrom("core_person_phones")
      .select("number")
      .where("person_id", "=", personId)
      .limit(20)
      .execute(),
    db
      .selectFrom("core_person")
      .select("display_name")
      .where("id", "=", personId)
      .executeTakeFirst(),
  ]);
  return codesOf(what, {
    emails: emails.map((row) => row.email),
    mobiles: phones.map((row) => row.number),
    name: person?.display_name ?? null,
    birthDate,
  });
}
