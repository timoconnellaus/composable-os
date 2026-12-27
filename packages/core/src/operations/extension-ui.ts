// What extensions declare for the host's UI to render (ADR 0058): record tabs and panels on any
// object's record page (`view.recordViews`), and typed settings (`extensionSettings.*`).
// Extensions ship no UI; these read active extensions' manifests and return plain view specs.
//
// A record page's tabs are named by key (stage 79 step 9, ADR 1000, U26): core's own sections and
// every pack's record tabs, tabbed panels and record screens each name the tab they are a section
// of, and sections naming one key are one tab. The client's preset orders and labels the keys;
// with none, they follow `RECORD_TAB_KEYS` and are labelled by their words.

import { jsonColumn } from "@composable-os/db";
import { type Menu, placedRecordSections } from "@composable-os/products";
import {
  type ObjectManifest,
  RECORD_TAB_KEYS,
  type RecordViewManifest,
  type SaidNumber,
  type ScreenManifest,
  type SettingManifest,
  saidAs,
  type ToolManifest,
  tabLabel,
} from "@composable-os/sdk";
import { z } from "zod";
import { papersToRenew } from "../agreements/numbers.ts";
import { ValidationError } from "../errors.ts";
import { extensionLabel } from "../extensions/label.ts";
import { getObject } from "../fields/index.ts";
import type { Filter } from "../filter.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { currentProduct, inProductWords } from "../product.ts";
import { assertRecordedFrom } from "../staffing/pay.ts";
import { recordedFromDeclaration } from "../staffing/rosterers.ts";
import { rowUserId } from "../users.ts";
import { objectViewSpecSchema, validateViewSpec, viewObjectName } from "../views/spec.ts";
import { type MyScreen, screensMine } from "./screens.ts";

interface ActiveManifest {
  id: string;
  label: string;
  manifest: {
    label?: string;
    objects?: Record<string, ObjectManifest>;
    recordTabs?: Record<string, RecordViewManifest>;
    recordPanels?: Record<string, RecordViewManifest>;
    settings?: Record<string, SettingManifest>;
    tools?: Record<string, ToolManifest>;
    screens?: Record<string, ScreenManifest>;
  };
}

export async function activeManifests(ctx: {
  db: import("kysely").Kysely<import("@composable-os/db").CoreDatabase>;
}): Promise<ActiveManifest[]> {
  const rows = await ctx.db
    .selectFrom("core_extensions")
    .select(["id", "manifest"])
    .where("status", "=", "active")
    .orderBy("id")
    .execute();
  return rows.map((row) => {
    const manifest = inProductWords(jsonColumn(row.manifest)) as ActiveManifest["manifest"];
    return { id: row.id, label: extensionLabel(manifest.label), manifest };
  });
}

const recordViewSchema = z.object({
  id: z.string().describe("<extension>.<name>, unique on the page"),
  extension: z.string(),
  kind: z.enum(["tab", "panel"]),
  label: z.string(),
  /**
   * The tab key it is a section of (ADR 1000). Null: a side panel. A record tab stored before
   * tab keys has its own key, `<extension>.<name>`.
   */
  tab: z.string().nullable(),
  order: z.number(),
  /** The field of spec.object that must equal the current record's id. */
  relation: z.string(),
  /**
   * A table that offers "Link a <record>": picking one of spec.object's records the person may
   * change sets its `relation` to the current record (`record.update`).
   */
  link: z.boolean(),
  spec: objectViewSpecSchema.nullable(),
  /** Why the declaration could not be turned into a view (it is then not rendered). */
  error: z.string().nullable(),
});
export type RecordView = z.infer<typeof recordViewSchema>;

const recordActionSchema = z.object({
  id: z.string().describe("<extension>.<tool>"),
  extension: z.string(),
  /** The operation to call: x.<extension>.<tool>. */
  operation: z.string(),
  label: z.string(),
  /** The input field that takes the record's id. */
  idInput: z.string(),
  confirm: z.string().nullable(),
  /** One choice to ask for first, passed in the `input` field. */
  ask: z
    .object({
      input: z.string(),
      label: z.string(),
      options: z.array(z.object({ value: z.string(), label: z.string() })),
    })
    .nullable(),
  /** The button is hidden while the record's field holds one of the values. */
  hideWhen: z.object({ field: z.string(), values: z.array(z.string()) }).nullable(),
});
export type RecordAction = z.infer<typeof recordActionSchema>;

