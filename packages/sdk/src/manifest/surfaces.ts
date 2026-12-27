// What a manifest declares besides objects: tools, roles, views, dashboards, settings,
// permissions, screens, Today items, portal sections and parts. Part of the extension manifest (`../manifest.ts`).

import { z } from "zod";
import { automationManifestSchema } from "../automation.ts";
import { SAID_NAME } from "../bring-words.ts";
import {
  HOST_MODULES,
  PAGE_WIDTHS,
  SKELETON_SHAPES,
  TODAY_ITEM_COMPARES,
  TOOL_AUDIENCES,
  TOOL_RISKS,
} from "../contract.ts";
import { mineManifestSchema } from "../mine.ts";
import { renamedMessage } from "../renamed.ts";
import { fieldManifestSchema, optionSchema } from "./fields.ts";
import { placeManifestSchema, TAB_KEY_MESSAGE, TAB_KEY_RE } from "./objects.ts";

const jsonSchemaObject = z.record(z.string(), z.unknown());

export const recordActionManifestSchema = z.object({
  object: z.string().min(1).max(80),
  label: z.string().min(1).max(60),
  idInput: z.string().min(1).max(40),
  confirm: z.string().max(300).optional(),
  ask: z
    .object({
      input: z.string().min(1).max(40),
      label: z.string().min(1).max(60),
      options: z
        .array(z.object({ value: z.string().min(1).max(100), label: z.string().min(1).max(100) }))
        .min(1)
        .max(50),
    })
    .optional(),
  hideWhen: z
    .object({
      field: z.string().min(1).max(80),
      values: z.array(z.string().min(1).max(100)).min(1).max(50),
    })
    .optional(),
});
export type RecordActionManifest = z.infer<typeof recordActionManifestSchema>;

export const toolManifestSchema = z.object({
  description: z.string().min(20).max(2000),
  risk: z.enum(TOOL_RISKS),
  recordAction: recordActionManifestSchema.optional(),
  audiences: z.array(z.enum(TOOL_AUDIENCES)).min(1).max(4).optional(),
  customerFields: z.record(z.string().max(80), z.array(z.string().max(40)).max(50)).optional(),
  /** The permission a staff caller needs (`<id>:<word>`), for the extension's roles (ADR 0436). */
  permission: z.union([z.string().max(80), z.array(z.string().max(80)).min(1).max(5)]).optional(),
  /** Only a person may call it (ADR 0512). */
  humanOnly: z.literal(true).optional(),
  /** A person approves anyone else's call (ADR 0552). */
  personApproves: z.literal(true).optional(),
  /** The grant opens it without the role's limits, on purpose (ADR 0600). */
  grantLiftsRoleLimits: z.literal(true).optional(),
  /** Every staff account may call it, pack roles included; the host decides (ADR 0652). */
  anyStaff: z.literal(true).optional(),
  /** A grantable core permission it needs instead of records:read or records:write (ADR 0652). */
  corePermission: z.string().max(80).optional(),
  /** Input fields the audit log never keeps (ADR 0626). */
  redact: z.array(z.string().max(40)).max(20).optional(),
  /** Answer keys the host never keeps (ADR 0628). */
  redactResult: z.array(z.string().max(40)).max(20).optional(),
  /** A read that names live topics (ADR 1030). */
  live: z.literal(true).optional(),
  /** Every successful call of this read is audited, a person's included (ADR 0756). */
  auditReads: z.literal(true).optional(),
  /** Refused by the host outside a test environment (ADR 1332). */
  testOnly: z.literal(true).optional(),
  /** A read the host runs again until its answer has something, or the time is up (ADR 1332). */
  waits: z
    .object({
      until: z.string().min(1).max(40),
      maxSeconds: z.number().min(1).max(60),
      everySeconds: z.number().min(0.25).max(10),
    })
    .optional(),
  inputSchema: jsonSchemaObject,
  outputSchema: jsonSchemaObject,
});
export type ToolManifest = z.infer<typeof toolManifestSchema>;

