// `places.mine` (stage 79 step 5, ADR 1000; slices, stage 86 Part B, ADR 1080): the caller's menu,
// decided by the host. The top bar's links, the sidebar, a place's tab strip, the command palette
// (step 7), search's slices (stage 86 Part E), Settings → Your business (step 11) and the
// fixed-role shell (step 12) render this answer and nothing else. It carries the product's
// glossary and message file, so a screen's words need no other read (stage 86 Part H).
//
// It reads the client's preset (`currentProduct`, code: no statement), the account's rights and
// every active extension's manifest: two statements whatever is installed, as `screens.mine`. A
// screen is the caller's by `screens.mine`'s own check; a list by whether the caller may call
// `record.list` on its object; a core page by whether it may call the operation its page reads
// with. Every pack role reaches it (`PACK_ROLE_CORE_READS`): its answer is the account's own.
import { CORE_PAGES, type CorePageId, objectSlices } from "@composable-os/products";
import type { ExtensionManifest } from "@composable-os/sdk";
import { DEFAULT_GLOSSARY } from "@composable-os/sdk/messages";
import { z } from "zod";
import { type AnyOperation, defineOperation } from "../operation.ts";
import { loadStaffRights, personMayCall, type StaffRights } from "../pack-roles.ts";
import {
  buildMenu,
  buildSettings,
  CORE_SETTINGS,
  corePageOffer,
  type Offer,
  type SettingsOffer,
  withSettingsRoutes,
} from "../places.ts";
import { currentProduct } from "../product.ts";
import { activityList } from "./activity.ts";
import { agreementCreate, agreementList } from "./agreement.ts";
import { approvalList } from "./approval.ts";
import { checklistList, checklistSave } from "./checklist.ts";
import { dashboardList } from "./dashboard.ts";
import { duplicateList, duplicateSettings, duplicateUpdateSettings } from "./duplicate.ts";
import { extensionSettingsUpdate } from "./extension-ui.ts";
import { inboxList } from "./inbox.ts";
import { inboxSettingsGet, inboxSettingsUpdate } from "./inbox-settings.ts";
import { noteKindsList, noteKindsSave } from "./note-kind.ts";
import { orderList, orderSettingsGet, orderSettingsUpdate } from "./order.ts";
import { organisationList } from "./organisation.ts";
import { personList } from "./person.ts";
import { personFind } from "./person-basics.ts";
import { recordCreate, recordList } from "./record.ts";
import { routineMailGet, routineMailSettingsUpdate } from "./routine-mail.ts";
import { myScreens } from "./screens.ts";
import { settingsGet, settingsUpdate } from "./settings.ts";
import { subscriptionList } from "./subscription.ts";
import { suggestedContactList } from "./suggestions.ts";
import { taskListMine } from "./task.ts";
import { todayGet } from "./today.ts";

const partOut = z.object({
  kind: z.enum(["screen", "list", "core"]),
  ref: z.string(),
  label: z.string(),
  route: z.string(),
});

const placeOut = z.object({
  key: z.string(),
  label: z.string(),
  icon: z.string().nullable(),
  group: z.string().nullable(),
  tabs: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      parts: z.array(partOut).min(1),
      keywords: z.array(z.string()),
    }),
  ),
});

