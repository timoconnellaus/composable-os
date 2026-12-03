// Archetypes (stage 89, ADR 1140): shapes an object spreads. An archetype is a function returning
// part of an object's manifest; `adopt` merges the object's own parts onto it. The result is
// exactly what the pack could have written by hand, plus a mark naming the archetype; nothing is
// inherited at run time and there is no base table (ADR 0980 decision 3).
//
//   objects: {
//     membership: adopt(archetypes.held({ of: "memberships.plan", fields: { holder: "person" } }), {
//       label: "Membership", plural: "Memberships", titleField: "name",
//       fields: { uses: { type: "number", label: "Classes per period", readOnly: true } },
//     }),
//   }
//
// Only add (ADR 1140 decision 3, as ADR 1002 decision 4 for a product): an object adds fields,
// states, moves and settings the archetype left out. Naming one of the archetype's fields, states,
// moves or behaviour settings again is refused by name, so a feature written against the
// archetype's parts holds for every object that took it. An object may name one of the
// archetype's fields again only to give it what the archetype left out: a field the archetype
// leaves unlabelled (a held record's holder) takes its label, description and readOnly from the
// object, so a membership's holder is "Member" and an enrolment's "Student" (amended 2026-12-03,
// stage 89 step 3); anything the archetype set is refused by name. What goes with the object in the pack's
// manifest (set-up objects, offered views and record tabs, settings) is taken by `adoptAlongside`,
// which only adds in the same way.
import type {
  ArchetypeMark,
  FieldSpec,
  FieldSpecs,
  ObjectSpec,
  RecordViewSpec,
  SelectOption,
  SettingSpec,
  ViewSpec,
} from "../contract.ts";
import type { OccupiesSpec } from "../occupies.ts";
import type { StaffedSpec } from "../staffed.ts";
import type { StateMove, StatesSpec } from "../states.ts";

/** A field as an archetype gives it: its label may be left to the adopting object. */
export type ArchetypeField = FieldSpec extends infer F
  ? F extends FieldSpec
    ? Omit<F, "label"> & { label?: string }
    : never
  : never;

/** What an archetype gives an object: fields and behaviours (as their declarations). */
export type ArchetypeObject = Partial<
  Omit<ObjectSpec, "archetype" | "fields" | "states" | "staffed" | "occupies">
> & {
  fields?: Readonly<Record<string, ArchetypeField>>;
  /**
   * The state machine. Its first state may be left to the object, as each kind of scheduled
   * record starts in its own (a class scheduled, an appointment booked).
   */
  states?: Omit<StatesSpec, "initial"> & { initial?: string };
  /** A shift (ADR 0621); the states it is live in may be left to the object, as its states are. */
  staffed?: Omit<StaffedSpec, "live"> & { live?: readonly string[] };
  /** A thing taken while the record is on (ADR 0765); its live states may be left to the object. */
  occupies?: Omit<OccupiesSpec, "live"> & { live?: readonly string[] };
};

/**
 * What an object gives one of the archetype's fields that the archetype left out: its words,
 * whether only the host writes it, and a guard (amended 2026-12-03, stage 89 step 4: a class's
 * zone is required, a visit's start a person's to change). Anything the archetype set is refused
 * by name.
 */
export interface FieldAddition {
  /** Never given: the archetype set it (and it tells a new field from an addition). */
  type?: never;
  label?: string;
  description?: string;
  readOnly?: boolean;
  required?: boolean;
  personApproves?: boolean;
  /** The name the field had before (an object that held data under it). */
  renamedFrom?: string;
  /** The value a new record takes when none is given, where the archetype gives none. */
  default?: string | number | boolean;
}

/**
 * What goes with an archetype's object in the pack's manifest, taken with `adoptAlongside`: the
 * set-up objects the shape needs (a staged record's pipeline and stage), the views and record
 * tabs it offers, and the settings its behaviours read.
 */
