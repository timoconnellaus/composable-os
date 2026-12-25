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
// archetype's parts holds for every object that took it. What goes with the object in the pack's
// manifest (set-up objects, offered views and record tabs, settings) is taken by `adoptAlongside`,
// which only adds in the same way.
import type {
  ArchetypeMark,
  FieldSpecs,
  ObjectSpec,
  RecordViewSpec,
  SelectOption,
  SettingSpec,
  ViewSpec,
} from "../contract.ts";
import type { StateMove, StatesSpec } from "../states.ts";

/** What an archetype gives an object: fields and behaviours (as their declarations). */
export type ArchetypeObject = Partial<Omit<ObjectSpec, "archetype">>;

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
  /**
   * A states map (ADR 1140): each of the object's own states → the archetype's state it plays,
   * several sharing one where they do (an appointment's `booked`, `pending` and `unpaid` are each
   * `scheduled`). Given, the object keeps its own state field and machine; `adopt` checks every
   * one of its states plays one of the archetype's, and every one of the archetype's is played.
   */
  states?: Readonly<Record<string, string>>;
  /** The archetype's own states, with a states map: what each of the object's must play. */
  archetypeStates?: readonly string[];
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
  fields?: FieldSpecs;
  /**
   * More of the archetype's state machine: `add`, states appended to the state field's options;
   * `moves`, moves between them; any setting the archetype left out. With an archetype that has
   * no states, the object's own state machine.
   */
  states?: Partial<StatesSpec> & { add?: readonly SelectOption[] };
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
  /** The part's path in the object: `fields.holder`, `states.paused`, `stages.closedDate`. */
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
        .map((r) => `the ${r.kind === "setting" ? "behaviour setting" : r.kind} ${r.name}`)
        .join(
          ", ",
        )}. Add a new part under another name, change words through the glossary, or write the object by hand (one with \`stages\` keeps the archetype: give that an option).`,
    );
    this.name = "ArchetypeAdoptError";
  }
}

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const optionValue = (option: SelectOption) => (typeof option === "string" ? option : option.value);
const froms = (move: StateMove) => (typeof move.from === "string" ? [move.from] : [...move.from]);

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
  base: StatesSpec | undefined,
  own: AdoptOwn["states"],
  fields: FieldSpecs,
  refused: ArchetypeRefusal[],
): StatesSpec | undefined {
  if (!own) return base;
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
  for (const move of moves) {
    const repeated = base.moves.some(
      (b) => b.to === move.to && froms(b).some((from) => froms(move).includes(from)),
    );
    if (repeated) {
      refused.push({ kind: "move", name: `states.moves.${froms(move).join("|")}->${move.to}` });
    }
  }
  const { moves: baseMoves, ...baseSettings } = base;
  const merged = mergeAdding(baseSettings, settings, "states", refused) as Omit<
    StatesSpec,
    "moves"
  >;
  return { ...merged, moves: [...baseMoves, ...moves] };
}

/**
 * The object an archetype and the object's own parts make (ADR 1140). Throws
 * `ArchetypeAdoptError`, naming each, when `own` names one of the archetype's fields, states,
 * moves or behaviour settings again.
 */
export function adopt(part: ArchetypePart, own: AdoptOwn): ObjectSpec {
  const merged = mergeObject(part.name, part.object, own);
  // A part the object plays with a field of its own (a class's coach, a states map's state field).
  for (const [p, field] of Object.entries(part.fields)) {
    if (!Object.hasOwn(merged.fields, field)) {
      throw new Error(
        `adopt(${part.name}): its part "${p}" is played by "${field}", which the object does not declare`,
      );
    }
  }
  if (part.states) checkStatesMap(part.name, part.states, part.archetypeStates ?? [], merged);
  const renamed = Object.entries(part.fields).filter(([from, to]) => from !== to);
  // A state that plays the archetype's state of its own name is left out, as a field is.
  const states = Object.entries(part.states ?? {}).filter(([own, as]) => own !== as);
  const archetype: ArchetypeMark = {
    name: part.name,
    ...(renamed.length ? { fields: Object.fromEntries(renamed) } : {}),
    ...(states.length ? { states: Object.fromEntries(states) } : {}),
  };
  return { ...merged, archetype } as ObjectSpec;
}

/**
 * A states map covers the object's own states: it has a state machine, each key is one of its
 * states, and every one of its states plays one of the archetype's, named in the map or, when its
 * name is one of the archetype's states no other plays, by that name. Every one of the
 * archetype's states is played by one of them.
 */
function checkStatesMap(
  archetype: string,
  map: Readonly<Record<string, string>>,
  archetypeStates: readonly string[],
  object: Omit<ObjectSpec, "archetype">,
) {
  const machine = object.states;
  if (!machine) {
    throw new Error(
      `adopt(${archetype}): a states map names the object's own states, and it declares none (\`states\`)`,
    );
  }
  const field = object.fields[machine.field];
  const values = field?.type === "select" ? field.options.map(optionValue) : [];
  const missing = Object.entries(map).filter(([state]) => !values.includes(state));
  if (missing.length) {
    throw new Error(
      `adopt(${archetype}): the states map names ${missing
        .map(([state, as]) => `"${state}" (as ${as})`)
        .join(", ")}, not a state of the object's ${machine.field}`,
    );
  }
  const played = new Set(Object.values(map));
  const unmapped = values.filter(
    (state) =>
      !Object.hasOwn(map, state) && !(archetypeStates.includes(state) && !played.has(state)),
  );
  if (unmapped.length) {
    throw new Error(
      `adopt(${archetype}): the states map leaves out ${unmapped
        .map((s) => `"${s}"`)
        .join(
          ", ",
        )}: every one of the object's states plays one of the archetype's (${archetypeStates.join(", ")})`,
    );
  }
  const none = archetypeStates.filter((as) => !played.has(as) && !values.includes(as));
  if (none.length) {
    throw new Error(`adopt(${archetype}): none of the object's states plays ${none.join(", ")}`);
  }
}