/** A record tab or panel declaration → a validated object view spec (without the record filter). */
function toRecordView(
  extension: string,
  name: string,
  kind: "tab" | "panel",
  entry: RecordViewManifest,
): RecordView {
  const base = {
    id: `${extension}.${name}`,
    extension,
    kind,
    label: entry.label,
    tab: entry.tab ?? (kind === "tab" ? `${extension}.${name}` : null),
    order: entry.order ?? 100,
    relation: entry.view.relation,
    link: entry.link === true && entry.view.type === "table",
  };
  try {
    const object = getObject(entry.view.object);
    if (!object) throw new ValidationError(`Unknown object ${entry.view.object}`);
    if (!object.fields.some((f) => f.name === entry.view.relation && f.filterable)) {
      throw new ValidationError(
        `${entry.view.object} has no filterable field ${entry.view.relation}`,
      );
    }
    const titleField =
      object.titleField ?? object.fields.find((f) => f.name !== "id")?.name ?? "id";
    const system = new Set(["id", "createdAt", "updatedAt", "createdBy", entry.view.relation]);
    const shown = object.fields
      .filter((f) => !system.has(f.name) && f.column && (!object.extension || f.extension))
      .map((f) => f.name);
    const columns =
      entry.view.columns ?? [titleField, ...shown.filter((n) => n !== titleField)].slice(0, 5);
    const spec = validateViewSpec(
      objectViewSpecSchema.parse({
        ...entry.view,
        filter: (entry.view.filter as Filter | undefined) ?? null,
        columns,
        cardFields: entry.view.cardFields ?? [],
      }),
    );
    return { ...base, spec, error: null };
  } catch (error) {
    return { ...base, spec: null, error: error instanceof Error ? error.message : String(error) };
  }
}

const sectionBase = {
  /** Unique on the page: core's `<id>`, a view's `<extension>.<name>`, a screen's `<pack>.<key>`. */
  id: z.string(),
  /** Its heading inside the tab. */
  label: z.string(),
  order: z.number(),
};
const pageSectionSchema = z.discriminatedUnion("kind", [
  /** One of core's own: the app draws it by `id` (`timeline`, `agreements`, …). */
  z.object({ kind: z.literal("core"), ...sectionBase }),
  /** A pack's record tab or tabbed panel: `view` lists another object's records. */
  z.object({ kind: z.literal("view"), ...sectionBase, view: recordViewSchema }),
  /** A pack's record screen the caller may open, given the record's id as the prop `as`. */
  z.object({
    kind: z.literal("screen"),
    ...sectionBase,
    pack: z.string(),
    key: z.string(),
    as: z.string(),
  }),
]);
export type PageSection = z.infer<typeof pageSectionSchema>;

const pageTabSchema = z.object({
  /** The tab key (`bookings`), which the page's URL names. */
  key: z.string(),
  /** The preset's word for it, else the key's words. */
  label: z.string(),
  /** Its sections, in order. A tab is listed only with at least one. */
  sections: z.array(pageSectionSchema),
});
export type PageTab = z.infer<typeof pageTabSchema>;

const pageHeaderSchema = z.object({
  /** Unique on the page: `<pack>.<key>`. */
  id: z.string(),
  label: z.string(),
  order: z.number(),
  pack: z.string(),
  key: z.string(),
  as: z.string(),
});
export type PageHeader = z.infer<typeof pageHeaderSchema>;

/**
 * A page's sections grouped into tabs by key: the preset's tabs in its order and words, then the
 * tabs the record's own pack lays out (`recordPage`, ADR 1880), then any other key in
 * `RECORD_TAB_KEYS`'s order, then by its first section, labelled by its words. A key with no
 * section is no tab.
 */
