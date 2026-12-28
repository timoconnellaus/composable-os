// The `agreements` behaviour (stage 44, ADR 0641): an object marks an agreement point, a place a
// business may need a person to have agreed to its documents first (buying a membership, making a
// booking). The pack names the point; the business attaches its own documents to it in the admin.
// Nothing is needed anywhere until a person publishes a document and attaches it. Its declaration,
// its manifest schema and its contract checks live here; the host's side is
// packages/core/src/agreements/.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { moveOrigins } from "./states.ts";

/** Kinds of agreement document a business writes (`care` is the platform's own, stage 43). */
export const AGREEMENT_KINDS = ["terms", "waiver", "health", "guardian", "other"] as const;
export type AgreementKind = (typeof AGREEMENT_KINDS)[number];

/** A point's name: a lowercase word, shared by objects that mean the same place. */
export const AGREEMENT_POINT_RE = /^[a-z][a-z0-9_]{1,39}$/;

/**
 * An agreement point (ADR 0641).
 *
 * - `point`: the point's name. Objects may share one (a membership plan and a pass type are both
 *   "buying a membership or a pass").
 * - `label`: what the admin shows when attaching documents.
 * - `suggests`: kinds of document the admin offers first. A suggestion, never a requirement.
 * - `enter` and `person`: for a record a caller makes (a booking), the states whose entry is checked
 *   and the relation to the Person it is for. Left out, the point is checked where the object is
 *   bought (a `sellable` object).
 * - `keeps`: with `enter`, for an object without `claims`, the states a record keeps its entry in
 *   (a ticket valid or used at the door), as `claims` says which states hold a place: a record
 *   created in one is asked, and a move between two of them is the same entry and is not (staff
 *   undoing a check-in). Left out, only `enter`'s states count.
 * - `importMovesOver`: with `enter`, a record the record import makes (a person's door:
 *   `cos courses import`) is someone moving over from another system, and is not asked (stage 44,
 *   issue #281). A later import that gives it to another Person or makes it count again is asked.
 *   Left out, an import is asked as any caller's write.
 * - `inlineStep`: the pack's own screens (its blocks that buy or book this object) show what is
 *   due and let a person agree on the way (stage 44 step 5). Left out, nothing on the pack's
 *   screens can agree, so a document attached there refuses every purchase or booking until the
 *   person agrees elsewhere (My agreements, the desk, paper): the admin is warned when attaching.
 *
 * - `record`: a point asked every time, for this record (stage 39 step 4, ADR 0753): the record's
 *   customer accepts exactly what they were shown of it (a variation, a job's finished work). Not
 *   with `enter`, `person`, `keeps`, `importMovesOver` or `inlineStep`. See `RecordPointSpec`.
 *
 * In stage 44 step 1 the declaration is inert: it is checked and listed, and documents can be
 * attached to it; the host asks it from step 3.
 */
export interface AgreementsSpec {
  point: string;
  label: string;
  suggests?: readonly AgreementKind[];
  enter?: readonly string[];
  person?: string;
  keeps?: readonly string[];
  importMovesOver?: boolean;
  inlineStep?: boolean;
  record?: RecordPointSpec;
}

/**
 * A list of other records shown with the record (stage 39 step 4, ADR 0753): the records of one of
 * the pack's own objects whose relation `via` names it, in `states` when given (a variation's
 * lines that are not void; a job's done visits), oldest first, each as its `fields`. With
 * `total`, the sum of quantity times price is shown too, when every record has a price.
 */
export interface RecordListSpec {
  name: string;
  object: string;
  via: string;
  fields: readonly string[];
  states?: readonly string[];
  total?: { quantity: string; price: string };
}

/** What accepting (or declining) sets on the record, in the same batch as the acceptance. */
export interface RecordEffectSpec {
  /** The state it moves to (a variation approved). Left out, the state stays. */
  state?: string;
  /** A datetime field the host sets to the moment (decidedAt, signedOffAt): a host fact. */
  at: string;
  /** A select field the host sets to `customer` or `office` (decidedBy): whose decision. */
  by?: string;
  /** A text field for the office's note or the customer's reason for declining. */
  note?: string;
  /** A text field the host sets to the name of the person on the staff who recorded it. */
  name?: string;
}