/** A fixed staff role (ADR 0436): see `RoleSpec`. */
export const roleManifestSchema = z.object({
  label: z.string().min(1).max(60),
  description: z.string().min(10).max(500),
  permissions: z.array(z.string().max(80)).max(20).default([]),
  read: z.array(z.string().max(80)).max(20).default([]),
  /** Objects whose records the role reaches only on the organisation's local today (ADR 0553). */
  today: z
    .record(
      z.string().max(80),
      z.union([
        z.string().max(122),
        z
          .object({
            at: z.string().max(122),
            until: z.string().max(122).optional(),
            zone: z.string().max(122).optional(),
            /** The limit holds changes only: reading and new records are open (stage 79). */
            only: z.literal("changes").optional(),
          })
          .strict(),
      ]),
    )
    .optional(),
  /** The role finds anyone by name and reads their basics (stage 79, ADR 1000 note). */
  people: z.literal("basics").optional(),
  /** Its holders upload a file for this pack's tools to attach to a record (ADR 0834). */
  uploads: z.literal(true).optional(),
  /** Objects whose records the role reaches only for the People its holder looks after (ADR 0889). */
  looksAfter: z.record(z.string().max(80), z.string().max(40)).optional(),
  /** Objects whose records the role reaches only through a live record naming its holder (ADR 0755). */
  mine: z.record(z.string().max(80), mineManifestSchema).optional(),
  /** Objects whose records the role may make or change itself (ADR 1001). */
  writes: z
    .record(
      z.string().max(80),
      z
        .object({
          where: z
            .record(z.string().max(40), z.array(z.string().min(1).max(100)).min(1).max(20))
            .optional(),
          create: z.boolean().optional(),
          change: z
            .object({
              any: z.boolean().optional(),
              made: z.boolean().optional(),
              through: z
                .object({ object: z.string().max(80), field: z.string().max(40) })
                .strict()
                .optional(),
            })
            .strict()
            .optional(),
        })
        .strict(),
    )
    .optional(),
});
export type RoleManifest = z.infer<typeof roleManifestSchema>;

/** A device role (ADR 0781): see `DeviceRoleSpec`. */
export const deviceRoleManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    description: z.string().min(10).max(500),
    permissions: z.array(z.string().max(80)).max(20).default([]),
    screen: z
      .object({ block: z.string().min(1).max(80), export: z.string().min(1).max(60) })
      .strict(),
  })
  .strict();
export type DeviceRoleManifest = z.infer<typeof deviceRoleManifestSchema>;

/** A view a screen can show (ADRs 1030 and 1032): see `ScreenViewSpec`. */
export const screenViewManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    description: z.string().min(10).max(500).optional(),
    block: z.string().min(1).max(80),
    export: z.string().min(1).max(80),
    read: z.string().min(1).max(40),
    selfSelect: z.literal(true).optional(),
    over: z.literal(true).optional(),
  })
  .strict();
export type ScreenViewManifest = z.infer<typeof screenViewManifestSchema>;

/** A role's or a tool's permission: `<extension id>:<word>`. */
export const EXTENSION_PERMISSION_RE = /^([a-z][a-z0-9]{1,29}):([a-z][a-zA-Z0-9]{0,39})$/;

/** A tool's permissions, one or several (any one opens it, ADR 0600); none when it declares none. */
export function toolPermissions(tool: {
  permission?: string | readonly string[] | undefined;
}): string[] {
  const p = tool.permission;
  return p === undefined ? [] : typeof p === "string" ? [p] : [...p];
}

