// The whole manifest's schema. Part of the extension manifest (`../manifest.ts`).

import { z } from "zod";
import { automationManifestSchema } from "../automation.ts";
import { journeySignalsManifestSchema } from "../journey-signals.ts";
import { measuresManifestSchema } from "../measures.ts";
import { messageBlanksManifestSchema } from "../message-blanks.ts";
import { routineMailManifestSchema } from "../routine-mail.ts";
import { PACK_TIERS } from "../tier.ts";
import { fieldManifestSchema } from "./fields.ts";
import { objectManifestSchema, PLACE_KEY_MESSAGE, PLACE_KEY_RE } from "./objects.ts";
import {
  dashboardManifestSchema,
  deviceRoleManifestSchema,
  partManifestSchema,
  permissionsManifestSchema,
  portalSectionManifestSchema,
  recordViewManifestSchema,
  roleManifestSchema,
  screenManifestSchema,
  screenViewManifestSchema,
  settingManifestSchema,
  todayItemManifestSchema,
  toolManifestSchema,
  viewManifestSchema,
} from "./surfaces.ts";

export const manifestSchema = z.object({
  id: z.string(),
  version: z.string(),
  contractVersion: z.number().int(),
  label: z.string().max(100).optional(),
  description: z.string().max(2000).optional(),
  /** General or domain (ADR 0980, stage 78 step 4); every shipped pack declares one. */
  tier: z.enum(PACK_TIERS).optional(),
  requires: z
    .array(z.string().regex(/^[a-z][a-z0-9]*$/))
    .max(10)
    .optional(),
  permissions: permissionsManifestSchema.default({
    read: [],
    write: [],
    operations: [],
    modules: [],
  }),
  objects: z.record(z.string(), objectManifestSchema).default({}),
  fields: z.record(z.string(), z.record(z.string(), fieldManifestSchema)).default({}),
  views: z.record(z.string(), viewManifestSchema).default({}),
  recordTabs: z.record(z.string(), recordViewManifestSchema).default({}),
  recordPanels: z.record(z.string(), recordViewManifestSchema).default({}),
  settings: z.record(z.string(), settingManifestSchema).default({}),
  /** The place the settings are about (ADR 1000). */
  settingsPlace: z.string().regex(PLACE_KEY_RE, PLACE_KEY_MESSAGE).optional(),
  dashboards: z.record(z.string(), dashboardManifestSchema).default({}),
  tools: z.record(z.string(), toolManifestSchema).default({}),
  automations: z.record(z.string(), automationManifestSchema).default({}),
  roles: z.record(z.string(), roleManifestSchema).default({}),
  /** A shipped pack's device roles, for an enrolled device (ADR 0781). */
  deviceRoles: z.record(z.string(), deviceRoleManifestSchema).optional(),
  /** A shipped pack's views a screen can show (ADRs 1030 and 1032). */
  screenViews: z.record(z.string(), screenViewManifestSchema).optional(),
  /** A shipped pack's page a paired screen draws (stage 83 step 5). */
  screenPage: z
    .object({ block: z.string().min(1).max(80), export: z.string().min(1).max(80) })
    .strict()
    .optional(),
  /** Tool permissions an admin may grant one by one (ADR 0449). */
  grantable: z.array(z.string().max(80)).max(20).optional(),
  /** A shipped extension's routine mail (ADR 0590). */
  routineMail: routineMailManifestSchema.optional(),
  /** A shipped extension's journey signals (stage 53, ADR 0802). */
  journeySignals: journeySignalsManifestSchema.optional(),
  /** A shipped pack's measures: figures about a Person rules read (stage 82, ADR 1020). */
  measures: measuresManifestSchema.optional(),
  /** A shipped pack's message blanks: places in a message the host fills (ADR 1471). */
  messageBlanks: messageBlanksManifestSchema.optional(),
  /** What each grantable permission gives, in plain words, for the admin (ADR 0600). */
  grantableLabels: z.record(z.string().max(80), z.string().min(10).max(300)).optional(),
  /** Tool permissions held by admins and by grant only (ADR 0625). */
  restricted: z.array(z.string().max(80)).max(20).optional(),
  /** The roster's rules this extension sets for the host (ADR 0626). */
  staffing: z
    .object({
      rosters: z.string().max(80),
      /** Who reads and locks pay (ADR 0627): a restricted permission of this extension. */
      pays: z.string().max(80).optional(),
      settings: z
        .object({
          offerCutoffMinutes: z.string().max(64).optional(),
          uncoveredDays: z.string().max(64).optional(),
          payPeriod: z.string().max(64).optional(),
          payPeriodStart: z.string().max(64).optional(),
          payPeriodDay: z.string().max(64).optional(),
          /** Staff record their time (stage 58, ADR 0850): a boolean setting, off by default. */
          recordsTime: z.string().max(64).optional(),
          /** How many days back time may be entered. */
          enterDays: z.string().max(64).optional(),
          /** Hours after a shift's end an open entry is marked finish missing. */
          finishMissingHours: z.string().max(64).optional(),
          /** Minutes an entry may differ from its shift and still match it (ADR 0851). */
          matchMinutes: z.string().max(64).optional(),
          /**
           * Pay counts approved recorded hours from this local date (ADR 0852): a text setting,
           * empty by default (pay from the roster). A pay holder's: needs `pays`.
           */
          recordedFrom: z.string().max(64).optional(),
          /**
           * What a certificate that has run out does (stage 186, ADR 2460): a select of `warn` and
           * `block`, `warn` by default. `block`: its person can't be put on work that needs it.
           */
          certificateRule: z.string().max(64).optional(),
          /** Days before a certificate ends its first reminder goes (0: none). A number. */
          certificateRemindFirst: z.string().max(64).optional(),
          /** Days before a certificate ends its last reminder goes (0: none). A number. */
          certificateRemindLast: z.string().max(64).optional(),
        })
        .strict()
        .optional(),
    })
    .strict()
    .optional(),
  /** A shipped pack's staff screens in the product's admin (stage 47, ADR 0660). */
  screens: z.record(z.string(), screenManifestSchema).optional(),
  /** A shipped pack's sections of My account (stage 48, ADR 0710). */
  portal: z.record(z.string(), portalSectionManifestSchema).optional(),
  /** A shipped pack's numbers on the owner's Today (stage 60, ADR 0870). */
  todayItems: z.record(z.string(), todayItemManifestSchema).optional(),
  /** Declared parts (stage 78 step 5, ADR 1130): on beside the packs they need, or switched on. */
  parts: z.record(z.string(), partManifestSchema).optional(),
});
export type ExtensionManifest = z.infer<typeof manifestSchema>;
