// The `capacity` behaviour (stage 26, ADR 0430, ADR 0431): an object declares that its records
// have a limited number of places, and the host never gives out more than there are, for every
// actor. Its declaration, its manifest schema and its contract checks live here; the host's side
// is packages/core/src/capacity/.
import { z } from "zod";
import { checkFirstChoice, type FirstChoice, firstChoiceSchema } from "./gives.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import {
  moveOrigins,
  resolveFieldPath,
  type WindowBound,
  type WindowNumber,
  type WindowNumberFrom,
  windowBoundSchema,
  windowChecks,
  windowNumber,
  windowNumberFrom,
} from "./states.ts";

/**
 * What customers and the public are told about a record's places (staff always see the real
 * numbers): `exact`, the number left; `low`, available, "only N left" at or below `lowAt`, or sold
 * out; `availability`, available or sold out.
 */
export const CAPACITY_SHOW = ["exact", "low", "availability"] as const;
export type CapacityShow = (typeof CAPACITY_SHOW)[number];

/**
 * The read-only values the host adds to every record of an object with a capacity: places held
 * while someone pays, places taken, and places left (the record's and its pool's, whichever is
 * fewer; null when unlimited). An object with a capacity cannot have fields of these names.
 */
export const CAPACITY_VALUES = ["held", "taken", "available"] as const;

/**
 * A limited number of places (ADR 0430). The host keeps a counter per record and refuses, in the
 * database, any claim past the places: a hold while an order is unpaid, confirmed when it is paid.
 * A hold has no clock of its own: it lasts as long as what it was taken for.
 *
 * - `places` is this object's number field holding how many places there are. Empty means
 *   unlimited. Staff edit it; lowering it below what is held and taken is refused with the
 *   numbers, for every actor, and nothing ever sells beyond it.
 * - `pool` is a relation field (one record) to another of this extension's objects that itself
 *   declares a capacity, and no pool: a claim on this record also claims on that record, in the
 *   same batch (a ticket type's places within its event's). One level only.
 * - `show` is what customers and the public are told (default `availability`); `lowAt` is the
 *   threshold for `low`.
 * - `showSetting` (ADR 2140) is a select setting of this extension whose values are some of
 *   `exact`, `low` and `availability`: the business chooses, and `show` stands while it is empty.
 *   With it, `lowAt` is the threshold whatever `show` is.
 * - `going` (ADR 2160): people who hold a confirmed place and chose to be shown on class lists (a
 *   circle's `shows.classLists`) are shown to others who hold one or could: a picture and a short
 *   name, never a child. Only while the boolean `setting` is on, the record's own state is one of
 *   `when`, and its `until` (a date and time) has not come: who was there is nobody's to read
 *   afterwards. Undeclared, nobody is shown.
 * - `releaseOnRefund` (default true): a refunded order's places go back on sale.
 */
export interface GoingSpec {
  setting: string;
  until: string;
  when: { field: string; in: readonly string[] };
}

export interface CapacitySpec {
  places: string;
  pool?: string;
  show?: CapacityShow;
  lowAt?: number;
  showSetting?: string;
  going?: GoingSpec;
  releaseOnRefund?: boolean;
  keeps?: CapacityKeepsSpec;
}

/**
 * Places a record has that are not given out for now (stage 173, ADR 2333), kept by the host as a
 * hold on its counter, so that every count of what is left already leaves them out. The object has
 * no pool, and one object claims its places.
 *
 * - `each`: so many places for each person giving it: `first`, a relation to one record on the
 *   record itself, and each record of `also.object` that points here through `also.on` in one of
 *   `also.in`. Its places are then `number` times how many there are, never more than its own
 *   `places`. While `number` is empty (or 0), its own places alone count. Taking a person off never
 *   removes anyone who has a place: nobody new gets in until there is room.
 *   `young` gives those under an age a number of their own: somebody uses up a part of one person
 *   giving it (one of 4, or one of 10), and the parts may not come to more than there are. Their
 *   age is on the day the claimant's `agesOf.on` names; somebody whose age is not known counts as
 *   young.
 * - `staff`: so many places only staff can give out, let go at `until`. A place staff gave somebody
 *   (`made`, the claimant's field that says who on the staff made it, has a value) is one of them.
 */