export const viewManifestSchema = z.object({
  label: z.string().min(1).max(100),
  object: z.string().max(80),
  /** The view type (ADR 0056). Default table. */
  type: z.enum(["table", "board", "calendar", "gallery"]).optional(),
  filter: z.unknown().optional(),
  sort: z
    .object({ field: z.string().max(64), direction: z.enum(["asc", "desc"]).default("asc") })
    .optional(),
  columns: z.array(z.string().max(80)).max(100).optional(),
  groupBy: z.string().max(80).optional(),
  sumField: z.string().max(80).optional(),
  dateField: z.string().max(80).optional(),
  mode: z.enum(["month", "week", "agenda"]).optional(),
  imageField: z.string().max(80).optional(),
  cardFields: z.array(z.string().max(80)).max(8).optional(),
});
export type ViewManifest = z.infer<typeof viewManifestSchema>;

const RECORD_VIEW_TYPES = ["table", "board", "calendar", "gallery"] as const;

export const recordViewManifestSchema = z.object({
  label: z.string().min(1).max(100),
  on: z.string().min(1).max(80),
  view: z.object({
    type: z.enum(RECORD_VIEW_TYPES),
    object: z.string().min(1).max(80),
    relation: z.string().min(1).max(80),
    filter: z.unknown().optional(),
    sort: z
      .object({ field: z.string().max(64), direction: z.enum(["asc", "desc"]).default("asc") })
      .optional(),
    columns: z.array(z.string().max(80)).max(100).optional(),
    groupBy: z.string().max(80).optional(),
    sumField: z.string().max(80).optional(),
    dateField: z.string().max(80).optional(),
    mode: z.enum(["month", "week", "agenda"]).optional(),
    imageField: z.string().max(80).optional(),
    cardFields: z.array(z.string().max(80)).max(8).optional(),
  }),
  /**
   * The tab it is a section of (ADR 1000). Optional here so a manifest stored before it still
   * reads (the host then gives it a tab of its own); the check requires it on a record tab.
   */
  tab: z.string().regex(TAB_KEY_RE, TAB_KEY_MESSAGE).optional(),
  /** A table offers "Link a <record>", setting its relation to this record. */
  link: z.boolean().optional(),
  order: z.number().int().min(0).max(10_000).default(100),
});
export type RecordViewManifest = z.infer<typeof recordViewManifestSchema>;

/**
 * A dashboard an extension ships (stage 4b): read-only for everyone, listed beside the CRM's own
 * Overview while the extension is active, copyable. `home` makes it the default Home. The host
 * validates `filters` and `widgets` against its dashboard spec (ADR 0057) at check time.
 */
export const dashboardManifestSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  home: z.boolean().optional(),
  filters: z.array(z.record(z.string(), z.unknown())).max(8).default([]),
  widgets: z.array(z.record(z.string(), z.unknown())).min(1).max(30),
});
export type DashboardManifest = z.infer<typeof dashboardManifestSchema>;

export const settingManifestSchema = z.object({
  type: z.enum(["text", "number", "boolean", "select"]),
  label: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  required: z.boolean().optional(),
  default: z.union([z.string().max(1000), z.number(), z.boolean()]).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  options: z.array(optionSchema).max(200).optional(),
  personApproves: z.boolean().optional(),
  // Stage 168 (ADR 2280): a location may have its own value of it.
  byLocation: z.boolean().optional(),
  // The name a business's own words state it by (ADR 2392).
  says: z
    .object({
      name: z.string().regex(SAID_NAME, "two to six words in small letters").max(60),
      as: z.enum(["minutes", "days", "number"]),
      fields: z.array(z.string().max(81)).max(5).optional(),
    })
    .strict()
    .optional(),
});
export type SettingManifest = z.infer<typeof settingManifestSchema>;

export const permissionsManifestSchema = z.object({
  read: z.array(z.string().max(80)).max(100).default([]),
  write: z.array(z.string().max(80)).max(100).default([]),
  operations: z.array(z.string().max(100)).max(200).default([]),
  modules: z
    .array(
      z.enum(HOST_MODULES, {
        // A manifest written against the old contract is told the module's new name.
        error: (issue) =>
          (typeof issue.input === "string" ? renamedMessage(issue.input) : null) ??
          `Unknown host module; one of ${HOST_MODULES.join(", ")}`,
      }),
    )
    .max(HOST_MODULES.length)
    .default([]),
});
export type PermissionsManifest = z.infer<typeof permissionsManifestSchema>;

