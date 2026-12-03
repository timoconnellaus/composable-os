// The setup check (stage 91 Part J, ADR 1160): a product's setup holds to what the release's packs
// and core really offer, before any of it runs. Part of `checkProduct`; each problem's path is
// `setup.<key>`, so it names the entry.
//
// What it refuses:
//   - a key that is malformed or repeated, and an entry that is not exactly one kind;
//   - a `$ref` to no entry, to a later entry (or the entry itself), or to a settings entry (it
//     makes no record); a `$seed` that names no seed record of a listed pack;
//   - a record of an object that is not a listed pack's, a field the object does not have, a
//     computed field, a select value that is not an option, a relation's reference to a record of
//     another object, a new record missing a required field, a `seed` the object does not seed,
//     and an upgrade record that makes a new record without `find`;
//   - settings of a pack the product does not list or one with no settings, a setting it does not
//     declare, a value of the wrong type or outside its options or bounds, and core's settings
//     that are the business's own;
//   - a call of an operation that does not exist, of a pack the product does not list, or one
//     setup may not call (`setupRefusal`: what sends; identity, approval policy, billing,
//     extension authoring, starters; reads and removals; and what a record or settings entry is).
// Whether each value is one its field takes, and whether each entry really applies, is the dry
// run's and the workerd test's (step 2).
import type { Catalog, FieldFacts, SettingFacts } from "./catalog.ts";
import type { ProductIssue } from "./check.ts";
import type { Product } from "./product.ts";
import {
  asRef,
  asSeedRef,
  CORE_SETTINGS_NOT_SETUP,
  CORE_SETUP_SETTINGS,
  SEED_REF_RE,
  SETUP_KEY_RE,
  type SetupCall,
  type SetupRecord,
  type SetupSettings,
  setupReferences,
  setupRefusal,
} from "./setup.ts";

const KINDS = ["record", "settings", "call"] as const;

/** `<pack>.<object>` → [pack, object], or null when malformed. */
function splitObject(ref: string): [string, string] | null {
  const m = /^([a-z][a-z0-9]*)\.([a-z][a-z0-9]*)$/.exec(ref);
  return m ? [m[1] as string, m[2] as string] : null;
}

/** Why a literal value does not suit a select or multi-select, or null. */
function badOption(field: FieldFacts, value: unknown): string | null {
  if (!field.options) return null;
  const values = field.type === "multiSelect" && Array.isArray(value) ? value : [value];
  for (const v of values) {
    if (typeof v === "string" && !field.options.includes(v)) {
      return `"${v}" is not one of its options (${field.options.join(", ")})`;
    }
  }
  return null;
}

/** Why a literal value does not suit a setting, or null. A reference is taken as text. */
function badSetting(setting: SettingFacts, value: unknown): string | null {
  if (value === null) return null; // null resets the setting to its default
  if (asRef(value) !== null || asSeedRef(value) !== null) {
    return setting.type === "text" || setting.type === "select"
      ? null
      : `a ${setting.type} setting cannot hold a record's id`;
  }
  switch (setting.type) {
    case "boolean":
      return typeof value === "boolean" ? null : "is a boolean setting";
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) return "is a number setting";
      if (setting.min !== undefined && value < setting.min) return `is at least ${setting.min}`;
      if (setting.max !== undefined && value > setting.max) return `is at most ${setting.max}`;
      return null;
    case "select":
      if (typeof value !== "string") return "is a select setting";
      return setting.options && !setting.options.includes(value)
        ? `"${value}" is not one of its options (${setting.options.join(", ")})`
        : null;
    default:
      return typeof value === "string" ? null : "is a text setting";
  }
}

