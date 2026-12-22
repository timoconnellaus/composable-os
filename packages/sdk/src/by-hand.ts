// Making a record by hand (ADR 1050): an object's `byHand` names the job ("Give a ticket"), a line
// for the person doing it, and the few fields they are asked. An object without it has no New
// button. The checks here keep a form from asking what a person cannot set: the state a record
// starts in, a stage, a field the host keeps or a move fills, and from leaving out a required
// field nothing else fills.
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/** The fields of `object` a person may never be asked for when making one, with why. */
export function fieldsNeverAsked(object: ObjectManifest): Map<string, string> {
  const never = new Map<string, string>();
  const states = object.states;
  if (states) {
    never.set(states.field, `it holds the state: a new record starts in "${states.initial}"`);
    const created = new Set(states.create?.requires ?? []);
    for (const move of states.moves) {
      for (const field of move.requires ?? []) {
        if (!created.has(field)) never.set(field, `the move to "${move.to}" fills it`);
      }
    }
  }
  const stages = object.stages;
  if (stages) {
    never.set(stages.field, "it holds the stage: a new record starts in its pipeline's first");
    for (const field of [stages.status, stages.closedDate, stages.probability?.overridden]) {
      if (field) never.set(field, "the stage behaviour sets it");
    }
  }
  for (const [name, field] of Object.entries(object.fields)) {
    if (field.readOnly) never.set(name, "it is read-only: the host sets it");
    else if (field.type === "formula") never.set(name, "it is a formula");
    else if (field.snapshotOf) never.set(name, `it is a copy of ${field.snapshotOf}`);
    else if (field.internal) never.set(name, "it is the host's bookkeeping");
    else if (field.format === "record") never.set(name, "it holds a record's id a screen chooses");
  }
  return never;
}

/** Whether a required field left out of the form is filled without the person. */
function filledWithout(object: ObjectManifest, name: string): boolean {
  const field = object.fields[name];
  if (!field) return true;
  if (field.default !== undefined || field.defaultSetting !== undefined) return true;
  // An empty zone is the location's, else the organisation's (ADRs 0460, 0911).
  if (field.type === "timezone") return true;
  // A record left untitled is named after its relations (ADR 0246).
  if (name === object.titleField && object.titleDefault) return true;
  // The host puts a located record at the one open location (ADR 0911).
  if (object.located?.field === name) return true;
  return false;
}