export function groupPageTabs(
  object: string,
  sections: readonly (PageSection & { tab: string })[],
  preset: Menu | null,
  laidOut: readonly { key: string; label?: string | undefined }[] = [],
): PageTab[] {
  const byKey = new Map<string, (PageSection & { tab: string })[]>();
  for (const section of sections) {
    const list = byKey.get(section.tab) ?? [];
    list.push(section);
    byKey.set(section.tab, list);
  }
  const ordered = preset?.recordTabs?.[object] ?? [];
  const known: readonly string[] = RECORD_TAB_KEYS;
  const first = (key: string) => Math.min(...(byKey.get(key) ?? []).map((s) => s.order));
  const rank = (key: string) => {
    const atPreset = ordered.findIndex((t) => t.key === key);
    if (atPreset >= 0) return [0, atPreset, 0] as const;
    const atOwn = laidOut.findIndex((t) => t.key === key);
    if (atOwn >= 0) return [1, atOwn, 0] as const;
    const atKnown = known.indexOf(key);
    return atKnown >= 0 ? ([2, atKnown, 0] as const) : ([3, 0, first(key)] as const);
  };
  const keys = [...byKey.keys()].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.localeCompare(b);
  });
  const labels = new Set<string>();
  return keys.map((key) => {
    const list = (byKey.get(key) ?? []).sort(
      (a, b) => a.order - b.order || a.id.localeCompare(b.id),
    );
    // A record tab stored before tab keys is a tab of its own (`<extension>.<name>`), named as it was.
    let label =
      ordered.find((t) => t.key === key)?.label ??
      laidOut.find((t) => t.key === key)?.label ??
      (key.includes(".") ? (list[0]?.label ?? key) : tabLabel(key));
    // Two tabs never share a label (U26): a key whose words a preset gave another tab is named
    // by its own key's words beside it.
    if (labels.has(label)) label = `${label} (${key})`;
    labels.add(label);
    return { key, label, sections: list.map(({ tab: _tab, ...section }) => section) };
  });
}

