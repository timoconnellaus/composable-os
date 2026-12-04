// The archetype mark's contract check (stage 89, ADR 1140), called by validateManifest for every
// declared object. `adopt` refuses an object that names an archetype's part again when the pack
// is loaded (its merged object can no longer tell); what a manifest shows is checked here: the
// mark names an archetype, and each part it maps is played by a field of the object, once.
import type { ObjectManifest } from "../manifest.ts";

const NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;

export function checkArchetypeMark(
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const mark = object.archetype;
  if (!mark) return;
  const path = `objects.${name}.archetype`;
  if (!NAME_RE.test(mark.name)) {
    contract(`${path}.name`, `"${mark.name}" is not an archetype's name (camelCase)`);
  }
  const seen = new Set<string>();
  for (const [part, field] of Object.entries(mark.fields ?? {})) {
    if (!Object.hasOwn(object.fields, field)) {
      contract(`${path}.fields.${part}`, `"${field}" is not a field of ${name}`);
    }
    if (seen.has(field)) {
      contract(`${path}.fields.${part}`, `"${field}" already plays another part`);
    }
    seen.add(field);
  }
  const states = Object.entries(mark.states ?? {});
  if (!states.length) return;
  const machine = object.states;
  const select = machine ? object.fields[machine.field] : undefined;
  const values = new Set(
    select?.type === "select" ? (select.options ?? []).map((o) => o.value) : [],
  );
  const played = new Set<string>();
  for (const [state, value] of states) {
    if (!machine) {
      contract(`${path}.states.${state}`, `${name} has no states for "${value}" to be one of`);
    } else if (!values.has(value)) {
      contract(
        `${path}.states.${state}`,
        `"${value}" is not a state of ${name}'s ${machine.field}`,
      );
    }
    if (played.has(value)) {
      contract(`${path}.states.${state}`, `"${value}" already plays another state`);
    }
    played.add(value);
  }
}