/**
 * An agreement point asked every time, for one record (ADR 0753). The record's customer accepts
 * a fingerprint of exactly what they were shown; the covered fields are then held by the
 * database; accepting sets the record's facts in the same batch.
 *
 * - `customer`: whose acceptance it is: a relation to person on this object, or one step through a
 *   relation of it (`job.customer`).
 * - `shows`: what is shown and fingerprinted: this record's `fields`, fields of records its
 *   relations name (`from`), and `lists` of the pack's own records that name it.
 * - `holds`: what nobody may change once accepted: this record's `fields`, and the fields of
 *   `lists` named here (by `name`), whose records may no longer be added or moved to it either.
 * - `while`: the record's states in which it is asked (a variation `proposed`). Left out, it is
 *   asked until its `accept.at` is set.
 * - `accept`, `decline`: what each sets. No `decline`: there is nothing to decline (a sign-off).
 * - `onSite`: who may sign on the business's phone: only the record's `customer`, confirmed by the
 *   person who hands it over (approving extra cost), or whoever is `present` for them.
 * - `office`: the office may record the customer's word, as the office's, never the customer's.
 */
export interface RecordPointSpec {
  customer: string;
  shows: {
    fields: readonly string[];
    from?: readonly { relation: string; fields: readonly string[] }[];
    lists?: readonly RecordListSpec[];
  };
  holds: { fields: readonly string[]; lists?: readonly string[] };
  while?: readonly string[];
  accept: RecordEffectSpec;
  decline?: RecordEffectSpec;
  onSite: "customer" | "present";
  office?: boolean;
}

const field40 = z.string().max(40);
const fieldList = z.array(field40).min(1).max(20);
const effectSchema = z.object({
  state: field40.optional(),
  at: field40,
  by: field40.optional(),
  note: field40.optional(),
  name: field40.optional(),
});

export const recordPointManifestSchema = z.object({
  customer: z.string().max(81),
  shows: z.object({
    fields: fieldList,
    from: z
      .array(z.object({ relation: field40, fields: fieldList }))
      .max(5)
      .optional(),
    lists: z
      .array(
        z.object({
          name: field40,
          object: z.string().max(81),
          via: field40,
          fields: fieldList,
          states: z.array(field40).min(1).max(20).optional(),
          total: z.object({ quantity: field40, price: field40 }).optional(),
        }),
      )
      .max(5)
      .optional(),
  }),
  holds: z.object({ fields: fieldList, lists: z.array(field40).max(5).optional() }),
  while: z.array(field40).min(1).max(20).optional(),
  accept: effectSchema,
  decline: effectSchema.optional(),
  onSite: z.enum(["customer", "present"]),
  office: z.boolean().optional(),
});

export const agreementsManifestSchema = z.object({
  point: z.string().max(40),
  label: z.string().min(1).max(80),
  suggests: z.array(z.enum(AGREEMENT_KINDS)).max(AGREEMENT_KINDS.length).optional(),
  enter: z.array(z.string().max(40)).min(1).max(20).optional(),
  person: z.string().max(40).optional(),
  keeps: z.array(z.string().max(40)).min(1).max(20).optional(),
  importMovesOver: z.boolean().optional(),
  inlineStep: z.boolean().optional(),
  record: recordPointManifestSchema.optional(),
});
export type AgreementsManifest = z.infer<typeof agreementsManifestSchema>;

/** The states an object's `states` declaration names. */
function stateNames(object: ObjectManifest): Set<string> {
  const states = object.states;
  if (!states) return new Set();
  return new Set([
    states.initial,
    ...states.moves.flatMap((move) => [...moveOrigins(move), move.to]),
  ]);
}