/** A shipped pack's staff screen (stage 47, ADR 0660): see `ScreenSpec`. */
export const screenManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    block: z.string().min(1).max(80),
    export: z.string().min(1).max(60),
    // Optional here, so a manifest installed before ADR 1316 is still read: the check requires it.
    width: z.enum(PAGE_WIDTHS).optional(),
    // Optional here for the same reason (ADR 2900): the check requires it.
    skeleton: z.enum(SKELETON_SHAPES).optional(),
    place: placeManifestSchema.optional(),
    // A part of Today's page (ADR 1410): see `TodayPartSuggestion`.
    onToday: z
      .object({
        lead: z.boolean().optional(),
        order: z.number().int().min(0).max(10_000).optional(),
      })
      .strict()
      .optional(),
    // The pack's own settings page (ADR 2132).
    onSettings: z.boolean().optional(),
    nav: z
      .never({
        error:
          "`nav` was replaced by `place: { key, order }` (ADR 1000): a screen suggests a place, and no longer names a section of its own",
      })
      .optional(),
    opens: z.array(z.string().max(80)).max(10).default([]),
    writes: z.array(z.string().max(81)).max(10).optional(),
    // Other packs whose hooks the screen is given (ADR 1385).
    uses: z.array(z.string().max(30)).max(5).optional(),
    usesIfInstalled: z.array(z.string().max(30)).max(5).optional(),
    record: z
      .object({
        object: z.string().min(1).max(81),
        as: z.string().min(1).max(40),
        // Optional here as on a record tab: the check requires it (ADR 1000).
        tab: z.string().regex(TAB_KEY_RE, TAB_KEY_MESSAGE).optional(),
        // In the page's header, not a tab (ADR 1880).
        at: z.literal("header").optional(),
        order: z.number().int().min(-100).max(10_000).optional(),
        // The fields it shows in place of the page's Details (ADR 2132).
        covers: z.array(z.string().max(60)).max(50).optional(),
      })
      .strict()
      .optional(),
    // The page of an object's records (ADR 1260): one of the objects the screen writes.
    page: z
      .object({ object: z.string().min(1).max(81) })
      .strict()
      .optional(),
  })
  .strict();
export type ScreenManifest = z.infer<typeof screenManifestSchema>;

/** A shipped pack's number on Today (stage 60, ADR 0870): see `TodayItemSpec`. */
export const todayItemManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    order: z.number().int().min(0).max(1000).optional(),
    // A string, not an enum: a money format is refused by the contract with the reason.
    format: z.string().min(1).max(20),
    sql: z.string().min(1).max(20_000),
    compare: z.enum(TODAY_ITEM_COMPARES).optional(),
    attention: z
      .union([
        z.object({ above: z.number().finite() }).strict(),
        z.object({ below: z.number().finite() }).strict(),
      ])
      .optional(),
    rows: z
      .object({
        sql: z.string().min(1).max(20_000),
        label: z.string().min(1).max(63),
        detail: z.string().min(1).max(63).optional(),
        record: z
          .object({ object: z.string().min(1).max(81), id: z.string().min(1).max(63) })
          .strict(),
      })
      .strict()
      .optional(),
    opens: z.array(z.string().max(80)).max(10),
    web: z
      .object({ screen: z.string().min(1).max(40) })
      .strict()
      .optional(),
  })
  .strict();
export type TodayItemManifest = z.infer<typeof todayItemManifestSchema>;

/** At most this many Today items per pack (stage 60). */
export const MAX_TODAY_ITEMS = 8;
/** A result column a Today item's rows name: `member`, `person_id`. */
export const COLUMN_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

