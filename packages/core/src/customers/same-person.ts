// Who on file could be the person who typed these details: the address, the mobile, or the name with
// the date of birth, as everything counted once a person is (ADR 2303). For the host's own checks: a
// visitor is never told what matched, nor that anything did.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { birthdayFrom } from "../ages/store.ts";
import { personNameKey } from "../duplicates/normalise.ts";
import { peopleHoldingMobile } from "../texts/history.ts";
import { foldAddress, foldedSql } from "./accounts.ts";

export interface Typed {
  name: string;
  email: string;
  mobile: string;
  birthDate: string;
}

/**
 * Everyone on file who could be who typed this: the address folded, the mobile, or the name with
 * the date of birth. A mobile shared by people whose dates of birth differ is a family's.
 */
export async function peopleTyped(db: Kysely<CoreDatabase>, typed: Typed): Promise<string[]> {
  const mobiles = [...(await peopleHoldingMobile(db, typed.mobile))];
  const key = personNameKey(typed.name);
  const { month, day } = birthdayFrom(typed.birthDate);
  const { rows } = await sql<{ id: string }>`
    SELECT e.person_id AS id FROM core_person_emails e
      WHERE ${foldedSql("e.email")} = ${foldAddress(typed.email) ?? typed.email}
    UNION SELECT p.id FROM core_person p
      LEFT JOIN core_person_birth_date b ON b.person_id = p.id
      WHERE p.id IN (${mobiles.length ? sql.join(mobiles) : sql`NULL`})
        AND (b.birth_date IS NULL OR b.birth_date = CAST(${typed.birthDate} AS date))
    UNION SELECT p.id FROM core_person p
      LEFT JOIN core_person_birth_date b ON b.person_id = p.id
      WHERE p.name_key = ${key ?? ""} AND p.name_key <> ''
        AND (b.birth_date = CAST(${typed.birthDate} AS date)
          OR (b.birth_date IS NULL AND p.birth_day = ${day} AND p.birth_month = ${month}))
    LIMIT 200`.execute(db);
  return rows.map((row) => row.id);
}
