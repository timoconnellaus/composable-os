// A pack role's "mine" reach (stage 39 step 3, ADR 0755): a role reaches an object's records only
// where a live record of its pack names the holder and leads to them (Jobs' crew: the jobs on
// which the account has a crew place, from a week before the visit to a week after). Its
// declaration, its manifest schema and its contract checks live here; what the role reaches
// through it is the host's (packages/core/src/pack-role-mine.ts).
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest, RoleManifest } from "./manifest.ts";

/**
 * How a role reaches one object's records through the records that name its holder (ADR 0755).
 * Jobs' crew on its jobs: `{ through: "jobs.assignment", who: "staff", path: "visit.job", live:
 * ["booked", "on_the_way", "on_site"], within: { from: "starts", to: "ends", days: 7 } }`.
 */
export interface MineSpec {
  /** The object of this extension (`<id>.<object>`) whose records name the holder. */
  through: string;
  /** A `user` field of `through` (one account, `personApproves`) naming the holder. */
  who: string;
  /**
   * The relations (one record each, each `personApproves`) from `through` to the object reached,
   * dot-separated, at most three: `"visit.job"`. Left out: the object reached is `through` itself.
   */
  path?: string;
  /** The states of `through`'s `states` (its field `personApproves`) in which its record counts; left out: every record. */
  live?: readonly string[];
  /**
   * A window around `through`'s own datetimes (each `personApproves`): its record counts from
   * `days` days before `from` to `days` days after `to` (`from` when left out).
   */
  within?: { from: string; to?: string; days: number };
  /**
   * The People of a reached record its holder may reach by name and primary phone, through the
   * host's `record.contacts` (the owner's decision of 2026-12-10): `fields`, the object's
   * relations (one record) to `person`; `parties`, its party roles (ADR 1141). Nothing else of
   * them. Jobs' crew on a job: `{ fields: ["customer"], parties: ["tenant"] }`.
   */
  contacts?: { fields?: readonly string[]; parties?: readonly string[] };
  /**
   * The one exception to "a role does not change the times that decide what it reaches" (ADR
   * 1840): the tools of this extension, each a person's own (`humanOnly`) under a permission the
   * role holds, that may move a reached record of this object to another time. The host lets
   * such a tool's write through only for a record its holder reaches now, only its window's
   * datetimes, only to a time still to come and at most `aheadDays` ahead, and only when the
   * same write records the move as the holder's: `by` (a read-only user field of the object) set
   * to the account, and `at` (a read-only datetime field) set. Jobs' crew on a visit:
   * `{ tools: ["moveMyVisit"], by: "movedBy", at: "movedAt", aheadDays: 21 }`.
   */
  retime?: { tools: readonly string[]; by: string; at: string; aheadDays: number };
}

const fieldName = z.string().max(40);

export const mineManifestSchema = z
  .object({
    through: z.string().max(80),
    who: fieldName,
    path: z.string().max(122).optional(),
    live: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
    within: z
      .object({ from: fieldName, to: fieldName.optional(), days: z.number().int().min(0).max(366) })
      .strict()
      .optional(),
    contacts: z
      .object({
        fields: z.array(fieldName).min(1).max(10).optional(),
        parties: z.array(z.string().min(1).max(40)).min(1).max(10).optional(),
      })
      .strict()
      .optional(),
    retime: z
      .object({
        tools: z.array(z.string().min(1).max(80)).min(1).max(5),
        by: fieldName,
        at: fieldName,
        aheadDays: z.number().int().min(1).max(366),
      })
      .strict()
      .optional(),
  })
  .strict();
export type MineManifest = z.infer<typeof mineManifestSchema>;

/** The most relations a path walks: a crew place to its visit to its job to its site. */
export const MINE_PATH_MAX = 3;

