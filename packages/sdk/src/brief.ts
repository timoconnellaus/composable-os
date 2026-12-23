// What a line or two about a record says besides its title (`record.brief`, ADR 1870): the fields
// and objects an object's `brief` names, checked. Only this extension's own objects are named.
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/** Reports problems with `objects.<name>.brief` through `contract`. */
export function checkObjectBrief(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const brief = object.brief;
  if (!brief) return;
  const at = `objects.${name}.brief`;
  const own = (full: string) =>
    full.startsWith(`${m.id}.`) ? m.objects[full.slice(m.id.length + 1)] : undefined;
  if (brief.number && object.fields[brief.number]?.type !== "text") {
    contract(`${at}.number`, `"${brief.number}" is not a text field of ${name}`);
  }
  for (const [i, field] of (brief.about ?? []).entries()) {
    const spec = object.fields[field];
    if (spec?.type !== "relation" || spec.many) {
      contract(`${at}.about.${i}`, `"${field}" is not a relation of ${name} to one record`);
    }
  }
  /** A list of states is of the object's own state field. */
  const states = (path: string, of: ObjectManifest, listed: readonly string[] | undefined) => {
    if (!listed) return;
    const options = of.states ? of.fields[of.states.field]?.options : undefined;
    for (const [i, state] of listed.entries()) {
      if (!options?.some((o) => o.value === state)) {
        contract(`${path}.states.${i}`, `"${state}" is not one of its states`);
      }
    }
  };
  /** A relation of `of` to one `to`. */
  const relation = (path: string, of: ObjectManifest, field: string, to: string) => {
    const spec = of.fields[field];
    if (spec?.type !== "relation" || spec.to !== to || spec.many) {
      contract(path, `"${field}" is not a relation to one ${to}`);
    }
  };
  const next = brief.next;
  if (!next) return;
  const appointment = own(next.object);
  if (!appointment) {
    contract(`${at}.next.object`, `"${next.object}" is not an object of this extension`);
    return;
  }
  relation(`${at}.next.by`, appointment, next.by, `${m.id}.${name}`);
  for (const key of ["starts", "ends"] as const) {
    const field = next[key];
    if (field && appointment.fields[field]?.type !== "datetime") {
      contract(`${at}.next.${key}`, `"${field}" is not a date and time of ${next.object}`);
    }
  }
  if (next.zone && appointment.fields[next.zone]?.type !== "timezone") {
    contract(`${at}.next.zone`, `"${next.zone}" is not a time zone field of ${next.object}`);
  }
  states(`${at}.next`, appointment, next.states);
  const who = next.who;
  if (!who) return;
  const place = own(who.object);
  if (!place) {
    contract(`${at}.next.who.object`, `"${who.object}" is not an object of this extension`);
    return;
  }
  relation(`${at}.next.who.by`, place, who.by, next.object);
  if (place.fields[who.user]?.type !== "user") {
    contract(`${at}.next.who.user`, `"${who.user}" is not a user field of ${who.object}`);
  }
  if (who.lead && place.fields[who.lead]?.type !== "boolean") {
    contract(`${at}.next.who.lead`, `"${who.lead}" is not a yes or no field of ${who.object}`);
  }
  states(`${at}.next.who`, place, who.states);
}