/** An archetype's object with the object's own parts added (only adding), unmarked. */
function mergeObject(archetype: string, base: ArchetypeObject, own: AdoptOwn, at = "") {
  const refused: ArchetypeRefusal[] = [];
  const { fields: ownFields = {}, states: ownStates, order, ...ownRest } = own;
  const { fields: baseFields = {}, states: baseStates, ...baseRest } = base;

  const fields: FieldSpecs = { ...baseFields };
  for (const [name, field] of Object.entries(ownFields)) {
    if (Object.hasOwn(baseFields, name)) refused.push({ kind: "field", name: `fields.${name}` });
    else fields[name] = field;
  }
  const states = mergeStates(baseStates, ownStates, fields, refused);
  const rest = mergeAdding(baseRest, ownRest, "", refused) as ArchetypeObject;
  for (const r of refused) r.name = `${at}${r.name.replace(/^\./, "")}`;
  if (refused.length) throw new ArchetypeAdoptError(archetype, refused);
  const ordered = order ? orderFields(archetype, fields, order) : fields;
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
 *
 * `optional` parts may be left to the object: one the build does not declare is played by the
 * object's own field when the field map names it (`adopt` checks the object has it), and is left
 * out otherwise. `states` are the archetype's own states: an object already holding data gives a
 * states map from every one of its own states to the archetype's it plays (`states: { booked:
 * "scheduled", pending: "scheduled", … }`; several may play one, and every one of the archetype's
 * is played), and keeps its own state machine; `build` gets the map turned round (the archetype's
 * state → every object state playing it; undefined without one) to name them.
 */
export function defineArchetype<
  Part extends string,
  Options extends object = object,
  State extends string = never,
>(definition: {
  name: string;
  parts: readonly Part[];
  optional?: readonly Part[];
  states?: readonly State[];
  /** `states`: each of the archetype's states → every one of the object's own states playing it. */
  build: (
    options: Options,
    field: (part: Part) => string,
    states: Readonly<Record<State, readonly string[]>> | undefined,
  ) => ArchetypeObject;
  /** What goes with the object in the pack's manifest, naming its fields through `field`. */
  alongside?: (
    options: Options,
    field: (part: Part) => string,
    states: Readonly<Record<State, readonly string[]>> | undefined,
  ) => ArchetypeAlongside;
}): (
  options: Options & {
    fields?: Partial<Record<Part, string>>;
    /** Each of the object's own states → the archetype's state it plays (several may share one). */
    states?: Readonly<Record<string, State>>;
  },
) => ArchetypePart {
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
    const states = options.states
      ? statesMap(definition.name, definition.states, options.states)
      : undefined;
    const object = definition.build(options, (p) => fields[p], states);
    const optional = new Set<string>(definition.optional ?? []);
    const played: Record<string, string> = {};
    for (const [p, name] of Object.entries<string>(fields)) {
      if (Object.hasOwn(object.fields ?? {}, name)) played[p] = name;
      else if (optional.has(p) && Object.hasOwn(map, p)) played[p] = name;
      else if (!optional.has(p)) {
        throw new Error(`The ${definition.name} archetype declares no field for its part "${p}"`);
      }
    }
    const alongside = definition.alongside?.(options, (p) => fields[p], states);
    return {
      name: definition.name,
      fields: played,
      ...(options.states
        ? { states: { ...options.states }, archetypeStates: [...(definition.states ?? [])] }
        : {}),
      object,
      ...(alongside ? { alongside } : {}),
    };
  };
}

const STATE_RE = /^\S{1,100}$/;

/**
 * A states map, checked: each of the object's states it names plays one of the archetype's (several
 * may play the same one), and every one of the archetype's is played by at least one. An
 * archetype's state no key plays is played by the object's state of its own name (`adopt` checks
 * the object has it). Returned turned round, for `build`: the archetype's state → every object
 * state playing it.
 */
function statesMap<State extends string>(
  archetype: string,
  own: readonly State[] | undefined,
  map: Readonly<Record<string, State>>,
): Readonly<Record<State, readonly string[]>> {
  const states: readonly string[] = own ?? [];
  const unknown = Object.entries<string>(map).filter(([, as]) => !states.includes(as));
  if (unknown.length) {
    throw new Error(
      `The ${archetype} archetype has no state ${unknown
        .map(([state, as]) => `"${as}" (for ${state})`)
        .join(", ")} (its states: ${states.join(", ") || "none"})`,
    );
  }
  const bad = Object.keys(map).filter((s) => !STATE_RE.test(s));
  if (bad.length) {
    throw new Error(`A states map's keys are the object's states: ${JSON.stringify(bad)}`);
  }
  const turned: Record<string, string[]> = {};
  for (const as of states) {
    const playing = Object.keys(map).filter((state) => map[state] === as);
    // None of the map's keys plays it, and its name is no key: the state of its own name does.
    turned[as] = playing.length || Object.hasOwn(map, as) ? playing : [as];
  }
  const missing = states.filter((s) => !turned[s]?.length);
  if (missing.length) {
    throw new Error(
      `A states map plays every one of the ${archetype} archetype's states: none plays ${missing.join(", ")}`,
    );
  }
  return turned as Record<State, string[]>;
}