export interface ArchetypeAlongside {
  /**
   * Set-up objects, by their name in the adopting pack (`pipeline`, `stage`): the archetype's
   * object relates to them as `<pack>.<name>`, so a pack takes every one, under that name, and
   * adds its own parts (label, description, place, seeds, more fields) as an object adds to the
   * archetype's.
   */
  objects?: Readonly<Record<string, ArchetypeObject>>;
  /**
   * Views the shape offers, by the archetype's name for each (`board`, `open`, `mine`): what
   * makes it the shape's (the object, the grouping, the filter). A pack takes each it names, under
   * its own key, adding its words and columns; one it leaves out it does not take.
   */
  views?: Readonly<Record<string, Partial<ViewSpec>>>;
  /** Record tabs the shape offers, by the archetype's name for each, taken as views are. */
  recordTabs?: Readonly<Record<string, Partial<RecordViewSpec>>>;
  /** Settings the archetype's behaviours read (a default pipeline): every one is taken. */
  settings?: Readonly<Record<string, SettingSpec>>;
}

/** What an archetype function returns, for `adopt` and `adoptAlongside`. */
export interface ArchetypePart {
  /** The archetype's name, carried by the adopting object's mark. */
  name: string;
  /** Each of the archetype's parts → the field playing it on this object. */
  fields: Readonly<Record<string, string>>;
  /** The object's parts the archetype gives, written with the field names above. */
  object: ArchetypeObject;
  /** What goes with the object in the pack's manifest (`adoptAlongside`). */
  alongside?: ArchetypeAlongside;
}

/** A behaviour's settings, any of them left out: an object names only the ones it adds. */
type Adding<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: Adding<T[K]> }
    : T;

/** An object's own parts, added to an archetype's: new fields, states, moves and settings. */
export type AdoptOwn = {
  [K in Exclude<keyof ObjectSpec, "archetype" | "states" | "fields">]?: Adding<ObjectSpec[K]>;
} & {
  /**
   * New fields; and, under one of the archetype's field names, what the archetype left out of
   * that field (`FieldAddition`: its label, description, readOnly).
   */
  fields?: Readonly<Record<string, FieldSpec | FieldAddition>>;
  /**
   * More of the archetype's state machine: `add`, states appended to the state field's options;
   * `moves`, moves between them, or one of the archetype's moves named again (the same from and
   * to) to give it what the archetype left out (the tools a crew place is cancelled by); any
   * setting the archetype left out. With an archetype that has no states, the object's own state
   * machine.
   */
  states?: Partial<Omit<StatesSpec, "moves">> & {
    add?: readonly SelectOption[];
    moves?: readonly (Pick<StateMove, "from" | "to"> & Partial<StateMove>)[];
  };
  /**
   * The order of every field, the archetype's and the object's own, each named once: the order
   * forms and tables show them in. Left out, the archetype's fields come first. An object that
   * already holds data keeps the order it had.
   */
  order?: readonly string[];
};

/** What an adoption names again: one of the archetype's fields, states, moves or settings. */
export interface ArchetypeRefusal {
  kind: "field" | "state" | "move" | "setting";
  /**
   * The part's path in the object: `fields.holder`, `fields.holder.to` (a property of the
   * archetype's field), `states.paused`, `stages.closedDate`.
   */
  name: string;
}

/** An adoption that removes or changes one of the archetype's parts. */
export class ArchetypeAdoptError extends Error {
  constructor(
    readonly archetype: string,
    readonly refused: readonly ArchetypeRefusal[],
  ) {
    super(
      `An object adopting the ${archetype} archetype only adds to it (ADR 1140): it names again ${refused
        .map(
          (r) =>
            `the ${r.kind === "setting" ? "behaviour setting" : r.kind} ${r.name}${resetProperty(r)}`,
        )
        .join(
          ", ",
        )}. Add a new part under another name, change words through the glossary, or write the object by hand.`,
    );
    this.name = "ArchetypeAdoptError";
  }
}

/** For a field's property the archetype set (`fields.holder.to`): which property was re-set. */
function resetProperty(r: ArchetypeRefusal): string {
  const property = r.name.match(/(?:^|\.)fields\.[^.]+\.(.+)$/)?.[1];
  return r.kind === "field" && property
    ? ` (re-setting its ${property}, which the archetype set)`
    : "";
}

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const optionValue = (option: SelectOption) => (typeof option === "string" ? option : option.value);
const sameFroms = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((from) => b.includes(from));
const froms = (move: Pick<StateMove, "from">) =>
  typeof move.from === "string" ? [move.from] : [...move.from];

/**
 * Merges `add` onto `base` by adding only: plain objects key by key, lists by appending (an item
 * already there is named again), and any other value only where `base` has none.
 */