/** The contract checks of an object's `agreements` declaration. */
export function checkObjectAgreements(
  _m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const declared = object.agreements;
  if (!declared) return;
  const path = `objects.${name}.agreements`;
  if (!AGREEMENT_POINT_RE.test(declared.point)) {
    contract(`${path}.point`, "point must be a lowercase word (letters, digits, _), 2 to 40 long");
  }
  if (declared.suggests && new Set(declared.suggests).size !== declared.suggests.length) {
    contract(`${path}.suggests`, "suggests lists each kind once");
  }
  if (declared.record) {
    for (const key of ["enter", "person", "keeps", "importMovesOver", "inlineStep"] as const) {
      if (declared[key] !== undefined) {
        contract(`${path}.${key}`, `${key} is not for a point asked for a record (record)`);
      }
    }
    checkRecordPoint(_m, name, object, declared.record, `${path}.record`, contract);
    return;
  }
  if (!declared.enter) {
    if (declared.person !== undefined) {
      contract(`${path}.person`, "person is for a point checked when a record enters a state");
    }
    if (declared.keeps !== undefined) {
      contract(`${path}.keeps`, "keeps is for a point checked when a record enters a state");
    }
    if (declared.importMovesOver !== undefined) {
      contract(
        `${path}.importMovesOver`,
        "importMovesOver is for a point checked when a record enters a state",
      );
    }
    if (!object.sellable) {
      contract(
        path,
        `${name} is not sellable: a point on it needs enter (the states whose entry is checked) and person`,
      );
    }
    return;
  }
  const states = stateNames(object);
  if (!object.states) {
    contract(`${path}.enter`, `enter names states, and ${name} declares none`);
  } else {
    for (const [i, state] of declared.enter.entries()) {
      if (!states.has(state))
        contract(`${path}.enter.${i}`, `"${state}" is not a state of ${name}`);
    }
    for (const [i, state] of (declared.keeps ?? []).entries()) {
      if (!states.has(state))
        contract(`${path}.keeps.${i}`, `"${state}" is not a state of ${name}`);
    }
  }
  if (declared.keeps && object.claims) {
    contract(`${path}.keeps`, `${name} holds places (claims): its claims say which states keep it`);
  }
  const person = declared.person;
  const field =
    person !== undefined && Object.hasOwn(object.fields, person)
      ? object.fields[person]
      : undefined;
  if (field?.type !== "relation" || field.many || field.to !== "person") {
    contract(`${path}.person`, `person must be a relation field (one record) to person`);
  }
}

/** The fields of one of the manifest's objects, by its local or full name, or null. */
function objectOf(m: ExtensionManifest, ref: string): ObjectManifest | null {
  const local = ref.startsWith(`${m.id}.`) ? ref.slice(m.id.length + 1) : ref;
  return Object.hasOwn(m.objects, local) ? (m.objects[local] ?? null) : null;
}