const placesOut = z.object({
  /**
   * The client's product (`gym`, `crm`), or null: the menu is built from the packs' suggestions.
   * Named `preset` since stage 79 (the API keeps its fields, ADR 0417).
   */
  preset: z.string().nullable(),
  /** The role whose menu this is: `admin`, `member`, `viewer`, or the pack role's key (`coach`). */
  role: z.string(),
  /**
   * Every place the caller sees, flat: Today, the slices' places, those across, then any added
   * after the product's. Kept for callers that read places (stage 79); the slices group them.
   */
  places: z.array(placeOut),
  /** Today: the first link across the top and where the caller lands; null when it holds nothing. */
  landing: placeOut.nullable(),
  /**
   * The slices the caller sees, in the product's order (stage 86 Part B): a slice with nothing the
   * caller may open is left out. One slice means no links across the top (Part C).
   */
  slices: z.array(
    z.object({
      key: z.string(),
      /** In the product's words. */
      label: z.string(),
      icon: z.string().nullable(),
      home: z.object({
        /** `/home/<key>`. */
        route: z.string(),
        /** The Today items it shows as numbers (`<pack>.<item>`, `host.<item>`), in order. */
        numbers: z.array(z.string()),
        /** The `work` object whose waiting rows it lists, when the caller may list it. */
        queue: z.string().nullable(),
        /** A pack screen that is its home instead of the shared part, when the caller may open it. */
        screen: z.string().nullable(),
      }),
      places: z.array(placeOut),
      /** `/settings/business/<key>` when its settings hold something the caller reads. */
      settingsRoute: z.string().nullable(),
    }),
  ),
  /** The places across every slice the caller sees: People, Payments, Reports and Settings. */
  across: z.array(placeOut),
  /**
   * Each installed object's slice (`<pack>.<object>` → slice key, or `across`), for opening a
   * record in its slice (Part E): the slice whose places, settings or home hold its list, else
   * its `partOf` parent's, else the slice of the record page that lists it, else its pack's.
   */
  objectSlices: z.record(z.string(), z.string()),
  /** The product's terms over the platform's (`{term:person}` → "member"), Part H. */
  glossary: z.record(z.string(), z.object({ one: z.string(), other: z.string() })),
  /** The product's message file, English: its slices' names (`slice.<key>`). */
  messages: z.record(z.string(), z.string()),
  /**
   * Settings → Your business, by group: General (`settings`) first, then each slice's settings
   * (by its key), then each place across's (People's, Payments'). Installed and readable only.
   */
  settings: z.array(
    z.object({
      place: z.string(),
      label: z.string(),
      entries: z.array(
        z.object({
          kind: z.enum(["packSettings", "list", "core", "screen"]),
          ref: z.string(),
          label: z.string(),
          route: z.string(),
          mayChange: z.boolean(),
        }),
      ),
    }),
  ),
});
export type MyPlaces = z.infer<typeof placesOut>;

/** The operation each core page reads with: the caller sees the page when it may call it. */
const CORE_PAGE_GATES: Readonly<Record<CorePageId, AnyOperation | "staff" | null>> = {
  today: todayGet as AnyOperation,
  tasks: taskListMine as AnyOperation,
  approvals: approvalList as AnyOperation,
  people: personList as AnyOperation,
  organisations: organisationList as AnyOperation,
  suggestedContacts: suggestedContactList as AnyOperation,
  duplicates: duplicateList as AnyOperation,
  activity: activityList as AnyOperation,
  inbox: inboxList as AnyOperation,
  orders: orderList as AnyOperation,
  subscriptions: subscriptionList as AnyOperation,
  dashboards: dashboardList as AnyOperation,
  // Settings is for someone with something to change there (step 11, U15): every staff account
  // but a pack role's passes here, and the handler then keeps it only for an admin or a person
  // who may change something in Your business. A person's own preferences are in the account menu.
  settings: "staff",
  // The machinery is in no menu (U14); reached by its URL and, from step 11, Settings → Platform.
  assistant: null,
  automations: null,
  trash: null,
  status: null,
};

/** The operations each of core's set-up pages reads and writes with (`CORE_SETTINGS`). */
const CORE_SETTINGS_GATES: Readonly<Record<string, { reads: AnyOperation; writes: AnyOperation }>> =
  {
    general: { reads: settingsGet as AnyOperation, writes: settingsUpdate as AnyOperation },
    routineEmail: {
      reads: routineMailGet as AnyOperation,
      writes: routineMailSettingsUpdate as AnyOperation,
    },
    agreements: { reads: agreementList as AnyOperation, writes: agreementCreate as AnyOperation },
    notes: { reads: noteKindsList as AnyOperation, writes: noteKindsSave as AnyOperation },
    duplicates: {
      reads: duplicateSettings as AnyOperation,
      writes: duplicateUpdateSettings as AnyOperation,
    },
    checklists: { reads: checklistList as AnyOperation, writes: checklistSave as AnyOperation },
    orders: {
      reads: orderSettingsGet as AnyOperation,
      writes: orderSettingsUpdate as AnyOperation,
    },
    inbox: { reads: inboxSettingsGet as AnyOperation, writes: inboxSettingsUpdate as AnyOperation },
  };

/** An object's route in the admin, opened on a saved view when one is named. */
const listRoute = (object: string, viewId?: string) =>
  viewId ? `/x/${object}?view=${encodeURIComponent(viewId)}` : `/x/${object}`;