/** Reports problems with `roles.<name>.mine` through `contract`. */
export function checkRoleMine(
  m: ExtensionManifest,
  name: string,
  role: RoleManifest,
  contract: (path: string, message: string) => void,
): void {
  const own = (object: string): ObjectManifest | undefined => {
    const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
    return local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  };
  const fieldOf = (object: ObjectManifest, field: string): FieldManifest | undefined =>
    Object.hasOwn(object.fields, field) ? object.fields[field] : undefined;
  // Changing one of these widens whom the role reaches: a person's choice (ADR 0889's lesson).
  const approved = (field: FieldManifest) => field.personApproves === true;
  const PERSON =
    "must be a field a person approves (personApproves): who reaches whose records is a person's to change";
  for (const [object, spec] of Object.entries(role.mine ?? {})) {
    const at = `roles.${name}.mine.${object}`;
    if (!own(object)) {
      contract(at, `"${object}" is not an object of this extension`);
      continue;
    }
    for (const [kind, limits] of [
      ["today", role.today],
      ["looksAfter", role.looksAfter],
    ] as const) {
      if (limits && Object.hasOwn(limits, object)) {
        contract(at, `${object} is limited by ${kind} already: one limit an object`);
      }
    }
    const through = own(spec.through);
    if (!through) {
      contract(`${at}.through`, `"${spec.through}" is not an object of this extension`);
      continue;
    }
    const who = fieldOf(through, spec.who);
    if (who?.type !== "user" || who.many) {
      contract(`${at}.who`, `"${spec.who}" must be a user field (one account) of ${spec.through}`);
    } else if (!approved(who)) {
      contract(`${at}.who`, `"${spec.who}" ${PERSON}`);
    }
    // The path: one-record relations of this extension's objects, ending at the object reached.
    const steps = spec.path ? spec.path.split(".") : [];
    if (steps.length > MINE_PATH_MAX) {
      contract(`${at}.path`, `A path walks at most ${MINE_PATH_MAX} relations`);
    } else {
      let current: ObjectManifest | undefined = through;
      let currentName = spec.through;
      for (const step of steps) {
        const field: FieldManifest | undefined = current ? fieldOf(current, step) : undefined;
        if (field?.type !== "relation" || field.many || !field.to || !own(field.to)) {
          contract(
            `${at}.path`,
            `"${step}" must be a relation field (one record) of ${currentName} to an object of this extension`,
          );
          current = undefined;
          break;
        }
        if (!approved(field)) contract(`${at}.path`, `"${step}" of ${currentName} ${PERSON}`);
        currentName = field.to;
        current = own(field.to);
      }
      if (current && currentName !== object) {
        contract(
          `${at}.path`,
          spec.path
            ? `"${spec.path}" leads to ${currentName}, not ${object}`
            : `Without a path the object reached is ${spec.through} itself: name the relations to ${object}`,
        );
      }
    }
    if (spec.live) {
      const states = through.states;
      const known = new Set(
        states ? (fieldOf(through, states.field)?.options ?? []).map((o) => o.value) : [],
      );
      if (!states) {
        contract(
          `${at}.live`,
          `${spec.through} has no states: leave live out (every record counts)`,
        );
      } else {
        for (const [i, state] of spec.live.entries()) {
          if (!known.has(state)) {
            contract(`${at}.live.${i}`, `"${state}" is not a state of ${spec.through}`);
          }
        }
        // Moving a record back into a live state widens the reach (a cancelled place booked again).
        const field = fieldOf(through, states.field);
        if (field && !approved(field)) {
          contract(`${at}.live`, `"${states.field}" of ${spec.through} ${PERSON}`);
        }
      }
    }
    if (spec.within) {
      for (const key of ["from", "to"] as const) {
        const value = spec.within[key];
        if (value === undefined) continue;
        const field = fieldOf(through, value);
        if (field?.type !== "datetime" || field.many) {
          contract(`${at}.within.${key}`, `"${value}" must be a datetime field of ${spec.through}`);
        } else if (!approved(field)) {
          // Moving the times moves the window: a place twenty days out brought into reach.
          contract(`${at}.within.${key}`, `"${value}" ${PERSON}`);
        }
        // Times the host copies from another record (ADR 0751, a crew place's from its visit):
        // that record's field of the same name moves the window too (ADR 0756).
        const staffed = through.staffed;
        const link = staffed?.timesFrom ? fieldOf(through, staffed.timesFrom) : undefined;
        const source = link?.to ? own(link.to) : undefined;
        if (source && staffed && (value === staffed.starts || value === staffed.ends)) {
          const copied = fieldOf(source, value);
          if (copied && !approved(copied)) {
            contract(
              `${at}.within.${key}`,
              `"${value}" of ${link?.to}, copied onto ${spec.through} by staffed.timesFrom, ${PERSON}`,
            );
          }
        }
      }
    }
    // A cascade into a live state widens the reach without anyone writing `through` (ADR 0756):
    // a follow may move a record out of the live states, never into them from outside.
    const follows = through.states?.follows;
    if (spec.live && follows) {
      const live = new Set(spec.live);
      const into = Object.values(follows.when).some((state) => live.has(state));
      if (into && follows.from.some((state) => !live.has(state))) {
        contract(
          `${at}.live`,
          `${spec.through}'s states.follows moves a record from a state outside live into one in it: who reaches whose records is a person's to change`,
        );
      }
    }
    // A tool that moves a reached record's time (ADR 1840): narrow by declaration.
    if (spec.retime) {
      const reached = own(object);
      const staffed = through.staffed;
      const link = staffed?.timesFrom ? fieldOf(through, staffed.timesFrom) : undefined;
      const times = [spec.within?.from, spec.within?.to].filter((n): n is string => !!n);
      // The record moved is the one the reach leads to by that same link, and no other.
      const followed =
        (spec.through === object && !spec.path) ||
        (link?.to === object &&
          !!staffed &&
          spec.path === staffed.timesFrom &&
          times.every((n) => n === staffed.starts || n === staffed.ends));
      if (!spec.within || !followed) {
        contract(
          `${at}.retime`,
          `Only an object whose datetimes are the reach's window is moved: ${spec.through} itself, or the record its times follow (staffed.timesFrom)`,
        );
      }
      for (const [i, name] of spec.retime.tools.entries()) {
        const tool = Object.hasOwn(m.tools, name) ? m.tools[name] : undefined;
        const holds = tool
          ? (Array.isArray(tool.permission) ? tool.permission : [tool.permission]).some(
              (p) => typeof p === "string" && role.permissions.includes(p),
            )
          : false;
        if (!tool) {
          contract(`${at}.retime.tools.${i}`, `"${name}" is not a tool of this extension`);
        } else if (tool.humanOnly !== true || tool.risk !== "write" || !holds) {
          contract(
            `${at}.retime.tools.${i}`,
            `"${name}" must be a person's own write (humanOnly, risk write) under a permission this role holds`,
          );
        }
      }
      for (const [key, type] of [
        ["by", "user"],
        ["at", "datetime"],
      ] as const) {
        const field = reached ? fieldOf(reached, spec.retime[key]) : undefined;
        if (field?.type !== type || field.many || field.readOnly !== true) {
          contract(
            `${at}.retime.${key}`,
            `"${spec.retime[key]}" must be a read-only ${type} field of ${object}: the move is recorded by the tool, never typed`,
          );
        }
      }
    }
    // The People a reached record names (record.contacts): its relations to a Person, its roles.
    if (spec.contacts) {
      const reached = own(object);
      if (!spec.contacts.fields?.length && !spec.contacts.parties?.length) {
        contract(`${at}.contacts`, "Name the fields or the party roles whose People it reaches");
      }
      for (const [i, name] of (spec.contacts.fields ?? []).entries()) {
        const field = reached ? fieldOf(reached, name) : undefined;
        if (field?.type !== "relation" || field.many || field.to !== "person") {
          contract(
            `${at}.contacts.fields.${i}`,
            `"${name}" must be a relation field (one record) of ${object} to person`,
          );
        }
      }
      const roles = new Set((reached?.parties?.roles ?? []).map((r) => r.value));
      for (const [i, role] of (spec.contacts.parties ?? []).entries()) {
        if (!roles.has(role)) {
          contract(`${at}.contacts.parties.${i}`, `"${role}" is not a party role of ${object}`);
        }
      }
    }
  }
}
