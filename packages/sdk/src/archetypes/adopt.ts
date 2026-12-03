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
// archetype's parts holds for every object that took it.
import type { ArchetypeMark, FieldSpecs, ObjectSpec, SelectOption } from "../contract.ts";
import type { StateMove, StatesSpec } from "../states.ts";

/** What an archetype gives an object: fields and behaviours (as their declarations). */
export type ArchetypeObject = Partial<Omit<ObjectSpec, "archetype">>;

/** What an archetype function returns, for `adopt`. */
export interface ArchetypePart {
  /** The archetype's name, carried by the adopting object's mark. */
  name: string;
  /** Each of the archetype's parts → the field playing it on this object. */
  fields: Readonly<Record<string, string>>;
  /** The object's parts the archetype gives, written with the field names above. */
  object: ArchetypeObject;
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
        )}. Add a new part under another name, change words through the glossary, or write the object by hand.`,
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
  const refused: ArchetypeRefusal[] = [];
  const { fields: ownFields = {}, states: ownStates, order, ...ownRest } = own;
  const { fields: baseFields = {}, states: baseStates, ...baseRest } = part.object;

  const fields: FieldSpecs = { ...baseFields };
  for (const [name, field] of Object.entries(ownFields)) {
    if (Object.hasOwn(baseFields, name)) refused.push({ kind: "field", name: `fields.${name}` });
    else fields[name] = field;
  }
  const states = mergeStates(baseStates, ownStates, fields, refused);
  const rest = mergeAdding(baseRest, ownRest, "", refused) as ArchetypeObject;
  for (const r of refused) r.name = r.name.replace(/^\./, "");
  if (refused.length) throw new ArchetypeAdoptError(part.name, refused);
  const ordered = order ? orderFields(part.name, fields, order) : fields;

  const renamed = Object.entries(part.fields).filter(([from, to]) => from !== to);
  const archetype: ArchetypeMark = {
    name: part.name,
    ...(renamed.length ? { fields: Object.fromEntries(renamed) } : {}),
  };
  return { ...rest, fields: ordered, ...(states ? { states } : {}), archetype } as ObjectSpec;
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
  build: (options: Options, field: (part: Part) => string) => ArchetypeObject;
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
      if (!Object.hasOwn(object.fields ?? {}, name)) {
        throw new Error(`The ${definition.name} archetype declares no field for its part "${p}"`);
      }
    }
    return { name: definition.name, fields, object };
  };
}