/** Everything installed that a menu may hold, with the caller's gate decided. */
function offersOf(
  user: { id: string; role: import("../principals.ts").Role },
  rights: StaffRights,
  rows: readonly { id: string; manifest: string; source: string }[],
  /** Lists with a place that the product files under Settings (weekly classes, equipment). */
  filedLists: ReadonlySet<string>,
  /** Set-up screens the product files under a slice's settings (Team's patterns). */
  filedScreens: ReadonlySet<string>,
): { offers: Map<string, Offer>; settings: SettingsOffer[]; manifests: ExtensionManifest[] } {
  const offers = new Map<string, Offer>();
  const settings: SettingsOffer[] = [];
  const manifests = new Map<string, ExtensionManifest>();
  for (const row of rows) {
    try {
      manifests.set(row.id, JSON.parse(row.manifest) as ExtensionManifest);
    } catch {
      // `screens.mine` says it once; a row that cannot be read offers nothing.
    }
  }
  /** A suggestion's slice, read from the manifest (`PlaceSuggestion.slice`, stage 86). */
  const sliceOf = (place: unknown): { slice?: string } => {
    const slice = (place as { slice?: unknown } | undefined)?.slice;
    return typeof slice === "string" ? { slice } : {};
  };
  for (const id of Object.keys(CORE_PAGES) as CorePageId[]) {
    const gate = CORE_PAGE_GATES[id];
    const passes =
      gate === null
        ? false
        : gate === "staff"
          ? rights.packRole === null
          : personMayCall(gate, user, rights) ||
            // Members for a role that finds anyone by name with the basics (stage 79 step 12).
            (id === "people" && personMayCall(personFind as AnyOperation, user, rights));
    offers.set(id, corePageOffer(id, passes));
  }
  for (const screen of myScreens(
    user,
    rights,
    rows.filter((r) => r.source === "shipped"),
  )) {
    if (screen.record && !screen.place) continue;
    const ref = `${screen.pack}/${screen.key}`;
    const declared = manifests.get(screen.pack)?.screens?.[screen.key]?.place;
    offers.set(ref, {
      part: { kind: "screen", ref, label: screen.label, route: screen.route },
      pack: screen.pack,
      suggests: screen.place ? { ...screen.place, ...sliceOf(declared) } : null,
      passes: true,
    });
    // A set-up screen the product files under a slice's settings (Team's patterns).
    if (filedScreens.has(ref) && rights.packRole === null) {
      settings.push({
        entry: { kind: "screen", ref, label: screen.label, route: screen.route, mayChange: true },
        pack: screen.pack,
        suggests: null,
      });
    }
  }
  const isPackRole = rights.packRole !== null;
  // Core's own set-up pages: shown to whoever may read what the page shows, changeable by
  // whoever may write it.
  if (!isPackRole) {
    for (const [ref, page] of Object.entries(CORE_SETTINGS)) {
      const gate = CORE_SETTINGS_GATES[ref];
      if (!gate || !personMayCall(gate.reads, user, rights)) continue;
      settings.push({
        entry: {
          kind: "core",
          ref,
          label: page.label,
          route: page.route,
          mayChange: personMayCall(gate.writes, user, rights),
        },
        pack: "core",
        suggests: page.suggests,
      });
    }
  }
  for (const row of rows) {
    const manifest = manifests.get(row.id);
    if (!manifest) continue;
    const mayList = (object: string) => personMayCall(recordList, user, rights, { object });
    for (const [name, object] of Object.entries(manifest.objects ?? {})) {
      const ref = `${row.id}.${name}`;
      // A set-up list: a `setup` object, or one written before roles that says so (ADR 1080).
      const role = (object as { role?: unknown }).role;
      const setup = typeof role === "string" ? role === "setup" : object.navigation === "settings";
      if (setup) {
        if (!isPackRole && mayList(ref)) {
          settings.push({
            entry: {
              kind: "list",
              ref,
              label: object.plural,
              route: listRoute(ref),
              mayChange: personMayCall(recordCreate, user, rights, { object: ref, values: {} }),
            },
            pack: row.id,
            suggests: object.place?.key ?? null,
            ...sliceOf(object.place),
          });
        }
        continue;
      }
      // A pack role's small shell has no record pages (ADR 0660): its menu holds screens and the
      // core pages it reaches, never a list, whatever its role reads.
      const passes = !isPackRole && mayList(ref);
      offers.set(ref, {
        part: { kind: "list", ref, label: object.plural, route: listRoute(ref) },
        pack: row.id,
        suggests: object.place
          ? { key: object.place.key, order: object.place.order ?? 100, ...sliceOf(object.place) }
          : null,
        passes,
      });
      // A list the preset files under Settings (membership plans) is offered there instead.
      if (filedLists.has(ref) && !isPackRole && passes) {
        settings.push({
          entry: {
            kind: "list",
            ref,
            label: object.plural,
            route: listRoute(ref),
            mayChange: personMayCall(recordCreate, user, rights, { object: ref, values: {} }),
          },
          pack: row.id,
          suggests: null,
        });
      }
    }
    for (const [key, view] of Object.entries(manifest.views ?? {})) {
      const object = offers.get(view.object);
      if (!object || object.part.kind !== "list") continue;
      const ref = `${view.object}@${key}`;
      offers.set(ref, {
        part: {
          kind: "list",
          ref,
          label: view.label,
          route: listRoute(view.object, `vw_x_${row.id}_${key}`),
        },
        pack: row.id,
        // A saved view is held only by a preset naming it: it suggests no place of its own.
        suggests: null,
        passes: object.passes,
      });
    }
    if (Object.keys(manifest.settings ?? {}).length > 0 && !isPackRole) {
      settings.push({
        entry: {
          kind: "packSettings",
          ref: row.id,
          label: manifest.label ?? row.id,
          route: `/settings/extensions#${row.id}`,
          mayChange: personMayCall(extensionSettingsUpdate as AnyOperation, user, rights, {
            extension: row.id,
            values: {},
          }),
        },
        pack: row.id,
        suggests: manifest.settingsPlace ?? null,
      });
    }
  }
  return { offers, settings, manifests: [...manifests.values()] };
}