/** The contract checks of a record point (ADR 0753). */
function checkRecordPoint(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  record: RecordPointSpec,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const fieldOf = (o: ObjectManifest, f: string) =>
    Object.hasOwn(o.fields, f) ? o.fields[f] : undefined;
  const relationTo = (o: ObjectManifest, f: string) => {
    const field = fieldOf(o, f);
    return field?.type === "relation" && !field.many ? field.to : null;
  };
  const own = (f: string, at: string) => {
    if (!fieldOf(object, f) && !(object.states && f === object.states.field)) {
      contract(at, `"${f}" is not a field of ${name}`);
    }
  };
  // Whose acceptance: a relation to person, here or one step away.
  const [first, second] = record.customer.split(".");
  const target = first ? relationTo(object, first) : null;
  if (second === undefined) {
    if (target !== "person") contract(`${path}.customer`, "customer must be a relation to person");
  } else {
    const via = target ? objectOf(m, target) : null;
    if (!via || relationTo(via, second) !== "person") {
      contract(
        `${path}.customer`,
        "customer must be a relation to person, or one through a relation to this pack's object",
      );
    }
  }
  for (const [i, f] of record.shows.fields.entries()) own(f, `${path}.shows.fields.${i}`);
  (record.shows.from ?? []).forEach((from, i) => {
    const to = relationTo(object, from.relation);
    const via = to ? objectOf(m, to) : null;
    if (!via) {
      contract(`${path}.shows.from.${i}.relation`, "must be a relation to this pack's object");
      return;
    }
    from.fields.forEach((f, j) => {
      if (!fieldOf(via, f)) contract(`${path}.shows.from.${i}.fields.${j}`, `"${f}" is unknown`);
    });
  });
  const lists = new Set<string>();
  (record.shows.lists ?? []).forEach((list, i) => {
    const at = `${path}.shows.lists.${i}`;
    if (lists.has(list.name)) contract(`${at}.name`, "each list has its own name");
    lists.add(list.name);
    const child = objectOf(m, list.object);
    if (!child) {
      contract(`${at}.object`, "must be one of this pack's objects");
      return;
    }
    const to = relationTo(child, list.via);
    if (to !== `${m.id}.${name}` && to !== name) {
      contract(`${at}.via`, `must be a relation of ${list.object} to ${name}`);
    }
    list.fields.forEach((f, j) => {
      if (!fieldOf(child, f)) contract(`${at}.fields.${j}`, `"${f}" is unknown`);
    });
    if (list.states && !child.states) contract(`${at}.states`, `${list.object} has no states`);
    if (list.total) {
      for (const key of ["quantity", "price"] as const) {
        const type = fieldOf(child, list.total[key])?.type;
        if (type !== "number" && type !== "currency") {
          contract(`${at}.total.${key}`, "must be a number or currency field");
        }
      }
    }
  });
  for (const [i, f] of record.holds.fields.entries()) own(f, `${path}.holds.fields.${i}`);
  (record.holds.lists ?? []).forEach((l, i) => {
    if (!lists.has(l)) contract(`${path}.holds.lists.${i}`, `"${l}" is not a list it shows`);
  });
  const states = stateNames(object);
  (record.while ?? []).forEach((s, i) => {
    if (!states.has(s)) contract(`${path}.while.${i}`, `"${s}" is not a state of ${name}`);
  });
  for (const key of ["accept", "decline"] as const) {
    const effect = record[key];
    if (!effect) continue;
    if (effect.state !== undefined && !states.has(effect.state)) {
      contract(`${path}.${key}.state`, `"${effect.state}" is not a state of ${name}`);
    }
    const at = fieldOf(object, effect.at);
    if (at?.type !== "datetime" || !at.readOnly) {
      contract(`${path}.${key}.at`, "at must be a read-only datetime field (a host fact)");
    }
    if (effect.by !== undefined) {
      const by = fieldOf(object, effect.by);
      const values = by?.type === "select" ? (by.options ?? []).map((o) => o.value) : [];
      if (!values.includes("customer") || !values.includes("office")) {
        contract(`${path}.${key}.by`, "by must be a select field with customer and office");
      }
    }
    for (const which of ["note", "name"] as const) {
      const local = effect[which];
      if (local === undefined) continue;
      const type = fieldOf(object, local)?.type;
      if (type !== "text" && type !== "longText") {
        contract(`${path}.${key}.${which}`, `${which} must be a text field`);
      }
    }
  }
  if (record.office && !record.decline) {
    contract(`${path}.office`, "the office records a decision: declare decline too");
  }
}

/**
 * A health-note list (stage 44, ADR 0643): records of this object make a list a person on the
 * staff reads (a class's bookings), and the host may mark, beside each Person on it, a yes on
 * their current health form, nothing else. `list` is the relation to the list's own record (the
 * class), `person` the relation to the Person. The host reads the People itself; pack code names
 * only the list's record (`agreement.listHealthNotes`), inside a tool a person called.
 */
export interface HealthNotesSpec {
  list: string;
  person: string;
  /**
   * The states somebody is on the list in (stage 173, ADR 2334). A role held to today's lists is
   * shown the pictures of those alone, never of somebody who cancelled. Left out: every state.
   */
  states?: readonly string[];
}

export const healthNotesManifestSchema = z.object({
  list: z.string().max(40),
  person: z.string().max(40),
  states: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
});
export type HealthNotesManifest = z.infer<typeof healthNotesManifestSchema>;

/** The contract checks of an object's `healthNotes` declaration. */
export function checkObjectHealthNotes(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const declared = object.healthNotes;
  if (!declared) return;
  const path = `objects.${name}.healthNotes`;
  const one = (field: string) =>
    Object.hasOwn(object.fields, field) ? object.fields[field] : undefined;
  const list = one(declared.list);
  const self = `${m.id}.${name}`;
  if (
    list?.type !== "relation" ||
    list.many ||
    list.to === "person" ||
    list.to === self ||
    list.to === name
  ) {
    contract(`${path}.list`, "list must be a relation field (one record) to another object");
  }
  const person = one(declared.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${path}.person`, "person must be a relation field (one record) to person");
  }
  const options = object.states ? (one(object.states.field)?.options ?? []) : [];
  for (const state of declared.states ?? []) {
    if (!options.some((option) => option.value === state)) {
      contract(`${path}.states`, `"${state}" is not a state of ${name}`);
    }
  }
}