/** Every problem with `product`'s setup against `catalog`. */
export function checkSetup(product: Product, catalog: Catalog): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const listed = new Set(product.packs);
  /** Each earlier key, with the object its record is of (null: made by a call, unknown). */
  const made = new Map<string, string | null>();
  const settingsKeys = new Set<string>();
  const seen = new Set<string>();
  const all = new Set((product.setup ?? []).map((e) => e.key));

  for (const [i, entry] of (product.setup ?? []).entries()) {
    const at = `setup.${typeof entry.key === "string" && entry.key ? entry.key : `[${i}]`}`;
    const issue = (message: string) => issues.push({ path: at, message });

    if (typeof entry.key !== "string" || !SETUP_KEY_RE.test(entry.key)) {
      issue(`"${String(entry.key)}" is not a setup key (lowercase words, digits and : . - _)`);
    }
    if (seen.has(entry.key)) issue(`the key "${entry.key}" is used twice`);
    seen.add(entry.key);
    const kinds = KINDS.filter((k) => k in entry);
    if (kinds.length !== 1) {
      issue(
        `an entry is exactly one of record, settings or call (has ${kinds.join(", ") || "none"})`,
      );
      continue;
    }
    if (entry.upgrade !== undefined && entry.upgrade !== true) issue("upgrade is true or left out");

    /** The object a `$ref` or `$seed` names, or undefined when it names nothing it may. */
    const refObject = (ref: string): string | null | undefined => {
      if (made.has(ref)) return made.get(ref);
      if (ref === entry.key) issue(`$ref "${ref}" names the entry itself`);
      else if (settingsKeys.has(ref))
        issue(`$ref "${ref}" names a settings entry, which makes no record`);
      else if (all.has(ref))
        issue(`$ref "${ref}" names a later entry: an entry refers only to earlier ones`);
      else issue(`$ref "${ref}" names no entry of the setup`);
      return undefined;
    };
    const seedObject = (ref: string): string | undefined => {
      const m = SEED_REF_RE.exec(ref);
      if (!m) {
        issue(`$seed "${ref}" is not <pack>.<object>.<seedKey>`);
        return undefined;
      }
      const [, pack, object, key] = m as unknown as [string, string, string, string];
      if (!listed.has(pack)) {
        issue(`$seed "${ref}" is of pack ${pack}, which the product does not list`);
        return undefined;
      }
      const seeds = catalog.packs[pack]?.objects[object]?.seeds;
      if (!seeds) issue(`$seed "${ref}": pack ${pack} has no object "${object}"`);
      else if (!seeds.includes(key))
        issue(`$seed "${ref}": ${pack}.${object} seeds no record "${key}"`);
      else return `${pack}.${object}`;
      return undefined;
    };
    /** Checks every reference in `value`; for a relation field, that it is of the field's object. */
    const references = (value: unknown, field?: { name: string; facts: FieldFacts }) => {
      const { refs, seeds } = setupReferences(value);
      const objects: (string | null | undefined)[] = [
        ...refs.map(refObject),
        ...seeds.map(seedObject),
      ];
      if (!field) return;
      if ((refs.length || seeds.length) && field.facts.type !== "relation") {
        issue(`field ${field.name} is not a relation: it holds no record's id`);
        return;
      }
      for (const object of objects) {
        if (object && field.facts.to && object !== field.facts.to) {
          issue(`field ${field.name} holds a ${field.facts.to}, not a ${object}`);
        }
      }
    };

    if ("record" in entry) {
      const record: SetupRecord = entry.record;
      const parts = splitObject(record.object);
      if (!parts) {
        issue(`"${record.object}" is not a pack's object (<pack>.<object>)`);
        continue;
      }
      const [pack, name] = parts;
      const object = catalog.packs[pack]?.objects[name];
      if (!listed.has(pack)) issue(`names pack ${pack}, which the product does not list`);
      else if (!object) issue(`pack ${pack} has no object "${name}"`);
      if (!object || !listed.has(pack)) continue;
      const fields: Record<string, FieldFacts> = { ...object.fields };
      for (const other of product.packs) {
        Object.assign(fields, catalog.packs[other]?.adds[record.object] ?? {});
      }
      const fieldValues = (values: Readonly<Record<string, unknown>>, what: string) => {
        for (const [key, value] of Object.entries(values)) {
          const facts = fields[key];
          if (!facts) {
            issue(`${record.object} has no field "${key}" (${what})`);
            continue;
          }
          if (facts.computed)
            issue(
              `field ${key} of ${record.object} is not written by setup (computed or kept by the pack)`,
            );
          const bad = badOption(facts, value);
          if (bad) issue(`field ${key}: ${bad}`);
          references(value, { name: key, facts });
        }
      };
      fieldValues(record.values ?? {}, "values");
      if (record.seed !== undefined) {
        if (!object.seeds.includes(record.seed)) {
          issue(`${record.object} seeds no record "${record.seed}"`);
        }
        if (record.find) issue("an entry that updates a seed record finds nothing: leave out find");
        if (Object.keys(record.values ?? {}).length === 0)
          issue("a seed entry changes at least one value");
      } else {
        for (const [key, facts] of Object.entries(fields)) {
          if (facts.needed && !Object.hasOwn(record.values ?? {}, key)) {
            issue(`a new ${record.object} needs field ${key}`);
          }
        }
        if (entry.upgrade && !record.find) {
          issue(
            "an upgrade entry that makes a record says how to find one the business already has (find), so it applies to a business that edited its setup",
          );
        }
      }
      if (record.find) {
        if (Object.keys(record.find).length === 0) issue("find names at least one field");
        fieldValues(record.find, "find");
      }
      made.set(entry.key, record.object);
      continue;
    }

    if ("settings" in entry) {
      const settings: SetupSettings = entry.settings;
      const values = Object.entries(settings.values ?? {});
      if (values.length === 0) issue("a settings entry sets at least one value");
      if (settings.pack === "core") {
        for (const [key, value] of values) {
          if ((CORE_SETTINGS_NOT_SETUP as readonly string[]).includes(key)) {
            issue(`core setting ${key} is the business's own, never a product's`);
          } else if (!(CORE_SETUP_SETTINGS as readonly string[]).includes(key)) {
            issue(`core has no setting "${key}" (${CORE_SETUP_SETTINGS.join(", ")})`);
          } else if (typeof value !== "string") {
            issue(`core setting ${key} is text`);
          }
        }
      } else {
        const facts = catalog.packs[settings.pack];
        if (!listed.has(settings.pack)) {
          issue(`names pack ${settings.pack}, which the product does not list`);
        } else if (!facts || Object.keys(facts.settings).length === 0) {
          issue(`pack ${settings.pack} has no settings`);
        } else {
          for (const [key, value] of values) {
            const setting = facts.settings[key];
            if (!setting) {
              issue(`pack ${settings.pack} has no setting "${key}"`);
              continue;
            }
            const bad = badSetting(setting, value);
            if (bad) issue(`setting ${key} ${bad}`);
            references(value);
          }
        }
      }
      settingsKeys.add(entry.key);
      continue;
    }

    const call: SetupCall = entry.call;
    const op = typeof call.op === "string" ? call.op : "";
    const tool = /^x\.([a-z][a-z0-9]*)\.([a-zA-Z][a-zA-Z0-9]*)$/.exec(op);
    const facts = tool
      ? catalog.packs[tool[1] as string]?.tools[tool[2] as string]
      : catalog.operations[op];
    if (tool && !listed.has(tool[1] as string)) {
      issue(`calls ${op}, a tool of pack ${tool[1]}, which the product does not list`);
    } else if (!facts) {
      issue(`no operation "${op}" exists`);
    } else {
      const why = setupRefusal(op, facts);
      if (why) issue(why);
    }
    references(call.input);
    made.set(entry.key, null);
  }
  return issues;
}
