import { z } from "zod";
import type { ObjectDefinition } from "../fields/types.ts";
import { staffRefusedFields } from "../records/authored.ts";
import { objectLayouts } from "../views/spec.ts";

const fieldInfoSchema = z.object({
  name: z.string(),
  label: z.string(),
  type: z.string(),
  fieldType: z.string().nullable(),
  enumValues: z.array(z.string()).nullable(),
  multi: z.boolean(),
  filterable: z.boolean(),
  sortable: z.boolean(),
  readOnly: z.boolean(),
  /** The host's own bookkeeping: the admin's generic pages never show it (ADR 0023, amended). */
  internal: z.boolean(),
  required: z.boolean(),
  track: z.boolean(),
  extension: z.string().nullable(),
  description: z.string().nullable(),
  options: z.record(z.string(), z.unknown()).nullable(),
});

export type FieldInfo = z.infer<typeof fieldInfoSchema>;

export const objectInfoSchema = z.object({
  name: z.string(),
  label: z.string(),
  plural: z.string().nullable(),
  icon: z.string().nullable(),
  titleField: z.string().nullable(),
  extension: z.string().nullable(),
  description: z.string().nullable(),
  /** The rec_* view, for query.sql. */
  view: z.string(),
  fields: z.array(fieldInfoSchema),
  /**
   * The place its list is suggested for (ADR 1000): the place's key and the list's position among
   * what else suggests it. Null: the object is in no menu, reached by links and search only. On a
   * set-up object (`navigation: "settings"`) it is the place its list sits under in Settings.
   */
  place: z.object({ key: z.string(), order: z.number().int() }).nullable(),
  /**
   * `settings` for a set-up list (ADR 0100), `main` for a list in the menu (one with a `place`),
   * else `none`. Derived from `place` since ADR 1000; read `place` for where.
   */
  navigation: z.enum(["main", "settings", "none"]),
  /** The stage behaviour, when it has one (ADR 0100). */
  stages: z.record(z.string(), z.unknown()).nullable(),
  /** The capacity behaviour, when it has one (ADR 0430). */
  capacity: z
    .object({
      places: z.string(),
      pool: z.object({ field: z.string(), object: z.string() }).nullable(),
      show: z.enum(["exact", "low", "availability"]),
      lowAt: z.number().nullable(),
      releaseOnRefund: z.boolean(),
    })
    .nullable(),
  /** The sellable behaviour, when it has one (ADR 0435): its price, rules and what it grants. */
  sellable: z.record(z.string(), z.unknown()).nullable(),
  /** The state machine, when it has one (ADR 0425). */
  states: z.record(z.string(), z.unknown()).nullable(),
  /**
   * Versions of its content (ADRs 0446, 0441), when it has them: the content fields, its slug
   * field and date field, and whether the public reads it (ADR 0442: then it has previews).
   */
  publishable: z
    .object({
      content: z.array(z.string()),
      slug: z.string().nullable(),
      date: z.string().nullable(),
      public: z.boolean(),
      /** Staff who must read it confirm each version that asks them (ADR 0702). */
      acknowledged: z.boolean(),
    })
    .nullable(),
  timelineLinks: z.array(z.string()),
  /** The owner field assignment rules set (ADR 0246), when the object has one. */
  ownerField: z.string().nullable(),
  /** `place.order` (100 with no place). Kept for clients compiled before ADR 1000; read `place`. */
  navigationOrder: z.number(),
  /** The relations an untitled record is named after (ADR 0246), when it has any. */
  titleDefaultFrom: z.array(z.string()),
  /**
   * How a person makes one by hand (ADR 1050): the New button's and dialog's words, a line for
   * the person, the fields asked and the relations another field of the form narrows. Null: no
   * New button; its records are made by the host, a tool or a pack's screen.
   */
  /**
   * The ways its list may show its records (ADR 1051): fields a board groups by, the date a
   * calendar lays them out by, image fields a gallery shows. Empty: a table only.
   */
  layouts: z.object({
    board: z.array(z.string()),
    calendar: z.object({ date: z.string(), end: z.string().nullable() }).nullable(),
    gallery: z.array(z.string()),
  }),
  byHand: z
    .object({
      label: z.string(),
      help: z.string().nullable(),
      fields: z.array(z.string()),
      narrow: z.record(z.string(), z.record(z.string(), z.string())),
      /** Values the form writes without asking (an enrolment given by hand: source staff). */
      set: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
      /**
       * Made by a tool, not record.create (ADR 1052): the operation to call, each field's input
       * name, and the output holding the new record's id. Null: record.create.
       */
      tool: z
        .object({
          operation: z.string(),
          input: z.record(z.string(), z.string()),
          made: z.string(),
        })
        .nullable(),
      /**
       * The fields asked together as rows, one per weekly time with the days it is on; each row
       * makes a record of its own (record.createMany). Null: every field is asked once.
       */
      times: z.object({ weekdays: z.string(), time: z.string(), length: z.string() }).nullable(),
    })
    .nullable(),
  /**
   * The archetype it took (stage 89, ADR 1140): its name, and which of its fields plays each of
   * the archetype's parts where the names differ (a part not listed is the field of its name, or one the object left out),
   * and, with a states map, which of the archetype's states each of its own states plays where
   * they differ (an appointment's `booked`, `pending` and `unpaid` each play `scheduled`; a state
   * not listed plays the one of its name). Null: written by hand.
   */
  archetype: z
    .object({
      name: z.string(),
      fields: z.record(z.string(), z.string()),
      states: z.record(z.string(), z.string()).optional(),
    })
    .nullable(),
  /**
   * The roles a person or an organisation can have on its records (stage 89 step 5, ADR 1141),
   * which party.add, party.remove and party.list take. Null: it has no parties.
   */
  parties: z
    .object({ roles: z.array(z.object({ value: z.string(), label: z.string() })) })
    .nullable(),
  /**
   * Which location each record is at (ADR 0911): its relation `field` to one location, or that
   * field of the `viaObject` record its `via` relation names. Its empty time zone is that
   * location's, which the record form shows its times in (COS-59). Null: not located.
   */
  located: z
    .object({ field: z.string(), via: z.string().nullable(), viaObject: z.string().nullable() })
    .nullable(),
});

