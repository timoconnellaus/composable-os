// The archetype mark's contract check (stage 89, ADR 1140), called by validateManifest for every
// declared object. `adopt` refuses an object that names an archetype's part again when the pack
// is loaded (its merged object can no longer tell); what a manifest shows is checked here: the
// mark names an archetype, each part it maps is played by a field of the object, once, and each
// of the object's states it maps plays one of the archetype's states (several may share one); with
// a states map, every state of the object plays one (a state left out of the map is the
// archetype's state of its own name), and every one of the archetype's is played.
import type { ObjectManifest } from "../manifest.ts";

const NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;

/**
 * Each archetype that has states of its own, and those states: what a states map's values may be
 * (the object's own state → the archetype's state it plays).
 */
export const ARCHETYPE_STATES: Readonly<Record<string, readonly string[]>> = {
  scheduled: ["scheduled", "done", "cancelled"],
};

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
  const own = new Set(select?.type === "select" ? (select.options ?? []).map((o) => o.value) : []);
  const archetypes = ARCHETYPE_STATES[mark.name] ?? [];
  for (const [state, as] of states) {
    if (!machine) {
      contract(`${path}.states.${state}`, `${name} has no states for "${state}" to be one of`);
    } else if (!own.has(state)) {
      contract(
        `${path}.states.${state}`,
        `"${state}" is not a state of ${name}'s ${machine.field}`,
      );
    }
    if (!archetypes.includes(as)) {
      contract(
        `${path}.states.${state}`,
        archetypes.length
          ? `"${as}" is not one of the ${mark.name} archetype's states (${archetypes.join(", ")})`
          : `the ${mark.name} archetype has no states for "${as}" to be one of`,
      );
    }
  }
  if (!machine || !archetypes.length) return;
  // A state the map leaves out plays the archetype's state of its own name, so it must be one.
  const map = mark.states ?? {};
  const played = new Set<string>();
  for (const state of own) {
    const as = Object.hasOwn(map, state) ? map[state] : state;
    if (!archetypes.includes(as ?? "")) {
      if (!Object.hasOwn(map, state)) {
        contract(
          `${path}.states`,
          `${name}'s state "${state}" plays none of the ${mark.name} archetype's states (${archetypes.join(", ")})`,
        );
      }
      continue;
    }
    played.add(as as string);
  }
  const none = archetypes.filter((as) => !played.has(as));
  if (none.length) {
    contract(`${path}.states`, `none of ${name}'s states plays ${none.join(", ")}`);
  }
}