function mergeAdding(base: unknown, add: unknown, path: string, refused: ArchetypeRefusal[]) {
  if (base === undefined) return add;
  if (add === undefined) return base;
  if (Array.isArray(base) && Array.isArray(add)) {
    for (const item of add) {
      if (base.some((b) => same(b, item))) refused.push({ kind: "setting", name: path });
    }
    return [...base, ...add];
  }
  if (isPlain(base) && isPlain(add)) {
    const merged: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(add)) {
      merged[key] = mergeAdding(base[key], value, `${path}.${key}`, refused);
    }
    return merged;
  }
  refused.push({ kind: "setting", name: path });
  return base;
}

function mergeStates(
  base: ArchetypeObject["states"],
  own: AdoptOwn["states"],
  fields: FieldSpecs,
  refused: ArchetypeRefusal[],
): StatesSpec | undefined {
  if (!own) return base as StatesSpec | undefined;
  const { add = [], moves = [], ...settings } = own;
  if (!base) {
    if (add.length) refused.push({ kind: "setting", name: "states.add" });
    return own.moves ? ({ ...settings, moves } as StatesSpec) : (settings as StatesSpec);
  }
  const field = fields[base.field];
  if (add.length && field?.type !== "select") refused.push({ kind: "setting", name: "states.add" });
  if (add.length && field?.type === "select") {
    const values = new Set(field.options.map(optionValue));
    for (const option of add) {
      if (values.has(optionValue(option))) {
        refused.push({ kind: "state", name: `states.${optionValue(option)}` });
      }
    }
    fields[base.field] = { ...field, options: [...field.options, ...add] };
  }
  const { moves: baseMoves, ...baseSettings } = base;
  const mergedMoves = [...baseMoves];
  for (const move of moves) {
    const name = `states.moves.${froms(move).join("|")}->${move.to}`;
    // The archetype's own move named again: only what it left out is added (as for a field).
    const same = mergedMoves.findIndex((b) => b.to === move.to && sameFroms(froms(b), froms(move)));
    if (same >= 0) {
      const { from: _from, to: _to, ...add } = move;
      const given = mergedMoves[same] as StateMove;
      for (const key of Object.keys(add).filter((k) => Object.hasOwn(given, k))) {
        refused.push({ kind: "move", name: `${name}.${key}` });
      }
      mergedMoves[same] = { ...given, ...add } as StateMove;
      continue;
    }
    const repeated = baseMoves.some(
      (b) => b.to === move.to && froms(b).some((from) => froms(move).includes(from)),
    );
    if (repeated) refused.push({ kind: "move", name });
    else mergedMoves.push(move as StateMove);
  }
  const merged = mergeAdding(baseSettings, settings, "states", refused) as Omit<
    StatesSpec,
    "moves"
  >;
  return { ...merged, moves: mergedMoves };
}

/**
 * The object an archetype and the object's own parts make (ADR 1140). Throws
 * `ArchetypeAdoptError`, naming each, when `own` names one of the archetype's fields, states,
 * moves or behaviour settings again.
 *
 * Generic, as `defineExtension` is: an object's own fields are checked as a pack's are (by
 * validateManifest, which knows `format` and `internal`), not by excess properties.
 */
export function adopt<const Own extends AdoptOwn>(part: ArchetypePart, own: Own): ObjectSpec {
  const merged = mergeObject(part.name, part.object, own);
  const renamed = Object.entries(part.fields).filter(([from, to]) => from !== to);
  const archetype: ArchetypeMark = {
    name: part.name,
    ...(renamed.length ? { fields: Object.fromEntries(renamed) } : {}),
  };
  return { ...merged, archetype } as ObjectSpec;
}