export interface CapacityKeepsSpec {
  each?: {
    number: WindowNumberFrom;
    first: string;
    also?: { object: string; on: string; in: readonly string[] };
    young?: { under: WindowNumberFrom; number: WindowNumberFrom };
  };
  staff?: { number: WindowNumberFrom; until: WindowBound; made: string };
}

const fieldName = z.string().max(40);

export const capacityManifestSchema = z
  .object({
    places: fieldName,
    pool: fieldName.optional(),
    show: z.enum(CAPACITY_SHOW).optional(),
    lowAt: z.number().int().min(1).max(1_000_000).optional(),
    showSetting: z.string().max(64).optional(),
    going: z
      .object({
        setting: z.string().max(64),
        until: fieldName,
        when: z
          .object({ field: fieldName, in: z.array(z.string().min(1).max(100)).min(1).max(20) })
          .strict(),
      })
      .strict()
      .optional(),
    releaseOnRefund: z.boolean().optional(),
    keeps: z
      .object({
        each: z
          .object({
            number: windowNumberFrom,
            first: fieldName,
            also: z
              .object({
                object: z.string().min(1).max(81),
                on: fieldName,
                in: z.array(z.string().min(1).max(100)).min(1).max(10),
              })
              .strict()
              .optional(),
            young: z
              .object({ under: windowNumberFrom, number: windowNumberFrom })
              .strict()
              .optional(),
          })
          .strict()
          .optional(),
        staff: z
          .object({ number: windowNumberFrom, until: windowBoundSchema, made: fieldName })
          .strict()
          .optional(),
      })
      .strict()
      .refine((k) => k.each !== undefined || k.staff !== undefined, "Name each or staff")
      .optional(),
  })
  .strict();
export type CapacityManifest = z.infer<typeof capacityManifestSchema>;