/** A block and the component it exports, as a portal section names them (ADR 0710). */
const sectionBlockSchema = z
  .object({ block: z.string().min(1).max(80), export: z.string().min(1).max(60) })
  .strict();

/** A shipped pack's section of My account (stage 48, ADR 0710): see `PortalSectionSpec`. */
export const portalSectionManifestSchema = z
  .object({
    label: z.string().min(1).max(60),
    web: sectionBlockSchema.optional(),
    native: sectionBlockSchema.optional(),
    order: z.number().int(),
    has: z.array(z.string().max(81)).max(10),
  })
  .strict();
export type PortalSectionManifest = z.infer<typeof portalSectionManifestSchema>;

/** Where a pack's section may sit: before the base sections, which start at 60. */
export const PORTAL_ORDER = { min: 1, max: 59 } as const;

/** A screen's key, as a tool's: `desk`, `classList`. */
export const SCREEN_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
/** A block's name: lowercase words joined by hyphens (`bookings-desk`). */
export const BLOCK_NAME_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;
/** A component a block exports: `Desk`, `RosterWeek`. */
export const COMPONENT_NAME_RE = /^[A-Z][A-Za-z0-9]{0,59}$/;

/** A declared part's name (stage 78 step 5, ADR 1130): `sessionLesson`, `waitlist`. */
export const PART_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
/** At most this many packs a part needs. */
export const MAX_PART_NEEDS = 5;

/** A role a part adds, or what it adds to one of the pack's roles: checked once merged. */
const partRoleSchema = z
  .object({
    label: z.string().min(1).max(60).optional(),
    description: z.string().min(10).max(500).optional(),
    permissions: z.array(z.string().max(80)).max(20).optional(),
    read: z.array(z.string().max(80)).max(20).optional(),
  })
  .catchall(z.unknown());

/** One declared part (stage 78 step 5, ADR 1130): see `PartSpec`. */
export const partManifestSchema = z
  .object({
    label: z.string().min(1).max(100),
    description: z.string().min(1).max(1000),
    needs: z
      .array(z.string().max(30))
      .max(MAX_PART_NEEDS, `A part needs at most ${MAX_PART_NEEDS} packs`)
      .optional(),
    switchable: z.boolean().optional(),
    objects: z
      .never({
        error:
          "A part holds no whole objects: an object a business may not want is a reason for a separate pack (ADR 1130)",
      })
      .optional(),
    fields: z.record(z.string(), z.record(z.string(), fieldManifestSchema)).optional(),
    permissions: z
      .object({
        read: z.array(z.string().max(80)).max(100).optional(),
        write: z.array(z.string().max(80)).max(100).optional(),
        operations: z.array(z.string().max(100)).max(200).optional(),
      })
      .strict()
      .optional(),
    grantable: z.array(z.string().max(80)).max(20).optional(),
    grantableLabels: z.record(z.string().max(80), z.string().min(10).max(300)).optional(),
    restricted: z.array(z.string().max(80)).max(20).optional(),
    roles: z.record(z.string(), partRoleSchema).optional(),
    views: z.record(z.string(), viewManifestSchema).optional(),
    recordTabs: z.record(z.string(), recordViewManifestSchema).optional(),
    recordPanels: z.record(z.string(), recordViewManifestSchema).optional(),
    dashboards: z.record(z.string(), dashboardManifestSchema).optional(),
    tools: z.record(z.string(), toolManifestSchema).optional(),
    automations: z.record(z.string(), automationManifestSchema).optional(),
    screens: z.record(z.string(), screenManifestSchema).optional(),
    todayItems: z.record(z.string(), todayItemManifestSchema).optional(),
    portal: z.record(z.string(), portalSectionManifestSchema).optional(),
    documentVariants: z
      .record(
        z.string().max(81),
        z.record(z.string().max(200), z.record(z.string(), z.record(z.string(), z.unknown()))),
      )
      .optional(),
  })
  .strict();
export type PartManifest = z.infer<typeof partManifestSchema>;