export type ObjectInfo = z.infer<typeof objectInfoSchema>;

export function objectInfo(object: ObjectDefinition): ObjectInfo {
  return {
    name: object.name,
    label: object.label,
    plural: object.plural ?? null,
    icon: object.icon ?? null,
    titleField: object.titleField ?? null,
    extension: object.extension ?? null,
    description: object.description ?? null,
    view: object.source,
    place: object.place ? { key: object.place.key, order: object.place.order ?? 100 } : null,
    navigation: object.navigation === "settings" ? "settings" : object.place ? "main" : "none",
    stages: object.stages ? { ...object.stages } : null,
    capacity: object.capacity
      ? {
          places: object.capacity.places,
          pool: object.capacity.pool ? { ...object.capacity.pool } : null,
          show: object.capacity.show,
          lowAt: object.capacity.lowAt ?? null,
          releaseOnRefund: object.capacity.releaseOnRefund,
        }
      : null,
    sellable: object.sellable ? { ...object.sellable } : null,
    states: object.states ? { ...object.states } : null,
    publishable: object.publishable
      ? {
          content: [...object.publishable.content],
          slug: object.publishable.slug ?? null,
          date: object.publishable.date ?? null,
          public: Boolean(object.public),
          acknowledged: Boolean(object.publishable.acknowledge),
        }
      : null,
    timelineLinks: [...(object.timelineLinks ?? [])],
    ownerField: object.ownerField ?? null,
    navigationOrder: object.place?.order ?? 100,
    titleDefaultFrom: [...(object.titleDefault?.from ?? [])],
    layouts: objectLayouts(object),
    archetype: object.archetype
      ? {
          name: object.archetype.name,
          fields: { ...(object.archetype.fields ?? {}) },
          ...(object.archetype.states ? { states: { ...object.archetype.states } } : {}),
        }
      : null,
    parties: object.parties
      ? { roles: object.parties.roles.map((r) => ({ value: r.value, label: r.label })) }
      : null,
    located: object.located
      ? {
          field: object.located.field,
          via: object.located.via ?? null,
          viaObject: object.located.viaObject ?? null,
        }
      : null,
    byHand: object.byHand
      ? {
          label: object.byHand.label,
          help: object.byHand.help ?? null,
          fields: [...object.byHand.fields],
          narrow: Object.fromEntries(
            Object.entries(object.byHand.narrow ?? {}).map(([k, v]) => [k, { ...v }]),
          ),
          set: { ...(object.byHand.set ?? {}) },
          tool:
            object.byHand.tool && object.extension
              ? {
                  operation: `x.${object.extension}.${object.byHand.tool.name}`,
                  input: { ...object.byHand.tool.input },
                  made: object.byHand.tool.made,
                }
              : null,
          times: object.byHand.times ? { ...object.byHand.times } : null,
        }
      : null,
    fields: object.fields.map((f) => ({
      name: f.name,
      label: f.label,
      type: f.type,
      fieldType: f.fieldType ?? null,
      enumValues: f.enumValues ? [...f.enumValues] : null,
      multi: Boolean(f.related),
      filterable: f.filterable,
      sortable: f.sortable,
      // The author's fields of a publishable record (ADR 0810) are read-only to everyone who
      // reads this: staff, the assistant and MCP clients.
      readOnly: Boolean(f.readOnly) || staffRefusedFields(object).has(f.name),
      internal: Boolean(f.internal),
      required: Boolean(f.required),
      track: f.track === "timeline",
      extension: f.extension ?? null,
      description: f.description ?? null,
      options: f.options ? { ...f.options } : null,
    })),
  };
}
