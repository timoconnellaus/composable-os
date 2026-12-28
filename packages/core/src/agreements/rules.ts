// What a business changes about a document without a new version (stage 178, ADR 2380): how long a
// signature lasts, who is asked, whether staff witness it, the document it is signed with and the
// locations it is asked at. A document with no row reads as before the stage: for ever, everyone,
// no witness, everywhere.
import { type CoreDatabase, flag, jsonColumn } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { jsonList } from "../records/common.ts";

type Db = Kysely<CoreDatabase>;

/** The two moments a business may ask for a document at the door (ADR 0641's points). */
export const DOOR_POINT = "door";
export const ALONE_POINT = "door_alone";

/** What somebody is to the business. A child is asked as what they are, and a parent signs. */
export const ASKED_OF = ["members", "visitors", "guests", "watchers"] as const;
export type AskedOf = (typeof ASKED_OF)[number];

/** What a new waiver starts with; a document written before the stage has no rule. */
export const NEW_WAIVER = {
  lastsMonths: 12,
  asks: ["members", "visitors", "guests"] as readonly AskedOf[],
};

/** Whether documents may be a part of another, or for some locations only: off with no row. */
export const PLACES_SETTING = "agreement_places";

/** How long before a signature runs out its person is told, and may sign again. */
export const ENDS_SOON_DAYS = 14;

export interface DocumentRule {
  lastsMonths: number | null;
  asks: readonly AskedOf[] | null;
  /** Staff witness what is signed from this moment on; null: nobody does. */
  witnessFrom: string | null;
  partOf: string | null;
  places: ReadonlySet<string>;
}

const NO_RULE: DocumentRule = {
  lastsMonths: null,
  asks: null,
  witnessFrom: null,
  partOf: null,
  places: new Set(),
};

/**
 * The rules of these documents, by id. A part lasts, asks and is witnessed as the document it is
 * signed with; only where it is asked is its own.
 */
export async function loadRules(
  db: Db,
  ids: readonly string[],
): Promise<(id: string) => DocumentRule> {
  if (!ids.length) return () => NO_RULE;
  const wanted = jsonList(ids);
  const [rows, places] = await Promise.all([
    db
      .selectFrom("core_agreement_rule")
      .select(["document_id", "lasts_months", "asks", "witness_from", "part_of"])
      .where((eb) =>
        eb.or([
          eb("document_id", "in", wanted),
          eb(
            "document_id",
            "in",
            eb
              .selectFrom("core_agreement_rule as part")
              .select("part.part_of")
              .where("part.document_id", "in", wanted)
              .where("part.part_of", "is not", null)
              .$castTo<{ part_of: string }>(),
          ),
        ]),
      )
      .execute(),
    db
      .selectFrom("core_agreement_place")
      .select(["document_id", "location_id"])
      .where("document_id", "in", wanted)
      .execute(),
  ]);
  const byId = new Map(rows.map((row) => [row.document_id, row]));
  return (id) => {
    const own = byId.get(id);
    const from = own?.part_of ? byId.get(own.part_of) : own;
    return {
      lastsMonths: from?.lasts_months == null ? null : Number(from.lasts_months),
      asks: from ? (jsonColumn(from.asks) as AskedOf[]) : null,
      witnessFrom: from?.witness_from ?? null,
      partOf: own?.part_of ?? null,
      places: new Set(places.filter((p) => p.document_id === id).map((p) => p.location_id)),
    };
  };
}

/**
 * The last day of `months` from `day` (both YYYY-MM-DD): the same day of the month, or the last of a
 * shorter one. 12 months from 29 February is 28 February.
 */
export function endsAfter(day: string, months: number): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(date, last));
  return first.toISOString().slice(0, 10);
}

/** `day` moved by `days`. */
export function dayAfter(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whether extra words by location are turned on. */
export async function placesOn(db: Db): Promise<boolean> {
  const { rows } = await sql<{ on: boolean }>`SELECT value = 'true'::jsonb AS on
    FROM core_settings WHERE key = ${PLACES_SETTING}`.execute(db);
  return flag(rows[0]?.on ?? false);
}

/**
 * Whether a signature runs out within two weeks and nobody was emailed about it. From eight in the
 * morning, so that nobody's phone goes at midnight. `at` is the moment it is asked.
 */
export const endingSoon = (at: string) => sql<boolean>`a.ends_on
    BETWEEN core_business_day(CAST(${at} AS timestamptz))
      AND core_business_day(CAST(${at} AS timestamptz) - interval '8 hours') + ${ENDS_SOON_DAYS}::int
  AND a.erased_at IS NULL AND a.person_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM core_waiver_mail m WHERE m.what = 'ends' AND m.subject_id = a.id)`;