export const viewRecordViews = defineOperation({
  name: "view.recordViews",
  description:
    "List the tabs and side panels extensions add to an object's record page: each is a view " +
    "spec (table, board, calendar or gallery) of another object, to be filtered to records " +
    "whose `relation` field equals the record's id. Also lists the record actions (extension " +
    "tools shown as buttons on the page, such as Convert to deal), and `pageTabs`: the page's " +
    "tabs in order, each a question about the record (Bookings, Payments) holding its sections " +
    "from the host and every installed pack, ordered and named by the business's preset or the " +
    "record's own pack. `headers` are the screens drawn beside the record's name, `badge` the " +
    "field shown there and `list` the screen its records are listed on. Read-only.",
  input: z.object({ object: viewObjectName }),
  output: z.object({
    /** Every pack's record tab as a flat list. Kept for clients built before `pageTabs`. */
    tabs: z.array(recordViewSchema),
    /** Every pack's record panel; one with a `tab` is drawn in `pageTabs`, not beside the page. */
    panels: z.array(recordViewSchema),
    actions: z.array(recordActionSchema),
    pageTabs: z.array(pageTabSchema),
    /** Record screens drawn in the page's header, in order (ADR 1880), that the caller may open. */
    headers: z.array(pageHeaderSchema),
    /** The object's field shown as a badge beside the record's name, or null. */
    badge: z.string().nullable(),
    /** The pack's own list of these records, when the caller may open it, or null. */
    list: z.object({ label: z.string(), route: z.string() }).nullable(),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const tabs: RecordView[] = [];
    const panels: RecordView[] = [];
    const actions: RecordAction[] = [];
    // Record screens the caller may open (screens.mine's own gate), with the tab each names.
    const { screens: mine } = (await screensMine.handler({}, ctx)) as { screens: MyScreen[] };
    const recordScreens = mine.filter((screen) => screen.record?.object === input.object);
    const headerIds = new Map<string, number>();
    const screenTabs = new Map<string, { tab: string; order: number }>();
    const manifests = await activeManifests(ctx);
    // How the object's own pack lays its page out (ADR 1880).
    const [ownerId, local] = input.object.split(".");
    const layout = local
      ? manifests.find((m) => m.id === ownerId)?.manifest.objects?.[local]?.recordPage
      : undefined;
    for (const { id, manifest } of manifests) {
      for (const [key, screen] of Object.entries(manifest.screens ?? {})) {
        if (screen.record?.object === input.object && screen.record.at === "header") {
          headerIds.set(`${id}.${key}`, screen.record.order ?? 1);
        } else if (screen.record?.object === input.object) {
          screenTabs.set(`${id}.${key}`, {
            tab: screen.record.tab ?? `${id}.${key}`,
            // A screen leads its tab, after only a core summary: it is the pack's own page for
            // this record. One that names an order below 0 stands above the summary too.
            order: screen.record.order ?? 1,
          });
        }
      }
      for (const [name, tool] of Object.entries(manifest.tools ?? {})) {
        const action = tool.recordAction;
        if (action?.object !== input.object) continue;
        actions.push({
          id: `${id}.${name}`,
          extension: id,
          operation: `x.${id}.${name}`,
          label: action.label,
          idInput: action.idInput,
          confirm: action.confirm ?? null,
          ask: action.ask ?? null,
          hideWhen: action.hideWhen ?? null,
        });
      }
      for (const [name, entry] of Object.entries(manifest.recordTabs ?? {})) {
        if (entry.on === input.object) tabs.push(toRecordView(id, name, "tab", entry));
      }
      for (const [name, entry] of Object.entries(manifest.recordPanels ?? {})) {
        if (entry.on === input.object) panels.push(toRecordView(id, name, "panel", entry));
      }
    }
    const byOrder = (a: RecordView, b: RecordView) => a.order - b.order || a.id.localeCompare(b.id);
    tabs.sort(byOrder);
    panels.sort(byOrder);
    // What a person can book is shown where something here books a person (ADR 2060).
    const books = manifests.some(({ manifest }) =>
      Object.values(manifest.objects ?? {}).some((object) => object.personRules),
    );
    const sections: (PageSection & { tab: string })[] = [
      ...placedRecordSections(input.object, layout?.tabs)
        .filter((s) => s.needs !== "bookings" || books)
        .map((s) => ({
          kind: "core" as const,
          id: s.id,
          label: s.label,
          order: s.order,
          tab: s.tab,
        })),
      // A declaration the host could not turn into a view is not drawn.
      ...[...tabs, ...panels]
        .filter((view): view is RecordView & { tab: string } => Boolean(view.spec && view.tab))
        .map((view) => ({
          kind: "view" as const,
          id: view.id,
          label: view.label,
          order: view.order,
          view,
          tab: view.tab,
        })),
      ...recordScreens.flatMap((screen) => {
        const id = `${screen.pack}.${screen.key}`;
        const place = screenTabs.get(id);
        if (!place || !screen.record) return [];
        return [
          {
            kind: "screen" as const,
            id,
            label: screen.label,
            order: place.order,
            pack: screen.pack,
            key: screen.key,
            as: screen.record.as,
            tab: place.tab,
          },
        ];
      }),
    ];
    const headers = recordScreens
      .flatMap((screen): PageHeader[] => {
        const id = `${screen.pack}.${screen.key}`;
        const order = headerIds.get(id);
        if (order === undefined || !screen.record) return [];
        const { pack, key, label } = screen;
        return [{ id, label, order, pack, key, as: screen.record.as }];
      })
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const list = layout?.list
      ? mine.find((screen) => screen.pack === ownerId && screen.key === layout.list)
      : undefined;
    return {
      tabs,
      panels,
      actions,
      pageTabs: groupPageTabs(input.object, sections, currentProduct()?.menu ?? null, layout?.tabs),
      headers,
      badge: layout?.badge ?? null,
      list: list ? { label: list.label, route: list.route } : null,
    };
  },
});

/** The filter a record view lists with: its own filter AND relation = the record's id. */
export function recordViewFilter(
  view: Pick<RecordView, "relation" | "spec">,
  recordId: string,
): Filter {
  const own = view.spec?.filter;
  const match: Filter = { field: view.relation, op: "eq", value: recordId };
  return own ? { and: [match, own] } : match;
}

// --- Settings ------------------------------------------------------------------------------------

const settingValue = z.union([z.string().max(1000), z.number(), z.boolean(), z.null()]);

const extensionSettingsSchema = z.object({
  extension: z.string(),
  label: z.string(),
  settings: z.record(
    z.string(),
    z.object({
      type: z.enum(["text", "number", "boolean", "select"]),
      label: z.string(),
      description: z.string().nullable(),
      required: z.boolean(),
      byLocation: z.boolean().describe("A location may have its own (location.values.set)"),
      default: settingValue,
      min: z.number().nullable(),
      max: z.number().nullable(),
      options: z.array(z.object({ value: z.string(), label: z.string() })).nullable(),
    }),
  ),
  values: z.record(z.string(), settingValue),
  updatedAt: z.string().nullable(),
});
export type ExtensionSettings = z.infer<typeof extensionSettingsSchema>;

async function storedSettings(
  ctx: { db: import("kysely").Kysely<import("@composable-os/db").CoreDatabase> },
  ids: string[],
) {
  if (!ids.length) return new Map<string, { value: Record<string, unknown>; updatedAt: string }>();
  const rows = await ctx.db
    .selectFrom("core_extension_settings")
    .selectAll()
    .where("extension_id", "in", ids)
    .execute();
  return new Map(
    rows.map((r) => [
      r.extension_id,
      { value: jsonColumn(r.value) as Record<string, unknown>, updatedAt: r.updated_at },
    ]),
  );
}

function describeSettings(
  ext: ActiveManifest,
  stored: { value: Record<string, unknown>; updatedAt: string } | undefined,
): ExtensionSettings {
  const settings: ExtensionSettings["settings"] = {};
  const values: ExtensionSettings["values"] = {};
  for (const [name, s] of Object.entries(ext.manifest.settings ?? {})) {
    settings[name] = {
      type: s.type,
      label: s.label,
      description: s.description ?? null,
      required: Boolean(s.required),
      byLocation: Boolean(s.byLocation),
      default: s.default ?? null,
      min: s.min ?? null,
      max: s.max ?? null,
      options: s.options ? s.options.map((o) => ({ value: o.value, label: o.label })) : null,
    };
    const value = stored?.value[name];
    values[name] =
      value === undefined ? (s.default ?? null) : (value as string | number | boolean | null);
  }
  return {
    extension: ext.id,
    label: ext.label,
    settings,
    values,
    updatedAt: stored?.updatedAt ?? null,
  };
}

export const extensionSettingsList = defineOperation({
  name: "extensionSettings.list",
  description:
    "List the typed settings every active extension declares, with their current values " +
    "(defaults where unset). Read-only.",
  input: z.object({ extension: z.string().max(40).optional() }),
  output: z.object({ items: z.array(extensionSettingsSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const exts = (await activeManifests(ctx)).filter(
      (e) =>
        Object.keys(e.manifest.settings ?? {}).length > 0 &&
        (!input.extension || e.id === input.extension),
    );
    const stored = await storedSettings(
      ctx,
      exts.map((e) => e.id),
    );
    return { items: exts.map((e) => describeSettings(e, stored.get(e.id))) };
  },
});

/** Whether a setting takes a value: the usual one, or a location's own (ADR 2280). */
export function settingAccepts(setting: SettingManifest, value: unknown): boolean {
  return (
    (setting.type === "text" && typeof value === "string") ||
    (setting.type === "boolean" && typeof value === "boolean") ||
    (setting.type === "number" &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      (setting.min === undefined || value >= setting.min) &&
      (setting.max === undefined || value <= setting.max)) ||
    (setting.type === "select" &&
      typeof value === "string" &&
      (setting.options ?? []).some((o) => o.value === value))
  );
}
/**
 * A number a paper states changed (ADR 2392): the admins are told which papers now say the old one.
 * The papers people signed, and the version in force, keep their words.
 */
async function tellOfPapers(
  ctx: HandlerContext,
  declared: Record<string, SettingManifest>,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Promise<void> {
  const say = (values: Record<string, unknown>): SaidNumber[] =>
    Object.entries(declared).flatMap(([name, s]) => {
      const value = values[name] ?? s.default;
      return s.says && typeof value === "number"
        ? [{ name: s.says.name, words: saidAs(value, s.says.as), label: s.label }]
        : [];
    });
  for (const paper of await papersToRenew(ctx.db, say(before), say(after))) {
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: paper.title,
        body: paper.body,
        dedupeKey: `agreement.numbers:${paper.id}:${ctx.now}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
  }
}

/**
 * The settings of the extension whose tool asks, and of no other (stage 143, ADR 2031): a member's
 * call follows a setting of its pack (whether members may make their own workouts) without
 * `extensionSettings.list`, which is staff's. The host names the extension, never the input, and
 * what of it the member hears is the tool's own reviewed answer.
 */
export const extensionSettingsMine = defineOperation({
  name: "extensionSettings.mine",
  description:
    "From a tool: the current values of the calling extension's own settings (defaults where " +
    "unset), for a tool that customers and visitors may call. Never another extension's. " +
    "Read-only.",
  input: z.object({}).strict(),
  output: z.object({ values: z.record(z.string(), settingValue) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  toolOnly: true,
  // Reads one row of core_extension_settings, which the visibility seam does not cover (ADR 0413).
  hostInternal: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    const id = ctx.callingTool?.extension ?? ctx.extension?.id;
    const ext = id ? (await activeManifests(ctx)).find((e) => e.id === id) : undefined;
    if (!ext) throw new ValidationError("Only an active extension's own tool may ask");
    const stored = await storedSettings(ctx, [ext.id]);
    return { values: describeSettings(ext, stored.get(ext.id)).values };
  },
});

export const extensionSettingsUpdate = defineOperation({
  name: "extensionSettings.update",
  description:
    "Change an extension's settings (admins). Values are checked against the types the " +
    "extension declares; null resets one to its default. Returns the settings.",
  input: z.object({
    extension: z.string().min(1).max(40),
    values: z.record(z.string().max(40), settingValue),
  }),
  output: extensionSettingsSchema,
  permission: "extensions:manage",
  risk: "write",
  async handler(input, ctx) {
    const ext = (await activeManifests(ctx)).find((e) => e.id === input.extension);
    if (!ext)
      throw new ValidationError(`No active extension ${input.extension}`, { field: "extension" });
    const declared = ext.manifest.settings ?? {};
    const stored = (await storedSettings(ctx, [ext.id])).get(ext.id);
    const next: Record<string, unknown> = { ...(stored?.value ?? {}) };
    for (const [name, value] of Object.entries(input.values)) {
      const setting = declared[name];
      if (!setting) {
        throw new ValidationError(`${ext.id} has no setting ${name}`, {
          field: name,
          allowed: Object.keys(declared),
        });
      }
      if (value === null) {
        if (setting.required && setting.default === undefined) {
          throw new ValidationError(`${setting.label} is required`, { field: name });
        }
        delete next[name];
        continue;
      }
      if (!settingAccepts(setting, value)) {
        throw new ValidationError(`Invalid value for ${setting.label}`, { field: name });
      }
      next[name] = value;
    }
    // Where pay counts recorded hours from (stage 58, ADR 0852): a date after the last locked pay
    // period, so nothing a locked period counted moves.
    const recordedFrom = await recordedFromDeclaration(ctx.db);
    if (
      recordedFrom?.extension === ext.id &&
      Object.hasOwn(input.values, recordedFrom.setting) &&
      input.values[recordedFrom.setting] !== (stored?.value ?? {})[recordedFrom.setting]
    ) {
      await assertRecordedFrom(ctx.db, input.values[recordedFrom.setting]);
    }
    ctx.write(
      ctx.db
        .insertInto("core_extension_settings")
        .values({
          extension_id: ext.id,
          value: JSON.stringify(next),
          updated_at: ctx.now,
          updated_by: rowUserId(ctx.user),
        })
        .onConflict((oc) =>
          oc.column("extension_id").doUpdateSet({
            value: JSON.stringify(next),
            updated_at: ctx.now,
            updated_by: rowUserId(ctx.user),
          }),
        ),
    );
    await tellOfPapers(ctx, declared, stored?.value ?? {}, next);
    ctx.recordChange({
      object: "extension",
      id: ext.id,
      action: "update",
      before: { settings: stored?.value ?? {} },
      after: { settings: next },
    });
    return describeSettings(ext, { value: next, updatedAt: ctx.now });
  },
});

export const extensionUiOperations = [
  viewRecordViews,
  extensionSettingsList,
  extensionSettingsMine,
  extensionSettingsUpdate,
] as const;