/** An archetype's object with the object's own parts added (only adding), unmarked. */
function mergeObject(archetype: string, base: ArchetypeObject, own: AdoptOwn, at = "") {
  const refused: ArchetypeRefusal[] = [];
  const { fields: ownFields = {}, states: ownStates, order, ...ownRest } = own;
  const { fields: baseFields = {}, states: baseStates, ...baseRest } = base;

  const fields = { ...baseFields } as Record<string, ArchetypeField | FieldSpec>;
  for (const [name, field] of Object.entries(ownFields)) {
    const given = baseFields[name];
    if (!given) {
      fields[name] = field as FieldSpec;
      continue;
    }
    // One of the archetype's fields named again: only what the archetype left out is taken.
    const named = Object.keys(field).filter((key) => Object.hasOwn(given, key));
    for (const key of named) refused.push({ kind: "field", name: `fields.${name}.${key}` });
    fields[name] = { ...given, ...field } as ArchetypeField;
  }
  const states = mergeStates(baseStates, ownStates, fields as FieldSpecs, refused);
  const rest = mergeAdding(baseRest, ownRest, "", refused) as ArchetypeObject;
  for (const r of refused) r.name = `${at}${r.name.replace(/^\./, "")}`;
  if (refused.length) throw new ArchetypeAdoptError(archetype, refused);
  const unlabelled = Object.keys(fields).filter((name) => !fields[name]?.label);
  if (unlabelled.length) {
    throw new Error(
      `adopt(${archetype}): the archetype leaves ${unlabelled
        .map((n) => `${at}fields.${n}`)
        .join(", ")} unlabelled; the object gives each its label`,
    );
  }
  const ordered = order ? orderFields(archetype, fields as FieldSpecs, order) : fields;
  return { ...rest, fields: ordered, ...(states ? { states } : {}) } as Omit<
    ObjectSpec,
    "archetype"
  >;
}

/** What a pack adds to what goes with an archetype's object (`adoptAlongside`). */
export interface AlongsideOwn {
  /** Each set-up object's own parts, by its name; one left out is taken as the archetype gives it. */
  objects?: Record<string, AdoptOwn>;
  /** The offered views the pack takes: the key it lists each under, and its own parts. */
  views?: Record<string, { key: string } & Adding<Partial<ViewSpec>>>;
  /** The offered record tabs the pack takes, as views. */
  recordTabs?: Record<string, { key: string } & Adding<Partial<RecordViewSpec>>>;
}

/** The keys a pack gave the views or tabs it took. */
type TakenKeys<T> = T extends Record<string, { key: infer K extends string }> ? K : never;

/** What goes with an archetype's object, adopted: spread each into the pack's manifest. */
export interface Alongside<Own extends AlongsideOwn = AlongsideOwn> {
  objects: Record<string, ObjectSpec>;
  views: Record<TakenKeys<Own["views"]>, ViewSpec>;
  recordTabs: Record<TakenKeys<Own["recordTabs"]>, RecordViewSpec>;
  settings: Record<string, SettingSpec>;
}

/**
 * What goes with an archetype's object (ADR 1140): its set-up objects, every one, each with the
 * pack's own parts added; the views and record tabs the pack names, under the keys it gives; the
 * settings, as they are. Only adds, as `adopt` does, and throws `ArchetypeAdoptError` naming
 * each part named again; naming a set-up object, view or tab the archetype has not is an error.
 *
 *   const staged = archetypes.staged({ object: "deals.deal", noun: "deal", … });
 *   const setup = adoptAlongside(staged, { objects: { stage: { label: "Stage" } },
 *     views: { board: { key: "pipelineBoard", label: "Pipeline board" } } });
 *   objects: { ...setup.objects, deal: adopt(staged, { … }) }, views: { ...setup.views },
 *   settings: { ...setup.settings },
 */
export function adoptAlongside<const Own extends AlongsideOwn = Record<never, never>>(
  part: ArchetypePart,
  own: Own = {} as Own,
): Alongside<Own> {
  const offered = part.alongside ?? {};
  const unknown = (kind: string, names: string[], has: object) => {
    const missing = names.filter((n) => !Object.hasOwn(has, n));
    if (missing.length) {
      throw new Error(
        `The ${part.name} archetype has no ${kind} ${missing.join(", ")} (it has: ${
          Object.keys(has).join(", ") || "none"
        })`,
      );
    }
  };
  const baseObjects = offered.objects ?? {};
  unknown("set-up object", Object.keys(own.objects ?? {}), baseObjects);
  const objects = Object.fromEntries(
    Object.entries(baseObjects).map(([name, base]) => [
      name,
      mergeObject(part.name, base, own.objects?.[name] ?? {}, `objects.${name}.`) as ObjectSpec,
    ]),
  );
  const take = <T>(kind: string, base: Readonly<Record<string, object>>, mine = {}) => {
    unknown(kind, Object.keys(mine), base);
    const refused: ArchetypeRefusal[] = [];
    const taken: Record<string, T> = {};
    for (const [name, { key, ...add }] of Object.entries<{ key: string }>(mine)) {
      if (Object.hasOwn(taken, key)) {
        throw new Error(`Two of the ${part.name} ${kind}s are "${key}"`);
      }
      taken[key] = mergeAdding(base[name], add, `${kind}s.${name}`, refused) as T;
    }
    if (refused.length) throw new ArchetypeAdoptError(part.name, refused);
    return taken;
  };
  return {
    objects,
    views: take<ViewSpec>("view", offered.views ?? {}, own.views),
    recordTabs: take<RecordViewSpec>("recordTab", offered.recordTabs ?? {}, own.recordTabs),
    settings: { ...(offered.settings ?? {}) },
  } as Alongside<Own>;
}

