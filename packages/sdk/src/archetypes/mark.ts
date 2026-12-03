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
}
