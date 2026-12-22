// Rules on a document field's content (ADR 1340): checks the host runs itself on every write
// and/or at publish, each over every value of one of the schema's definitions, and able to depend
// on a select field of the same record. No pack code runs in the write path.
//
//   layout: {
//     type: "document",
//     schema: LAYOUT_SCHEMA,
//     rules: [
//       { key: "classNoLoad", at: "set", absent: "load", when: { field: "kind", in: ["class"] },
//         on: "write", message: "A class program carries no weights: use % of best or RPE" },
//       { key: "noEmptyBlock", at: "block", notEmpty: "items", on: "publish",
//         message: "A block holds at least one exercise before it is published" },
//     ],
//   }
//
// A ref node may also declare `refuseDelete` (document.ts): the record it names is not put in the
// Trash while a live record's working copy names it.

import type { DocumentNode, DocumentObjectNode, DocumentSchema } from "./document.ts";

/** The most rules one document field declares. */
export const DOCUMENT_MAX_RULES = 20;
/** Faults reported for one value, at most. */
export const DOCUMENT_RULE_MAX_FAULTS = 20;

/** One rule on a document field's content (ADR 1340). Exactly one of `absent` and `notEmpty`. */
export interface DocumentRuleSpec {
  /** Its name, camelCase, once per field: what a refusal names. */
  key: string;
  /** Where it applies: every value of this definition of the schema (`set`, `block`), or `root`. */
  at: string;
  /** A key the value may not hold. */
  absent?: string;
  /** A list key of the value that holds at least one entry. */
  notEmpty?: string;
  /** Only when this select field of the same record holds one of these values. */
  when?: { field: string; in: readonly string[] };
  /**
   * `write`: every create, and every update that writes the document or the `when` field, and
   * every publish. `publish`: only publishing (record.publish, record.schedulePublish).
   */
  on: "write" | "publish";
  /** What is wrong, in a person's words. */
  message: string;
}

/** A rule broken: which, where (keys and indexes from the document's root), and what is wrong. */
export interface DocumentRuleFault {
  rule: string;
  path: (string | number)[];
  message: string;
}

const KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether a rule holds for a record with these values: its `when`, if any. */
export function documentRuleApplies(
  rule: Pick<DocumentRuleSpec, "when">,
  values: Readonly<Record<string, unknown>>,
): boolean {
  if (!rule.when) return true;
  const value = values[rule.when.field];
  return typeof value === "string" && rule.when.in.includes(value);
}

/**
 * Every fault of `rules` in a value that fits `schema` (up to DOCUMENT_RULE_MAX_FAULTS), in the
 * document's order. The caller chooses the rules (by `on`, and by `documentRuleApplies`).
 */
export function documentRuleFaults(
  schema: DocumentSchema,
  rules: readonly DocumentRuleSpec[],
  value: unknown,
): DocumentRuleFault[] {
  const faults: DocumentRuleFault[] = [];
  if (!rules.length || value === null || value === undefined) return faults;
  const byDef = new Map<string, DocumentRuleSpec[]>();
  for (const rule of rules) byDef.set(rule.at, [...(byDef.get(rule.at) ?? []), rule]);
  const check = (defs: readonly string[], v: unknown, path: (string | number)[]) => {
    if (!isObject(v)) return;
    for (const def of defs) {
      for (const rule of byDef.get(def) ?? []) {
        if (faults.length >= DOCUMENT_RULE_MAX_FAULTS) return;
        if (rule.absent !== undefined && v[rule.absent] !== undefined) {
          faults.push({ rule: rule.key, path: [...path, rule.absent], message: rule.message });
        }
        if (rule.notEmpty !== undefined) {
          const list = v[rule.notEmpty];
          if (!Array.isArray(list) || list.length === 0) {
            faults.push({ rule: rule.key, path: [...path, rule.notEmpty], message: rule.message });
          }
        }
      }
    }
  };
  const walk = (
    node: DocumentNode | undefined,
    v: unknown,
    path: (string | number)[],
    depth = 0,
  ) => {
    if (!node || depth > 48 || faults.length >= DOCUMENT_RULE_MAX_FAULTS) return;
    // A `use` names a definition: the rules `at` it (and at any it leads to) apply here.
    const defs: string[] = [];
    let at: DocumentNode | undefined = node;
    for (let hops = 0; at?.type === "use" && hops < 20; hops += 1) {
      defs.push(at.def);
      at = schema.defs?.[at.def];
    }
    if (!at || at.type === "use") return;
    if (defs.length) check(defs, v, path);
    if (at.type === "array" && Array.isArray(v)) {
      v.forEach((item, i) => {
        walk(at.of, item, [...path, i], depth + 1);
      });
    } else if ((at.type === "object" || at.type === "union") && isObject(v)) {
      const shape: DocumentObjectNode | undefined =
        at.type === "object" ? at : at.variants[String(v[at.tag])];
      for (const [key, child] of Object.entries(shape?.fields ?? {})) {
        if (Object.hasOwn(v, key)) walk(child, v[key], [...path, key], depth + 1);
      }
    }
  };
  if (isObject(value)) check(["root"], value, []);
  walk(schema.root, value, []);
  return faults;
}