/** Reports problems with `objects.<name>.byHand` through `contract`. */
export function checkObjectByHand(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const form = object.byHand;
  if (!form) return;
  const at = `objects.${name}.byHand`;
  const all = fieldsNeverAsked(object);
  // A tool fills what the host keeps or a move fills (ADR 1052): a form it backs may ask them.
  const never = form.tool
    ? new Map([...all].filter(([, why]) => !/^(it is read-only|the move to)/.test(why)))
    : all;
  const asked = new Set<string>();
  form.fields.forEach((field, i) => {
    if (!object.fields[field]) {
      contract(`${at}.fields.${i}`, `"${field}" is not a field of ${name}`);
      return;
    }
    if (asked.has(field)) contract(`${at}.fields.${i}`, `"${field}" is asked twice`);
    asked.add(field);
    const why = never.get(field);
    if (why) contract(`${at}.fields.${i}`, `"${field}" is never asked when making one: ${why}`);
  });
  const set = form.set ?? {};
  for (const [field, value] of Object.entries(set)) {
    const path = `${at}.set.${field}`;
    const spec = object.fields[field];
    if (!spec) {
      contract(path, `"${field}" is not a field of ${name}`);
      continue;
    }
    if (asked.has(field)) contract(path, `"${field}" is asked: the form cannot also set it`);
    const why = never.get(field);
    if (why) contract(path, `"${field}" is never set when making one: ${why}`);
    if (spec.type === "select" && !spec.options?.some((o) => o.value === value)) {
      contract(path, `"${String(value)}" is not one of ${field}'s options`);
    }
  }
  if (form.tool) {
    checkByHandTool(m, at, form, asked, contract);
    if (Object.keys(set).length) contract(`${at}.set`, "A form a tool backs sets nothing itself");
  }
  if (form.times) checkByHandTimes(at, form, object, asked, contract);
  for (const [field, spec] of Object.entries(object.fields)) {
    if (form.tool) break;
    if (
      spec.required &&
      !asked.has(field) &&
      !(field in set) &&
      !never.has(field) &&
      !filledWithout(object, field)
    ) {
      contract(
        `${at}.fields`,
        `"${field}" is required and nothing fills it: ask it, give it a default, or name the record after its relations (titleDefault)`,
      );
    }
  }
  // A region or postcode is of the country beside it (ADR 0023, note of 2026-12-01): a form that
  // asks one asks its country too, so the person picks the state from the right list and the
  // postcode is checked against the right format before they save.
  for (const field of asked) {
    const spec = object.fields[field];
    const country = spec?.countryField;
    if ((spec?.format === "region" || spec?.format === "postcode") && country) {
      if (!asked.has(country)) {
        contract(
          `${at}.fields`,
          `"${field}" is a ${spec.format} of "${country}": ask "${country}" too`,
        );
      }
    }
  }
  for (const field of form.tool ? [] : (object.states?.create?.requires ?? [])) {
    if (!asked.has(field))
      contract(`${at}.fields`, `"${field}" must be given on every create: ask it`);
  }
  (form.tool ? [] : (object.requireOneOf ?? [])).forEach((group, i) => {
    if (!group.some((field) => asked.has(field))) {
      contract(`${at}.fields`, `ask one of ${group.join(", ")} (requireOneOf ${i})`);
    }
  });
  for (const [field, by] of Object.entries(form.narrow ?? {})) {
    const path = `${at}.narrow.${field}`;
    const relation = object.fields[field];
    if (!asked.has(field) || relation?.type !== "relation" || !relation.to) {
      contract(path, `"${field}" must be a relation field the form asks`);
      continue;
    }
    const target = relation.to.startsWith(`${m.id}.`)
      ? m.objects[relation.to.slice(m.id.length + 1)]
      : undefined;
    if (!target) {
      contract(
        path,
        `${relation.to} is not one of this extension's objects: its fields are unknown here`,
      );
      continue;
    }
    for (const [theirs, ours] of Object.entries(by)) {
      if (!target.fields[theirs]) contract(path, `"${theirs}" is not a field of ${relation.to}`);
      if (!asked.has(ours)) contract(path, `"${ours}" is not a field the form asks`);
    }
  }
}

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** The weekly times asked as rows: the form asks each field, and each is of the kind a row draws. */
function checkByHandTimes(
  at: string,
  form: NonNullable<ObjectManifest["byHand"]>,
  object: ObjectManifest,
  asked: ReadonlySet<string>,
  contract: (path: string, message: string) => void,
): void {
  const times = form.times;
  if (!times) return;
  if (form.tool) {
    contract(`${at}.times`, "Each row is a record of its own: a form a tool backs has no `times`");
  }
  for (const [part, name] of Object.entries(times)) {
    const path = `${at}.times.${part}`;
    const field = object.fields[name];
    if (!field || !asked.has(name)) {
      contract(path, `"${name}" is not a field the form asks`);
    } else if (part === "weekdays") {
      const days = new Set(field.options?.map((o) => o.value));
      if (field.type !== "multiSelect" || days.size !== 7 || !WEEK.every((d) => days.has(d))) {
        contract(path, `"${name}" must be a multiSelect of the seven days, ${WEEK.join(", ")}`);
      }
    } else if (part === "time" && (field.type !== "text" || field.format !== "timeOfDay")) {
      contract(path, `"${name}" must be a text field with format "timeOfDay"`);
    } else if (part === "length" && field.type !== "number") {
      contract(path, `"${name}" must be a number of minutes`);
    }
  }
}

/** A form backed by a tool (ADR 1052): the tool is this extension's, and each field asked maps to its input. */
function checkByHandTool(
  m: ExtensionManifest,
  at: string,
  form: NonNullable<ObjectManifest["byHand"]>,
  asked: ReadonlySet<string>,
  contract: (path: string, message: string) => void,
): void {
  const tool = form.tool;
  if (!tool) return;
  const declared = m.tools[tool.name];
  if (!declared) {
    contract(`${at}.tool.name`, `"${tool.name}" is not one of this extension's tools`);
    return;
  }
  const schema = declared.inputSchema as {
    properties?: Record<string, unknown>;
    required?: string[];
  };
  const inputs = new Set(Object.keys(schema.properties ?? {}));
  for (const field of asked) {
    if (!(field in tool.input))
      contract(`${at}.tool.input`, `"${field}" is asked: map it to an input of ${tool.name}`);
  }
  const mapped = new Set<string>();
  for (const [field, input] of Object.entries(tool.input)) {
    if (!asked.has(field))
      contract(`${at}.tool.input.${field}`, `"${field}" is not a field the form asks`);
    if (!inputs.has(input))
      contract(`${at}.tool.input.${field}`, `"${input}" is not an input of ${tool.name}`);
    mapped.add(input);
  }
  for (const input of schema.required ?? []) {
    if (!mapped.has(input))
      contract(`${at}.tool.input`, `${tool.name} needs "${input}": ask a field for it`);
  }
}
