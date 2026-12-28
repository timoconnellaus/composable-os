// Whose way in may have changed since the doors were last told (stage 190, ADR 2501). Asked each
// minute that a door is on. It errs on the side of asking again: naming someone whose answer turns
// out the same costs a few reads, and missing someone leaves a door open to them until the list is
// next worked out anyway (list.ts, AGAIN_HOURS). A new thing "may they come in" reads adds itself
// here: a table by its own time, or a pack's record, which the audit names by itself.
import type { CoreDatabase } from "@composable-os/db";
import { sha256Hex } from "@composable-os/db/digest";
import { type Kysely, sql } from "kysely";
import { attachedDocuments } from "../agreements/due.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { GUESTS_SETTING } from "../guests/settings.ts";
import { HEALTH_SETTING } from "../health/settings.ts";
import { mainLocation } from "../locations/home.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOwingHold } from "../owing/hold-settings.ts";
import { jsonList } from "../records/common.ts";
import { extensionSettingValues, pathTarget } from "../records/windows.ts";
import { loadTimezone } from "../settings.ts";
import type { HostDoor } from "./link.ts";
import type { ListFacts } from "./list.ts";
import { ALONE_POINT, DOOR_POINT } from "./may.ts";
import { planSources } from "./settings.ts";

/** The most changed records read at once; with more, everybody is asked about again. */
const CHANGES_READ = 2000;
/** What was written with a time a little before it was committed is still seen. */
const OVERLAP_MS = 2 * 60_000;
const DAY_MS = 86_400_000;

export interface Changed {
  everybody: boolean;
  people: string[];
}

const EVERYBODY: Changed = { everybody: true, people: [] };

/**
 * Who, of the people the doors know, had something of theirs change since `since`. `extra`: whoever
 * else is affected by them (a parent's debt, a payer's), named too.
 */
export async function changedSince(ctx: HandlerContext, since: string | null): Promise<Changed> {
  if (!since || Date.parse(ctx.now) - Date.parse(since) > DAY_MS) return EVERYBODY;
  const from = new Date(Date.parse(since) - OVERLAP_MS).toISOString();
  const { rows: changes } = await sql<{ object: string; id: string; people: string[] | null }>`
    SELECT c.object_type AS object, c.record_id AS id,
      ARRAY(SELECT DISTINCT m[1] FROM regexp_matches(CAST(c.diff AS text),
        '(per_[0-9A-HJKMNP-TV-Z]{26})', 'g') m) AS people
    FROM (SELECT * FROM core_audit_changes ORDER BY id DESC LIMIT ${CHANGES_READ + 1}) c
    WHERE c.at >= CAST(${from} AS timestamptz)`.execute(ctx.db);
  const many = changes.length > CHANGES_READ;
  const byObject = new Map<string, string[]>();
  const people = new Set<string>();
  for (const row of changes) {
    if (row.object === "person") people.add(row.id);
    else byObject.set(row.object, [...(byObject.get(row.object) ?? []), row.id]);
    for (const id of row.people ?? []) people.add(id);
  }
  for (const [name, ids] of byObject) {
    for (const id of await peopleOf(ctx, name, ids)) people.add(id);
  }
  for (const id of await ownChanges(ctx.db, from)) people.add(id);
  for (const id of await comeWith(ctx.db, [...people])) people.add(id);
  // What decides for everybody: a plan's own terms, what counts as having a level. Whoever has a
  // change of their own as well is still named, because they are told before the rest.
  const everybody = many || [...byObject.keys()].some(decidesForAll);
  return { everybody, people: await known(ctx.db, [...people]) };
}

function decidesForAll(name: string): boolean {
  const object = getObject(name);
  return (
    Boolean(object?.needed) ||
    planSources().some((s) => s.plan.name === name) ||
    closing().some((c) => c.objects.includes(name))
  );
}

/**
 * What says when checking oneself in closes (ADR 2331): each pack's settings for it, and the kinds
 * of thing with a number of their own (a class type, which a booking names through its class).
 */
function closing(): { ext: string; settings: string[]; objects: string[] }[] {
  return listObjects().flatMap((object) => {
    const closes = object.personRules?.came?.closes;
    if (!closes?.length || !object.extension) return [];
    const said = JSON.stringify(closes);
    const named = (pattern: RegExp) => [...said.matchAll(pattern)].map((m) => m[1] as string);
    const paths = named(/"(\w+(?:\.\w+)+)\.\w+"/g);
    return [
      {
        ext: object.extension,
        settings: [...new Set(named(/"setting":"(\w+)"/g))].sort(),
        objects: [...new Set(paths.flatMap((path) => pathTarget(object, path) ?? []))],
      },
    ];
  });
}

