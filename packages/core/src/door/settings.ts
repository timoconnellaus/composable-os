// How people get in at one location (stage 169, ADR 2291): `core_door` and `core_door_plan` as the
// host reads them. A location with no row has staff let people in, as every business did before.
import { type CoreDatabase, flag, jsonColumn } from "@composable-os/db";
import type { Needs } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { Weekly } from "../opening/hours.ts";
import { loadDoorNeeds } from "./needs.ts";

type Db = Kysely<CoreDatabase>;

export const DOOR_WAYS = ["staff", "code", "door"] as const;
export type DoorWay = (typeof DOOR_WAYS)[number];

/** When a plan or pass gets in: any time it is open, while staffed, at set times, for a booking. */
export const GETS_IN = ["open", "staffed", "hours", "bookings", "never"] as const;
export type GetsIn = (typeof GETS_IN)[number];

export const REMIND_WEEKS = 8;
export const OPENS_BEFORE = 15;
export const ALONE_AGE = 18;
export const OWING_DAYS = 7;
/** What a second card or fob costs until the business says: $25. */
export const NEXT_KEY_PRICE = 2500;

export interface DoorSettings {
  way: DoorWay;
  /** When the code was last set; null when there is none. The code itself is read by code.ts. */
  codeSetAt: string | null;
  codeSetBy: string | null;
  /** Null: never reminded. */
  remindWeeks: number | null;
  opensBefore: number;
  /** Null: any age. */
  aloneAge: number | null;
  /** Null: money owed never stops them. */
  owingDays: number | null;
  helpPhone: string | null;
  defibrillator: string | null;
  firstAid: string | null;
  /** What people may open a linked door with (stage 190). */
  byApp: boolean;
  byCard: boolean;
  byCode: boolean;
  /** Minor units: the first card or fob, and each one after it. */
  firstKeyPrice: number;
  nextKeyPrice: number;
  /** What people must have first: a level or a skill. Null: nothing. */
  needs: Needs | null;
}

export const NO_DOOR: DoorSettings = Object.freeze({
  way: "staff",
  codeSetAt: null,
  codeSetBy: null,
  remindWeeks: REMIND_WEEKS,
  opensBefore: OPENS_BEFORE,
  aloneAge: ALONE_AGE,
  owingDays: OWING_DAYS,
  helpPhone: null,
  defibrillator: null,
  firstAid: null,
  byApp: true,
  byCard: false,
  byCode: false,
  firstKeyPrice: 0,
  nextKeyPrice: NEXT_KEY_PRICE,
  needs: null,
});

export async function loadDoor(db: Db, location: string): Promise<DoorSettings> {
  const needs = await loadDoorNeeds(db, location);
  const row = await db
    .selectFrom("core_door")
    .select([
      "way",
      "linked",
      "by_app",
      "by_card",
      "by_code",
      "first_key_price",
      "next_key_price",
      "code_set_at",
      "code_set_by",
      "remind_weeks",
      "opens_before",
      "alone_age",
      "owing_days",
      "help_phone",
      "defibrillator",
      "first_aid",
    ])
    .where("location_id", "=", location)
    .executeTakeFirst();
  if (!row) return { ...NO_DOOR, needs };
  const count = (value: unknown) => (value === null ? null : Number(value));
  return {
    way: flag(row.linked) ? "door" : row.way,
    codeSetAt: row.code_set_at,
    codeSetBy: row.code_set_by,
    remindWeeks: count(row.remind_weeks),
    opensBefore: Number(row.opens_before),
    aloneAge: count(row.alone_age),
    owingDays: count(row.owing_days),
    helpPhone: row.help_phone,
    defibrillator: row.defibrillator,
    firstAid: row.first_aid,
    byApp: flag(row.by_app),
    byCard: flag(row.by_card),
    byCode: flag(row.by_code),
    firstKeyPrice: Number(row.first_key_price),
    nextKeyPrice: Number(row.next_key_price),
    needs,
  };
}

// --- Plans and passes ----------------------------------------------------------------------------

/** What a person holds (a membership, a pass) and the plan or pass type it was made from. */
export interface PlanSource {
  /** The plan's object: `memberships.plan`. */
  plan: ObjectDefinition;
  /** What a person who bought it holds: `memberships.membership`. */
  held: ObjectDefinition;
  /** The held record's relation to its plan. */
  field: string;
  /** Paid for again and again: a membership. A pass is bought once. */
  recurring: boolean;
}

/** Every object sold that gives its buyer something to hold, as the installed packs declare. */
export function planSources(): PlanSource[] {
  const out: PlanSource[] = [];
  for (const plan of listObjects()) {
    const recurring = plan.sellable?.recurring?.grants;
    const once = plan.sellable?.grants;
    for (const grants of [recurring, once]) {
      const held = grants ? getObject(grants.object) : undefined;
      if (!grants || held?.allowance?.kind !== "holder") continue;
      const field = Object.entries(grants.set).find(([, from]) => from === "item")?.[0];
      if (field) out.push({ plan, held, field, recurring: grants === recurring });
    }
  }
  return out;
}

export interface DoorPlan {
  getsIn: GetsIn;
  hours: Weekly | null;
  /** They may be there when nobody is on. */
  alone: boolean;
}

/**
 * What a plan nobody has set does: a plan paid for every period gets in any time it is open; a pass
 * bought once gets in for what it is booked into, so a pass of ten is never ten visits and more.
 */
export const usualPlan = (recurring: boolean): DoorPlan => ({
  getsIn: recurring ? "open" : "bookings",
  hours: null,
  alone: true,
});

export const planKey = (object: string, id: string) => `${object}:${id}`;

/** The plans set at a location, by `planKey`. */
export async function loadDoorPlans(db: Db, location: string): Promise<Map<string, DoorPlan>> {
  const rows = await db
    .selectFrom("core_door_plan")
    .select(["object_type", "record_id", "gets_in", "hours", "alone"])
    .where("location_id", "=", location)
    .execute();
  return new Map(
    rows.map((row) => [
      planKey(row.object_type, row.record_id),
      {
        getsIn: row.gets_in,
        hours: row.hours === null ? null : jsonColumn<Weekly>(row.hours),
        alone: flag(row.alone),
      },
    ]),
  );
}