/** "weeks.0.sessions.1.day", for messages. */
export function formatDocumentPath(path: readonly (string | number)[]): string {
  return path.map(String).join(".");
}

/**
 * What is wrong with a document field's declared rules, as `[path, message]` pairs (the path from
 * the rules' own list: `0.absent`). `selects` holds the object's select fields and their values,
 * which a `when` may name.
 */
export function checkDocumentRules(
  schema: DocumentSchema,
  rules: unknown,
  selects: ReadonlyMap<string, readonly string[]>,
): [string, string][] {
  const problems: [string, string][] = [];
  const add = (path: string, message: string) => {
    if (problems.length < 50) problems.push([path, message]);
  };
  if (!Array.isArray(rules)) {
    add("", "rules is a list");
    return problems;
  }
  if (rules.length > DOCUMENT_MAX_RULES) {
    add("", `A document field declares at most ${DOCUMENT_MAX_RULES} rules`);
  }
  const keys = new Set<string>();
  const resolve = (node: unknown): DocumentNode | undefined => {
    let at = node as DocumentNode | undefined;
    for (let hops = 0; at?.type === "use" && hops < 20; hops += 1) at = schema.defs?.[at.def];
    return at?.type === "use" ? undefined : at;
  };
  rules.forEach((rule: unknown, i) => {
    const at = String(i);
    if (!isObject(rule)) {
      add(at, "A rule is an object");
      return;
    }
    const allowed = new Set(["key", "at", "absent", "notEmpty", "when", "on", "message"]);
    for (const k of Object.keys(rule)) {
      if (!allowed.has(k)) add(`${at}.${k}`, `Unknown key "${k}" on a rule`);
    }
    if (typeof rule.key !== "string" || !KEY_RE.test(rule.key)) {
      add(`${at}.key`, "A rule's key is camelCase");
    } else if (keys.has(rule.key)) {
      add(`${at}.key`, `"${rule.key}" names two rules`);
    } else keys.add(rule.key);
    if (rule.on !== "write" && rule.on !== "publish") add(`${at}.on`, "on is write or publish");
    if (typeof rule.message !== "string" || !rule.message.trim() || rule.message.length > 300) {
      add(`${at}.message`, "A rule's message is 1 to 300 characters");
    }
    // The shapes a value at `at` may take: an object, or each variant of a union.
    let shapes: DocumentObjectNode[] = [];
    if (rule.at === "root") shapes = [schema.root];
    else if (typeof rule.at !== "string" || !Object.hasOwn(schema.defs ?? {}, rule.at)) {
      add(`${at}.at`, `"${String(rule.at)}" is not one of the schema's defs (or root)`);
    } else {
      const node = resolve(schema.defs?.[rule.at]);
      shapes =
        node?.type === "object"
          ? [node]
          : node?.type === "union"
            ? Object.values(node.variants)
            : [];
      if (!shapes.length) add(`${at}.at`, `"${rule.at}" is not an object or a union of objects`);
    }
    const checks = [rule.absent, rule.notEmpty].filter((c) => c !== undefined);
    if (checks.length !== 1) add(at, "A rule has one check: absent or notEmpty");
    if (shapes.length) {
      if (rule.absent !== undefined) {
        const key = String(rule.absent);
        if (!shapes.some((s) => Object.hasOwn(s.fields, key))) {
          add(`${at}.absent`, `"${key}" is not a key of ${String(rule.at)}`);
        }
      }
      if (rule.notEmpty !== undefined) {
        const key = String(rule.notEmpty);
        const lists = shapes.filter((s) => Object.hasOwn(s.fields, key));
        if (!lists.length || lists.some((s) => resolve(s.fields[key])?.type !== "array")) {
          add(`${at}.notEmpty`, `"${key}" is not a list of ${String(rule.at)}`);
        }
      }
    }
    if (rule.when !== undefined) {
      const when = rule.when;
      const options = isObject(when) ? selects.get(String(when.field)) : undefined;
      if (!isObject(when) || !options) {
        add(`${at}.when`, "when names a select field of the object: { field, in }");
      } else if (
        !Array.isArray(when.in) ||
        !when.in.length ||
        when.in.some((v) => typeof v !== "string" || !options.includes(v))
      ) {
        add(`${at}.when.in`, `in lists values of ${String(when.field)}`);
      }
    }
  });
  return problems;
}