/** The settings that say when checking in closes, and each location's own. */
async function closingSettings(db: Kysely<CoreDatabase>): Promise<unknown[]> {
  return Promise.all(
    closing().map(async ({ ext, settings }) => {
      const [values, own] = await Promise.all([
        extensionSettingValues(db, ext),
        db
          .selectFrom("core_location_value")
          .select(["location_id", "field", "value"])
          .where("owner", "=", ext)
          .where("record_id", "=", "")
          .where("field", "in", jsonList(settings))
          .orderBy("location_id")
          .orderBy("field")
          .execute(),
      ]);
      return [settings.map((name) => values[name] ?? null), own];
    }),
  );
}

const column = (object: ObjectDefinition, name: string | undefined) =>
  object.fields.find((f) => f.name === name)?.column;

/** Whom a pack's changed records are about: their own person, or whoever is booked into them. */
async function peopleOf(
  ctx: HandlerContext,
  name: string,
  ids: readonly string[],
): Promise<string[]> {
  // biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase.
  const db = ctx.db as Kysely<any>;
  const out: string[] = [];
  const read = async (table: string | undefined, person: string | undefined, by: string) => {
    if (!table || !person) return;
    // In the Trash too: a booking taken away is a change to whose it was.
    const rows = await db
      .selectFrom(table)
      .select(sql<string | null>`${sql.ref(person)}`.as("person"))
      .distinct()
      .where(sql.ref(by), "in", jsonList(ids))
      .execute();
    for (const row of rows) if (row.person) out.push(row.person);
  };
  const object = getObject(name);
  for (const field of object?.fields ?? []) {
    if (field.options?.to === "person") await read(objectTableOf(name), field.column, "id");
  }
  for (const other of listObjects()) {
    const rules = other.personRules;
    const via = rules?.at.includes(".") ? rules.at.split(".")[0] : undefined;
    const link = via ? other.fields.find((f) => f.name === via) : undefined;
    if (!rules || !link?.column || link.options?.to !== name) continue;
    await read(objectTableOf(other.name), column(other, rules.person), link.column);
  }
  return out;
}

/** Whose bookings name one of these people as the adult who comes with them, who checks in first. */
async function comeWith(db: Kysely<CoreDatabase>, adults: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  if (!adults.length) return out;
  for (const object of listObjects()) {
    const table = objectTableOf(object.name);
    const adult = column(object, object.agesOf?.adult?.with);
    const person = column(object, object.agesOf?.person);
    if (!table || !adult || !person) continue;
    // biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase.
    const rows = await (db as Kysely<any>)
      .selectFrom(table)
      .select(sql<string | null>`${sql.ref(person)}`.as("person"))
      .distinct()
      .where(sql.ref(adult), "in", jsonList(adults))
      .execute();
    for (const row of rows) if (row.person) out.push(row.person);
  }
  return out;
}