/** Reports problems with `objects.<name>.capacity.keeps` through `contract`. */
function checkKeeps(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  keeps: NonNullable<CapacityManifest["keeps"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const { checkNumber, checkBound } = windowChecks(m, object, name, contract);
  const localOf = (ref: string | undefined) =>
    ref?.startsWith(`${m.id}.`) ? ref.slice(m.id.length + 1) : ref;
  const oneTo = (on: ObjectManifest | undefined, field: string) => {
    const spec = on && Object.hasOwn(on.fields, field) ? on.fields[field] : undefined;
    return spec?.type === "relation" && !spec.many ? localOf(spec.to) : undefined;
  };
  if (object.capacity?.pool !== undefined) {
    contract(path, "Places drawn from a pool cannot be kept back: the pool counts them too");
  }
  const claimants = Object.values(m.objects).filter(
    (o) => o.claims && oneTo(o, o.claims.on) === name,
  );
  const claimant = claimants[0];
  if (claimants.length !== 1 || !claimant) {
    contract(path, `One object of this extension must claim the places of ${name}`);
  }
  if (keeps.each) {
    const { each } = keeps;
    checkNumber(each.number, `${path}.each.number`);
    if (oneTo(object, each.first) === undefined) {
      contract(`${path}.each.first`, `"${each.first}" must be a relation (one record) of ${name}`);
    }
    if (each.also) {
      const other = m.objects[localOf(each.also.object) as string];
      const values = (other?.states ? (other.fields[other.states.field]?.options ?? []) : []).map(
        (o) => o.value,
      );
      if (oneTo(other, each.also.on) !== name || !each.also.in.every((s) => values.includes(s))) {
        contract(
          `${path}.each.also`,
          `"${each.also.object}" must be an object of this extension with these states whose "${each.also.on}" points to ${name}`,
        );
      }
    }
    if (each.young) {
      checkNumber(each.young.under, `${path}.each.young.under`);
      checkNumber(each.young.number, `${path}.each.young.number`);
      if (claimant && !claimant.agesOf?.on) {
        contract(`${path}.each.young`, "What claims the places must say whose age counts (agesOf)");
      }
    }
  }
  if (keeps.staff) {
    checkNumber(keeps.staff.number, `${path}.staff.number`);
    checkBound(keeps.staff.until, `${path}.staff.until`);
    if (claimant && !Object.hasOwn(claimant.fields, keeps.staff.made)) {
      contract(`${path}.staff.made`, `"${keeps.staff.made}" is not a field of what claims them`);
    }
  }
}

/** Reports problems with `objects.<name>.capacity` through `contract`. */
export function checkObjectCapacity(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const capacity = object.capacity;
  if (!capacity) return;
  const path = `objects.${name}.capacity`;
  const fieldOf = (local: string): FieldManifest | undefined =>
    Object.hasOwn(object.fields, local) ? object.fields[local] : undefined;

  const places = fieldOf(capacity.places);
  if (places?.type !== "number" || places.many) {
    contract(`${path}.places`, `"${capacity.places}" must be a number field of ${name}`);
  }
  for (const reserved of CAPACITY_VALUES) {
    if (Object.hasOwn(object.fields, reserved)) {
      contract(
        `objects.${name}.fields.${reserved}`,
        `"${reserved}" is a value the host adds to an object with a capacity; rename the field`,
      );
    }
  }
  if (capacity.pool !== undefined) {
    const pool = fieldOf(capacity.pool);
    const target = pool?.type === "relation" && !pool.many ? pool.to : undefined;
    const local = target?.startsWith(`${m.id}.`) ? target.slice(m.id.length + 1) : undefined;
    const targetObject =
      local !== undefined && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
    if (!targetObject) {
      contract(
        `${path}.pool`,
        `"${capacity.pool}" must be a relation field (one record) to another of this extension's objects`,
      );
    } else if (local === name) {
      contract(`${path}.pool`, "An object cannot be its own pool");
    } else if (!targetObject.capacity) {
      contract(`${path}.pool`, `The pool's object ${target} must declare a capacity`);
    } else if (targetObject.capacity.pool !== undefined) {
      contract(
        `${path}.pool`,
        `The pool's object ${target} has a pool of its own; capacity has one level of pool`,
      );
    }
  }
  if (capacity.showSetting !== undefined) {
    const settings = m.settings ?? {};
    const setting = Object.hasOwn(settings, capacity.showSetting)
      ? settings[capacity.showSetting]
      : undefined;
    const values = (setting?.options ?? []).map((o) => (typeof o === "string" ? o : o.value));
    if (
      setting?.type !== "select" ||
      values.some((value) => !(CAPACITY_SHOW as readonly string[]).includes(value))
    ) {
      contract(
        `${path}.showSetting`,
        `"${capacity.showSetting}" must be a select setting whose options are some of ${CAPACITY_SHOW.join(", ")}`,
      );
    }
    if (values.includes("low") && capacity.lowAt === undefined) {
      contract(`${path}.lowAt`, 'A setting that may be "low" needs lowAt');
    }
  }
  if (capacity.keeps) checkKeeps(m, name, object, capacity.keeps, `${path}.keeps`, contract);
  if (capacity.going) {
    const { setting, until, when } = capacity.going;
    const settings = m.settings ?? {};
    if (!Object.hasOwn(settings, setting) || settings[setting]?.type !== "boolean") {
      contract(`${path}.going.setting`, `"${setting}" must be a boolean setting of this extension`);
    }
    if (fieldOf(until)?.type !== "datetime") {
      contract(`${path}.going.until`, `"${until}" must be a datetime field of ${name}`);
    }
    const state = fieldOf(when.field);
    const values = (state?.options ?? []).map((o) => (typeof o === "string" ? o : o.value));
    if (state?.type !== "select" || when.in.some((value) => !values.includes(value))) {
      contract(
        `${path}.going.when`,
        `"${when.field}" must be a select field of ${name} with the choices ${when.in.join(", ")}`,
      );
    }
  }
  if (
    capacity.lowAt !== undefined &&
    capacity.show !== "low" &&
    capacity.showSetting === undefined
  ) {
    contract(`${path}.lowAt`, 'lowAt is the threshold of show: "low"');
  }
  if (capacity.show === "low" && capacity.lowAt === undefined) {
    contract(`${path}.lowAt`, 'show: "low" needs lowAt, the number at or below which it says so');
  }
}

/**
 * A capacity claimant (stage 31, ADR 0501): a record whose own states hold and release a claim of
 * one place on the record its relation `on` points to (a booking on its class), which declares a
 * capacity. Entering a `held` state holds a place, entering a `confirmed` state takes one (from
 * the hold, or claimed and taken at once), and leaving them gives it back, each in the batch of
 * the write that makes the move, refused by the database past the places as an order's claim is.
 * Moving between two `held` states, or two `confirmed` ones, changes nothing.
 *
 * - The object declares `states`; `held` and `confirmed` are its states, apart. No move goes from
 *   a confirmed state back to a held one.
 * - While a record is in one of them, `on` cannot be changed: a move to another class is a new
 *   record. A record holding a place cannot be moved to Trash.
 * - `unless` (ADR 2142): a boolean field of the object that, ticked when the record is made, has
 *   it hold no place whatever its state: a class joined online, whose place in the room stays
 *   free. Refused (rule `claim_unless`) unless `allowed` holds (the class can be joined online),
 *   for every actor, and never changed on a record already made.
 */
export interface ClaimsSpec {
  on: string;
  held?: readonly string[];
  confirmed?: readonly string[];
  waitlist?: WaitlistSpec;
  unless?: { field: string; allowed: FirstChoice };
}

/**
 * A waitlist on the claimed record's places (stage 31, ADR 0520). A record in `state` waits: it
 * holds no place and spends nothing. It may be made only while the record it claims on is full
 * and before `until`. Until then, a place given back while anyone waits is handed to the waitlist
 * in the same statements that give it back, as a hold of its own that nobody booking directly
 * can take. The host then promotes the first waiter (by when the record was made) from a current
 * read: the move from `state` into `promote` takes the waitlist's hold, and whatever that move
 * spends is spent then. A waiter who cannot be moved in (their spend is refused) is passed over
 * and stays waiting; a hold nobody can take is given back to everyone. From `until`, nobody is
 * promoted and a place given back goes to whoever claims first.
 *
 * - `state` is a state of the object that neither holds nor takes a place, and is not final.
 * - `promote` is one of `confirmed`; a move from `state` to it must be declared for the host.
 *   Declared for a customer too (with a window), it lets a waiter take a free place themselves:
 *   only the host's promotion takes a place the waitlist holds, so nobody jumps the queue.
 * - `until` is a moment, named as a window's end is (`{ at: "class.startsAt", minutesBefore:
 *   { field: "class.classType.promotionMinutes", setting: "promotionMinutes" } }`).
 * - `promotedAt`, `passedOverAt` (read-only datetimes) and `passedOverReason` (read-only text)
 *   are what the host writes when it promotes a waiter or passes one over, for messages.
 * - The claimed object has no pool.
 *
 * What a business chooses about it (stage 165, ADRs 2250 to 2253), each left out as before:
 *
 * - `order` (a read-only datetime) says who is next where it is set, else when the record was made:
 *   staff move someone to the front with `waitlist.moveUp`.
 * - `most` is the most who may wait at once. A customer's own join past it is refused (rule
 *   `waitlist`, reason `list_full`); staff and the host are not bound. No number, no limit.
 * - `drop` gives someone who gets in late a set time to cancel for free: when they are moved in
 *   with less than `minutes` left before `late` (the moment a cancel becomes late), the host sets
 *   `until` (a read-only datetime) that many minutes ahead, never past the start. The windows of
 *   the object's cancels name the same field in `orLater`.
 * - `offers` lets a place be offered, not only given: see `WaitlistOffers`.
 */
export interface WaitlistSpec {
  state: string;
  promote: string;
  until: string | WindowBound;
  promotedAt?: string;
  passedOverAt?: string;
  passedOverReason?: string;
  order?: string;
  most?: WindowNumber;
  drop?: { until: string; minutes: WindowNumber; late: string | WindowBound };
  offers?: WaitlistOffers;
}

/** What happens to a place that comes free before the cut-off, as a business chooses it. */
export const WAITLIST_WAYS = ["next", "ask", "all"] as const;
export type WaitlistWay = (typeof WAITLIST_WAYS)[number];

/** How somebody asked about a place answered; `no_answer` is the host's, once their time is up. */
export const WAITLIST_ANSWERS = ["yes", "no", "no_answer"] as const;
export type WaitlistAnswer = (typeof WAITLIST_ANSWERS)[number];

/**
 * The three ways a place that comes free reaches a waitlist (stage 165, ADR 2250):
 *
 * - `next`: the host moves the first waiter in, as it always has.
 * - `ask`: the host asks the first waiter and keeps the place for them until `answerBy`. Yes books
 *   them; no, or no answer in time, passes it to the next. Nobody is asked in quiet hours: the
 *   place waits. The ask is an ordinary waitlist hold, so nobody else can take the place meanwhile.
 * - `all`: no place is kept. Everyone waiting is told, and the first to move themselves in has it.
 *
 * From the cut-off on (`until`), a free place is anyone's in every way, and whoever still waits is
 * told so.
 *
 * - `way` is a select field (a class type's own) over a select setting, whose values are some of
 *   `next`, `ask` and `all`.
 * - `minutes` is how long someone asked has to say yes; the cut-off ends it sooner.
 * - `quiet` names two number settings, minutes from local midnight in `zone`; empty or the same,
 *   there are no quiet hours.
 * - `askedAt`, `answerBy`, `answeredAt`, `toldAt` (read-only datetimes) and `answer` (a read-only
 *   select of `WAITLIST_ANSWERS`) are what the host writes.
 * - `watch` is an object of this extension for somebody who wants only to be told when a place is
 *   open to anyone, without waiting for it: its relation `on` is to the record claimed on, `person`
 *   is who asked, `active` a boolean that is ticked while they want it, `toldAt` the host's.
 */
export interface WaitlistOffers {
  way: { field?: string; setting: string };
  minutes: WindowNumber;
  quiet?: { from: string; until: string; zone?: string };
  askedAt: string;
  answerBy: string;
  answer: string;
  answeredAt: string;
  toldAt: string;
  watch?: { object: string; on: string; person: string; active: string; toldAt: string };
}

export const waitlistManifestSchema = z
  .object({
    state: z.string().min(1).max(100),
    promote: z.string().min(1).max(100),
    until: windowBoundSchema,
    promotedAt: fieldName.optional(),
    passedOverAt: fieldName.optional(),
    passedOverReason: fieldName.optional(),
    order: fieldName.optional(),
    most: windowNumber(z.number().int().min(1).max(10_000)).optional(),
    drop: z
      .object({
        until: fieldName,
        minutes: windowNumber(z.number().int().min(0).max(10_080)),
        late: windowBoundSchema,
      })
      .strict()
      .optional(),
    offers: z
      .object({
        way: z
          .object({
            field: z.string().min(1).max(122).optional(),
            setting: z.string().min(1).max(40),
          })
          .strict(),
        minutes: windowNumber(z.number().int().min(1).max(10_080)),
        quiet: z
          .object({
            from: z.string().min(1).max(40),
            until: z.string().min(1).max(40),
            zone: z.string().min(1).max(122).optional(),
          })
          .strict()
          .optional(),
        askedAt: fieldName,
        answerBy: fieldName,
        answer: fieldName,
        answeredAt: fieldName,
        toldAt: fieldName,
        watch: z
          .object({
            object: z.string().min(1).max(40),
            on: fieldName,
            person: fieldName,
            active: fieldName,
            toldAt: fieldName,
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const claimsManifestSchema = z
  .object({
    on: fieldName,
    held: z.array(z.string().min(1).max(100)).max(20).optional(),
    confirmed: z.array(z.string().min(1).max(100)).max(20).optional(),
    waitlist: waitlistManifestSchema.optional(),
    unless: z.object({ field: fieldName, allowed: firstChoiceSchema }).strict().optional(),
  })
  .strict();
export type ClaimsManifest = z.infer<typeof claimsManifestSchema>;

/** Reports problems with `objects.<name>.claims` through `contract`. */
export function checkObjectClaims(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const claims = object.claims;
  if (!claims) return;
  const path = `objects.${name}.claims`;
  const on = Object.hasOwn(object.fields, claims.on) ? object.fields[claims.on] : undefined;
  const target = on?.type === "relation" && !on.many ? on.to : undefined;
  const local = target?.startsWith(`${m.id}.`) ? target.slice(m.id.length + 1) : undefined;
  const targetObject =
    local !== undefined && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!targetObject || local === name) {
    contract(
      `${path}.on`,
      `"${claims.on}" must be a relation field (one record) to another of this extension's objects`,
    );
  } else if (!targetObject.capacity) {
    contract(`${path}.on`, `${target} must declare a capacity for its places to be claimed`);
  }
  const held = claims.held ?? [];
  const confirmed = claims.confirmed ?? [];
  if (!held.length && !confirmed.length) {
    contract(path, "Name the states that hold a place (held) or take one (confirmed)");
  }
  const states = object.states;
  if (!states) {
    contract(path, `${name} must declare states: its states hold and release the claim`);
    return;
  }
  const field = Object.hasOwn(object.fields, states.field)
    ? object.fields[states.field]
    : undefined;
  const values = new Set((field?.options ?? []).map((o) => o.value));
  for (const [key, list] of [
    ["held", held],
    ["confirmed", confirmed],
  ] as const) {
    if (new Set(list).size !== list.length) contract(`${path}.${key}`, "List each state once");
    for (const state of list) {
      if (!values.has(state)) contract(`${path}.${key}`, `"${state}" is not a state of ${name}`);
    }
  }
  const both = held.filter((state) => confirmed.includes(state));
  if (both.length) {
    contract(path, `"${both[0]}" cannot both hold and take a place`);
  }
  states.moves.forEach((move, i) => {
    if (held.includes(move.to) && moveOrigins(move).some((state) => confirmed.includes(state))) {
      contract(
        `objects.${name}.states.moves.${i}`,
        `A move from a state that takes a place cannot go back to one that only holds it ("${move.to}")`,
      );
    }
  });
  if (claims.unless) {
    const flag = Object.hasOwn(object.fields, claims.unless.field)
      ? object.fields[claims.unless.field]
      : undefined;
    if (flag?.type !== "boolean") {
      contract(
        `${path}.unless.field`,
        `"${claims.unless.field}" must be a boolean field of ${name}`,
      );
    }
    checkFirstChoice(m, object, name, claims.unless.allowed, `${path}.unless.allowed`, contract);
  }
  const waitlist = claims.waitlist;
  if (!waitlist) return;
  // A waitlist (ADR 0520).
  const wp = `${path}.waitlist`;
  if (!values.has(waitlist.state)) {
    contract(`${wp}.state`, `"${waitlist.state}" is not a state of ${name}`);
  } else if (held.includes(waitlist.state) || confirmed.includes(waitlist.state)) {
    contract(`${wp}.state`, `"${waitlist.state}" waits: it can neither hold nor take a place`);
  } else if (states.moves.some((move) => move.final && move.to === waitlist.state)) {
    contract(`${wp}.state`, `"${waitlist.state}" is final: nobody waits in it`);
  } else if (
    states.initial !== waitlist.state &&
    !Object.hasOwn(states.create?.in ?? {}, waitlist.state)
  ) {
    contract(
      `${wp}.state`,
      `"${waitlist.state}" must be a state ${name} may be created in (states.create.in): a waiter joins by being made waiting`,
    );
  }
  if (!confirmed.includes(waitlist.promote)) {
    contract(`${wp}.promote`, `"${waitlist.promote}" must be one of claims.confirmed`);
  }
  const promotions = states.moves.filter(
    (move) => move.to === waitlist.promote && moveOrigins(move).includes(waitlist.state),
  );
  if (!promotions.some((move) => move.by.includes("host"))) {
    contract(
      `${wp}.promote`,
      `Declare a move from "${waitlist.state}" to "${waitlist.promote}" by the host: promotion is the host's`,
    );
  }
  // A customer may move their own waiting record in, but only onto a free place: the host's
  // promotion alone takes a place the waitlist holds, so nobody moves themselves ahead of it.
  // Their move needs the create's window, so they cannot claim a place booking would refuse.
  promotions.forEach((move) => {
    if (move.by.includes("customer") && !move.window) {
      contract(
        `${wp}.promote`,
        `A customer's move from "${waitlist.state}" to "${waitlist.promote}" needs a window (the create's): it books them`,
      );
    }
  });
  const checks = windowChecks(m, object, name, contract);
  checks.checkBound(waitlist.until, `${wp}.until`);
  /** A field only the host writes. */
  const hostField = (
    of: ObjectManifest,
    label: string,
    local: string | undefined,
    type: "datetime" | "text" | "select",
    at: string,
  ): FieldManifest | undefined => {
    if (local === undefined) return undefined;
    const field = Object.hasOwn(of.fields, local) ? of.fields[local] : undefined;
    if (field?.type !== type || field.many || !field.readOnly) {
      contract(at, `"${local}" must be a read-only ${type} field of ${label}`);
      return undefined;
    }
    return field;
  };
  for (const [key, type] of [
    ["promotedAt", "datetime"],
    ["passedOverAt", "datetime"],
    ["passedOverReason", "text"],
    ["order", "datetime"],
  ] as const) {
    hostField(object, name, waitlist[key], type, `${wp}.${key}`);
  }
  checks.checkNumber(waitlist.most, `${wp}.most`);
  if (waitlist.drop) {
    hostField(object, name, waitlist.drop.until, "datetime", `${wp}.drop.until`);
    checks.checkNumber(waitlist.drop.minutes, `${wp}.drop.minutes`);
    checkSetByPerson(m, object, waitlist.drop.minutes, `${wp}.drop.minutes`, contract);
    checks.checkBound(waitlist.drop.late, `${wp}.drop.late`);
  }
  if (waitlist.offers) {
    checkOffers(m, name, object, waitlist, `${wp}.offers`, contract, checks, hostField);
  }
  if (targetObject?.capacity?.pool !== undefined) {
    contract(`${wp}`, `A waitlist is on places with no pool; ${target} has one`);
  }
}

/**
 * A length of time the host tells people of in an email it sends on its own must be a person's to
 * set, wherever it is read from (ADR 2250; `waitlistTimes`).
 */
function checkSetByPerson(
  m: ExtensionManifest,
  object: ObjectManifest,
  number: WindowNumber,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  if (typeof number === "number") return;
  const from = typeof number === "string" ? { field: number } : number;
  const settings = m.settings ?? {};
  const setting =
    from.setting !== undefined && Object.hasOwn(settings, from.setting)
      ? settings[from.setting]
      : undefined;
  const field = from.field === undefined ? undefined : resolveFieldPath(m, object, from.field);
  const byAnyone = [setting, field].some((one) => one && one.personApproves !== true);
  if (byAnyone || ("holder" in from && from.holder !== undefined)) {
    contract(path, "How long people have must be set by a person (personApproves)");
  }
}

/**
 * The times the host works out for somebody on a waitlist, which its emails tell them: until when
 * a place is kept, and until when they may still cancel for free.
 */
export function waitlistTimes(claims: { waitlist?: WaitlistSpec } | undefined): string[] {
  const { offers, drop } = claims?.waitlist ?? {};
  return [offers?.answerBy, drop?.until].filter((field): field is string => field !== undefined);
}

/** Reports problems with `claims.waitlist.offers` (ADR 2250) through `contract`. */
function checkOffers(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  waitlist: WaitlistSpec,
  path: string,
  contract: (path: string, message: string) => void,
  checks: ReturnType<typeof windowChecks>,
  hostField: (
    of: ObjectManifest,
    label: string,
    local: string | undefined,
    type: "datetime" | "text" | "select",
    at: string,
  ) => FieldManifest | undefined,
): void {
  const offers = waitlist.offers as WaitlistOffers;
  const settings = m.settings ?? {};
  const settingOf = (key: string) => (Object.hasOwn(settings, key) ? settings[key] : undefined);
  const valuesOf = (options: readonly (string | { value: string })[] | undefined) =>
    (options ?? []).map((o) => (typeof o === "string" ? o : o.value));
  const waysOnly = (values: string[]) =>
    values.length > 0 && values.every((v) => (WAITLIST_WAYS as readonly string[]).includes(v));

  const setting = settingOf(offers.way.setting);
  if (setting?.type !== "select" || !waysOnly(valuesOf(setting.options))) {
    contract(
      `${path}.way.setting`,
      `"${offers.way.setting}" must be a select setting whose options are some of ${WAITLIST_WAYS.join(", ")}`,
    );
  }
  if (offers.way.field !== undefined) {
    const field = resolveFieldPath(m, object, offers.way.field);
    if (field?.type !== "select" || field.many || !waysOnly(valuesOf(field.options))) {
      contract(
        `${path}.way.field`,
        `"${offers.way.field}" must be a select field reached from ${name}, whose options are some of ${WAITLIST_WAYS.join(", ")}`,
      );
    }
  }
  checks.checkNumber(offers.minutes, `${path}.minutes`);
  checkSetByPerson(m, object, offers.minutes, `${path}.minutes`, contract);
  if (offers.quiet) {
    for (const key of ["from", "until"] as const) {
      if (settingOf(offers.quiet[key])?.type !== "number") {
        contract(
          `${path}.quiet.${key}`,
          `"${offers.quiet[key]}" must be a number setting of ${m.id}`,
        );
      }
    }
    if (offers.quiet.zone !== undefined) {
      checks.checkPath(offers.quiet.zone, `${path}.quiet.zone`, "timezone");
    }
  }
  for (const key of ["askedAt", "answerBy", "answeredAt", "toldAt"] as const) {
    hostField(object, name, offers[key], "datetime", `${path}.${key}`);
  }
  const answers = hostField(object, name, offers.answer, "select", `${path}.answer`);
  if (answers) {
    const values = valuesOf(answers.options);
    if (
      values.length !== WAITLIST_ANSWERS.length ||
      WAITLIST_ANSWERS.some((v) => !values.includes(v))
    ) {
      contract(`${path}.answer`, `Its options must be ${WAITLIST_ANSWERS.join(", ")}`);
    }
  }
  if (!waitlist.passedOverAt) {
    contract(path, "Declare passedOverAt: it says who was asked about a place and did not take it");
  }
  // The moment it is all for (a class's start), kept on the record claimed on: from it on, nobody
  // is told of a place.
  const at = typeof waitlist.until === "string" ? waitlist.until : waitlist.until.at;
  const on = object.claims?.on;
  if (at.split(".").length !== 2 || at.split(".")[0] !== on) {
    contract(path, `The waitlist's until must be worked out from a field of "${on}"`);
  }
  const watch = offers.watch;
  if (!watch) return;
  const watching = Object.hasOwn(m.objects, watch.object) ? m.objects[watch.object] : undefined;
  if (!watching) {
    contract(`${path}.watch.object`, `"${watch.object}" is not an object of this extension`);
    return;
  }
  const fieldOf = (local: string) =>
    Object.hasOwn(watching.fields, local) ? watching.fields[local] : undefined;
  const target = on === undefined ? undefined : object.fields[on]?.to;
  const watched = fieldOf(watch.on);
  if (watched?.type !== "relation" || watched.many || watched.to !== target) {
    contract(
      `${path}.watch.on`,
      `"${watch.on}" must be a relation field (one record) to ${target ?? "the record claimed on"}`,
    );
  }
  const person = fieldOf(watch.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${path}.watch.person`, `"${watch.person}" must be a relation field to one person`);
  }
  if (fieldOf(watch.active)?.type !== "boolean") {
    contract(
      `${path}.watch.active`,
      `"${watch.active}" must be a boolean field of ${watch.object}`,
    );
  }
  hostField(watching, watch.object, watch.toldAt, "datetime", `${path}.watch.toldAt`);
}