function orderFields(archetype: string, fields: FieldSpecs, order: readonly string[]): FieldSpecs {
  const names = Object.keys(fields);
  const missing = names.filter((n) => !order.includes(n));
  const unknown = order.filter((n) => !Object.hasOwn(fields, n));
  if (missing.length || unknown.length || new Set(order).size !== order.length) {
    throw new Error(
      `adopt(${archetype}): \`order\` names every field once (${
        [...missing.map((n) => `missing ${n}`), ...unknown.map((n) => `no field ${n}`)].join(
          ", ",
        ) || "a field is named twice"
      })`,
    );
  }
  return Object.fromEntries(order.map((n) => [n, fields[n]])) as FieldSpecs;
}

const NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;

/**
 * Writes an archetype (for `packages/sdk/src/archetypes/<name>.ts`). `build` names every field
 * through `field(part)`, in the fields and in each behaviour's declaration, so an object already
 * holding data takes the archetype with its own field names (`fields: { holder: "person" }`) and
 * no data moves. The options are the few things that differ by domain; the rest is fixed.
 */
export function defineArchetype<Part extends string, Options extends object = object>(definition: {
  name: string;
  parts: readonly Part[];
  /**
   * Parts the archetype gives only when an option asks for them (a scheduled record's room): one
   * it leaves out is not in the mark, and mapping it is an error.
   */
  optional?: readonly Part[];
  build: (options: Options, field: (part: Part) => string) => ArchetypeObject;
  /** What goes with the object in the pack's manifest, naming its fields through `field`. */
  alongside?: (options: Options, field: (part: Part) => string) => ArchetypeAlongside;
}): (options: Options & { fields?: Partial<Record<Part, string>> }) => ArchetypePart {
  if (!NAME_RE.test(definition.name)) {
    throw new Error(`An archetype's name is camelCase letters and digits: "${definition.name}"`);
  }
  return (options) => {
    const map = (options.fields ?? {}) as Partial<Record<Part, string>>;
    for (const key of Object.keys(map)) {
      if (!(definition.parts as readonly string[]).includes(key)) {
        throw new Error(
          `The ${definition.name} archetype has no part "${key}" to map (its parts: ${definition.parts.join(", ")})`,
        );
      }
    }
    const fields = Object.fromEntries(
      definition.parts.map((p) => [p, map[p] ?? p] as const),
    ) as Record<Part, string>;
    const names = Object.values<string>(fields);
    if (new Set(names).size !== names.length || names.some((n) => !NAME_RE.test(n))) {
      throw new Error(
        `The ${definition.name} archetype's parts need distinct field names: ${JSON.stringify(fields)}`,
      );
    }
    const object = definition.build(options, (p) => fields[p]);
    for (const [p, name] of Object.entries<string>(fields)) {
      if (Object.hasOwn(object.fields ?? {}, name)) continue;
      if ((definition.optional as readonly string[] | undefined)?.includes(p) && !map[p as Part]) {
        delete fields[p as Part];
        continue;
      }
      throw new Error(
        (definition.optional as readonly string[] | undefined)?.includes(p)
          ? `The ${definition.name} archetype gives no "${p}" with these options: it cannot be mapped`
          : `The ${definition.name} archetype declares no field for its part "${p}"`,
      );
    }
    const alongside = definition.alongside?.(options, (p) => fields[p]);
    return { name: definition.name, fields, object, ...(alongside ? { alongside } : {}) };
  };
}