/** What the host keeps of people in tables of its own, each by its own time. */
async function ownChanges(db: Kysely<CoreDatabase>, from: string): Promise<string[]> {
  const at = sql`CAST(${from} AS timestamptz)`;
  const { rows } = await sql<{ id: string | null }>`
    SELECT person_id AS id FROM core_person_stop WHERE set_at >= ${at} OR ended_at >= ${at}
    UNION SELECT person_id FROM core_health_check
      WHERE opened_at >= ${at} OR waiting_since >= ${at} OR decided_at >= ${at}
    UNION SELECT person_id FROM core_visit WHERE created_at >= ${at}
    UNION SELECT person_id FROM core_guest_visit WHERE updated_at >= ${at}
    UNION SELECT g.person_id FROM core_person_stop s JOIN core_guest_visit g ON g.member_id = s.person_id
      WHERE (s.set_at >= ${at} OR s.ended_at >= ${at})
        AND g.state IN ('coming', 'came') AND g.ends_at > ${at}
    UNION SELECT g.person_id FROM core_visit v JOIN core_guest_visit g ON g.member_id = v.person_id
      WHERE v.created_at >= ${at} AND g.state IN ('coming', 'came') AND g.ends_at > ${at}
    UNION SELECT unnest(ARRAY[holder_person_id, payer_person_id]) FROM core_subscription
      WHERE updated_at >= ${at}
    UNION SELECT s.holder_person_id FROM core_subscription_change c JOIN core_subscription s
      ON s.id = c.subscription_id WHERE c.kind = 'pause' AND c.updated_at >= ${at}
    UNION SELECT person_id FROM core_allowance WHERE updated_at >= ${at}
    UNION SELECT a.person_id FROM core_allowance_period p JOIN core_allowance a
      ON a.object_type = p.object_type AND a.record_id = p.record_id WHERE p.updated_at >= ${at}
    UNION SELECT person_id FROM core_agreement_acceptance
      WHERE accepted_at >= ${at} OR erased_at >= ${at}
    UNION SELECT a.person_id FROM core_agreement_witness w JOIN core_agreement_acceptance a
      ON a.id = w.acceptance_id WHERE w.witnessed_at >= ${at}
    UNION SELECT person_id FROM core_agreement_link WHERE created_at >= ${at} OR signed_at >= ${at}
    UNION SELECT person_id FROM core_agreement_minor WHERE set_at >= ${at}
    UNION SELECT person_id FROM core_owed_payment WHERE observed_at >= ${at} OR settled_at >= ${at}
    UNION SELECT person_id FROM core_order WHERE updated_at >= ${at}
    UNION SELECT unnest(ARRAY[guardian_id, dependant_id]) FROM core_person_link
      WHERE created_at >= ${at} OR ended_at >= ${at} OR kept_at >= ${at}
    UNION SELECT person_id FROM core_person_birth_date WHERE set_at >= ${at}
    UNION SELECT person_id FROM core_person_location WHERE set_at >= ${at} OR moved_at >= ${at}
    UNION SELECT id FROM core_person WHERE updated_at >= ${at} OR deleted_at >= ${at}
    UNION SELECT e.person_id FROM core_door_entry e
      WHERE NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = e.person_id)`.execute(db);
  return rows.flatMap((r) => r.id ?? []);
}

/** Of these people and whoever they pay for or are a parent of, those the doors know. */
async function known(db: Kysely<CoreDatabase>, ids: readonly string[]): Promise<string[]> {
  if (!ids.length) return [];
  const named = jsonList(ids);
  const { rows } = await sql<{ id: string }>`SELECT e.person_id AS id FROM core_door_entry e
    WHERE e.person_id IN ${named}
      OR EXISTS (SELECT 1 FROM core_person_link l WHERE l.dependant_id = e.person_id
        AND l.guardian_id IN ${named})
      OR EXISTS (SELECT 1 FROM core_subscription s WHERE s.holder_person_id = e.person_id
        AND s.payer_person_id IN ${named})`.execute(db);
  return rows.map((r) => r.id);
}

/**
 * What decides for everybody, as one mark: how people get in, when it is open, what must be signed
 * and what each door is for. Another mark than last time and everybody is asked about again.
 */
export async function settingMark(
  ctx: HandlerContext,
  facts: ListFacts,
  doors: readonly HostDoor[],
): Promise<string> {
  const until = facts.span.until.slice(0, 10);
  // As they are asked for, with who is asked, where, and whether staff witness it.
  const documents: unknown[] = [];
  for (const point of [DOOR_POINT, ALONE_POINT]) {
    for (const { versions: _, places, ...doc } of await attachedDocuments(ctx.db, point)) {
      documents.push([point, doc, [...places].sort()]);
    }
  }
  const settings = await ctx.db
    .selectFrom("core_settings")
    .select(["key", "value"])
    .where((eb) =>
      eb.or([
        eb("key", "like", "age_%"),
        eb("key", "like", "adult_%"),
        eb("key", "like", "home_location%"),
        eb("key", "=", HEALTH_SETTING),
        eb("key", "=", GUESTS_SETTING),
      ]),
    )
    .orderBy("key")
    .execute();
  const places = [...facts.places.values()].map(({ facts: { place, door, plans, model } }) => ({
    place,
    door,
    plans: [...plans].sort(([a], [b]) => a.localeCompare(b)),
    open: model.open,
    staffed: model.staffed,
    zone: model.zone,
    days: [...model.days].filter(([date]) => date <= until),
  }));
  const on = doors
    .filter((d) => d.live)
    .map(({ row, named }) => [
      row.id,
      row.provider_door,
      row.location_id,
      row.who,
      row.room_object,
      row.room_id,
      named,
    ]);
  // The business's own midnight, and the home of everybody who has not chosen one.
  const { timezone } = await loadTimezone(ctx.db);
  const main = await mainLocation(ctx.db);
  const owing = await loadOwingHold(ctx.db);
  const closes = await closingSettings(ctx.db);
  return sha256Hex(
    JSON.stringify([places, documents, settings, owing, on, timezone, main, closes]),
  );
}