export const placesMine = defineOperation({
  name: "places.mine",
  description:
    "The signed-in person's menu in the admin: Today, the slices of the business their role " +
    "sees (each with its home, its places and its settings) and the places across every slice, " +
    "in the business's order and words, each place with its tabs (a pack screen, a list or a " +
    "core page, with its route); each object's slice; the product's glossary and words; and " +
    "Settings → Your business grouped by slice. Only what is installed and the person may open " +
    "is listed. Empty for anyone but a person. Read-only.",
  input: z.object({}),
  output: placesOut,
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(_input, ctx) {
    const product = currentProduct();
    const menu = product?.menu ?? null;
    const messages = { ...(product?.messages ?? {}) };
    const glossary = { ...DEFAULT_GLOSSARY, ...(product?.glossary ?? {}) };
    if (ctx.actor !== "human" || ctx.principal.kind !== "staff") {
      return {
        preset: product?.id ?? null,
        role: "",
        places: [],
        landing: null,
        slices: [],
        across: [],
        objectSlices: {},
        glossary,
        messages,
        settings: [],
      };
    }
    const [rights, rows] = await Promise.all([
      loadStaffRights(ctx.db, ctx.user.id),
      ctx.db
        .selectFrom("core_extensions")
        .select(["id", "manifest", "source"])
        .where("status", "=", "active")
        .orderBy("id")
        .execute(),
    ]);
    const role = rights.packRole?.key ?? rights.packRole?.name.split(".")[1] ?? ctx.user.role;
    const filed = [menu?.settings, ...(menu?.slices ?? []).map((s) => s.settings)];
    const filedLists = new Set(filed.flatMap((held) => held?.lists ?? []));
    const filedScreens = new Set(filed.flatMap((held) => held?.screens ?? []));
    const { offers, settings, manifests } = offersOf(
      ctx.user,
      rights,
      rows,
      filedLists,
      filedScreens,
    );
    const business = buildSettings(menu, settings, messages);
    // A role with nothing to change in Settings has no Settings entry (U15).
    const changes = business.some((place) => place.entries.some((e) => e.mayChange));
    const page = offers.get("settings");
    if (page && ctx.user.role !== "admin" && !changes)
      offers.set("settings", { ...page, passes: false });
    const built = buildMenu({
      menu,
      messages,
      role,
      packRole: rights.packRole !== null,
      offers,
    });
    return {
      preset: product?.id ?? null,
      role,
      places: built.places,
      landing: built.landing,
      slices: withSettingsRoutes(built.slices, business),
      across: built.across,
      objectSlices: menu ? objectSlices(menu, manifests) : neutralObjectSlices(manifests),
      glossary,
      messages,
      settings: business,
    };
  },
});

/** With no product, each object's slice is the place it suggests, or across for People's. */
function neutralObjectSlices(manifests: readonly ExtensionManifest[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const manifest of manifests) {
    for (const [name, object] of Object.entries(manifest.objects ?? {})) {
      const key = object.place?.key;
      if (!key) continue;
      out[`${manifest.id}.${name}`] = NEUTRAL_ACROSS_KEYS.includes(key) ? "across" : key;
    }
  }
  return out;
}

const NEUTRAL_ACROSS_KEYS = ["people", "organisations", "payments", "reports", "settings"];

export const placeOperations = [placesMine] as const;
