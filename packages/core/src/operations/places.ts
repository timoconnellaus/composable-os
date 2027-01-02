// `places.mine` (stage 79 step 5, ADR 1000): the caller's menu, decided by the host. The app's
// side menu, a place's tab strip, search (step 7), Settings → Your business (step 11)
// and the fixed-role shell (step 12) render this answer and nothing else.
//
// It reads the client's preset (`currentProduct`, code: no statement), the account's rights and
// every active extension's manifest: two statements whatever is installed, as `screens.mine`. A
// screen is the caller's by `screens.mine`'s own check; a list by whether the caller may call
// `record.list` on its object; a core page by whether it may call the operation its page reads
// with. Every pack role reaches it (`PACK_ROLE_CORE_READS`): its answer is the account's own.

import { jsonColumn } from "@composable-os/db";
import { CORE_PAGES, type CorePageId, SIDE_CREATES, SIDE_MANAGER } from "@composable-os/products";
import type { ExtensionManifest, ViewFilter } from "@composable-os/sdk";
import { z } from "zod";
import { aiOff } from "../ai/switch.ts";
import { planSources } from "../door/settings.ts";
import { extensionLabel } from "../extensions/label.ts";
import { filterSchema } from "../filter.ts";
import { guestObjects } from "../guests/target.ts";
import { type AnyOperation, defineOperation } from "../operation.ts";
import { loadStaffRights, personMayCall, type StaffRights } from "../pack-roles.ts";
import {
  buildPlaces,
  buildPlatform,
  buildSettings,
  buildSlices,
  CORE_SETTINGS,
  corePageOffer,
  type Offer,
  pagesLeftOut,
  type SettingsOffer,
} from "../places.ts";
import { currentGlossary, currentProduct, inProductWords } from "../product.ts";
import { buildSideMenu } from "../side-menu.ts";
import { activityList } from "./activity.ts";
import { agesSettings, agesUpdateSettings } from "./ages.ts";
import { agreementCreate, agreementList } from "./agreement.ts";
import { approvalList } from "./approval.ts";
import { checklistList, checklistSave } from "./checklist.ts";
import { dashboardList } from "./dashboard.ts";
import { doorSettingsGet, doorSettingsUpdate } from "./door.ts";
import { duplicateList, duplicateSettings, duplicateUpdateSettings } from "./duplicate.ts";
import { extensionSettingsUpdate } from "./extension-ui.ts";
import { guestSettingsGet, guestSettingsUpdate } from "./guests.ts";
import { healthSettingsGet, healthSettingsSet } from "./health.ts";
import { inboxList } from "./inbox.ts";
import { inboxSettingsGet, inboxSettingsUpdate } from "./inbox-settings.ts";
import { locationCreate, locationList } from "./location.ts";
import { noteKindsList, noteKindsSave } from "./note-kind.ts";
import { noticeList, noticeSettingsGet, noticeSettingsUpdate } from "./notice.ts";
import { openingHoursGet, openingHoursSet } from "./opening-hours.ts";
import { orderList, orderSettingsGet, orderSettingsUpdate } from "./order.ts";
import { organisationCreate, organisationList } from "./organisation.ts";
import { owingList } from "./owing.ts";
import { personCreate, personList } from "./person.ts";
import { personFind } from "./person-basics.ts";
import { proofKindSave, proofKinds, proofToCheck } from "./proof.ts";
import { recordCreate, recordList } from "./record.ts";
import { rewardSettingsGet, rewardSettingsUpdate } from "./rewards.ts";
import { routineMailGet, routineMailSettingsUpdate } from "./routine-mail.ts";
import { hasDoor, myScreens } from "./screens.ts";
import { settingsGet, settingsUpdate } from "./settings.ts";
import { subscriptionList } from "./subscription.ts";
import { suggestedContactList } from "./suggestions.ts";
import { taskCreate, taskListMine } from "./task.ts";
import { todayGet } from "./today.ts";
import { isManager } from "./user-places.ts";
import { agreementRules, agreementRulesSave } from "./waivers.ts";
import { warningSettingsGet, warningSettingsUpdate } from "./warning.ts";

const partOut = z.object({
  kind: z.enum(["screen", "list", "core"]),
  ref: z.string(),
  label: z.string(),
  route: z.string(),
});

const tabOut = z.object({
  key: z.string(),
  label: z.string(),
  parts: z.array(partOut).min(1),
  keywords: z.array(z.string()),
});

const placeOut = z.object({
  key: z.string(),
  label: z.string(),
  icon: z.string().nullable(),
  group: z.string().nullable(),
  tabs: z.array(tabOut),
});

/** One tab of a side menu's page; `view`, how a page with views shows it. */
const sideTabOut = tabOut.extend({
  view: z
    .object({
      shown: z.enum(["always", "any", "search"]),
      count: z.boolean(),
      reads: z.object({ object: z.string(), filter: filterSchema.nullable() }).nullable(),
      core: z.enum(["owing", "inbox"]).nullable(),
      row: z
        .object({
          kind: z.string(),
          name: z.string().nullable(),
          cells: z.record(z.string(), z.string()),
          at: z.string(),
        })
        .nullable(),
    })
    .nullable(),
});

const sidePageOut = placeOut.extend({
  tabs: z.array(sideTabOut),
  words: z.array(z.string()),
  /** One page with views, a button for each, in place of tabs. */
  views: z.boolean(),
  /** Its first view is one list of several things: the list's columns. */
  columns: z.array(z.object({ key: z.string(), label: z.string() })).nullable(),
  add: z.string().nullable(),
  oldest: z.boolean(),
});

/** The one side menu (ADR 2700): areas, each with its pages, the foot of a phone and Settings. */
const sideOut = z.object({
  areas: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      icon: z.string().nullable(),
      line: z.boolean(),
      /** Each a place in shape: a page of several things shows them as tabs. */
      pages: z.array(sidePageOut).min(1),
      settings: z.object({ label: z.string(), route: z.string() }).nullable(),
      packs: z.array(z.string()),
    }),
  ),
  add: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      icon: z.string(),
      /** A form of the app's own, else `route`. */
      create: z.enum(SIDE_CREATES).nullable(),
      route: z.string().nullable(),
      /** `route` is a list that opens with its form. */
      form: z.boolean(),
    }),
  ),
  bar: z.array(z.string()),
  more: z.boolean(),
  settings: z
    .object({
      route: z.string(),
      back: z.string(),
      groups: z.array(
        z.object({
          label: z.string(),
          entries: z.array(
            z.object({
              label: z.string(),
              route: z.string(),
              words: z.array(z.string()),
              under: z.array(z.object({ label: z.string(), route: z.string() })),
            }),
          ),
        }),
      ),
    })
    .nullable(),
});

/** The operations the app's own forms save with, for what Add offers. */
const CREATES = {
  person: personCreate,
  organisation: organisationCreate,
  task: taskCreate,
} as const;

const placesOut = z.object({
  /**
   * The client's product (`gym`, `crm`), or null: the menu is built from the packs' suggestions.
   * Named `preset` since stage 79 (the API keeps its fields, ADR 0417).
   */
  preset: z.string().nullable(),
  /** The role whose menu this is: `admin`, `member`, `viewer`, or the pack role's key (`staffmember`). */
  role: z.string(),
  places: z.array(placeOut),
  /**
   * The words in force for the business's product (stage 78 step 10, ADR 1400): each of the
   * platform's terms with its words for one and for other, the product's where it gives its own.
   * A screen's messages that refer to a term (`{term:customer}`) are filled from it; labels in
   * this answer and every other are in these words already.
   */
  glossary: z.record(z.string(), z.object({ one: z.string(), other: z.string() })),
  /**
   * The place everyone lands on (Today), in a product with slices
   * (stage 86 Part B, ADR 1080); null in one without.
   */
  landing: z.string().nullable(),
  /**
   * The caller's slices, in the product's order: each the keys of the caller's places in it, its
   * settings link and the packs its places hold. Empty in a product without slices.
   */
  slices: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      icon: z.string().nullable(),
      places: z.array(z.string()).min(1),
      settingsRoute: z.string().nullable(),
      settingsLabel: z.string(),
      packs: z.array(z.string()),
    }),
  ),
  /** The keys of the caller's places across every slice (People, Payments, Reports, Settings). */
  across: z.array(z.string()),
  /** Settings → Your business, by place: what the preset files under each, installed and readable. */
  settings: z.array(
    z.object({
      place: z.string(),
      label: z.string(),
      entries: z.array(
        z.object({
          kind: z.enum(["packSettings", "list", "screen", "core"]),
          ref: z.string(),
          label: z.string(),
          route: z.string(),
          mayChange: z.boolean(),
        }),
      ),
    }),
  ),
  /**
   * Settings → Platform (ADR 1430): the pages of the machinery the product shows its admins, in
   * its order, each with the words of its card. Empty for anyone but an admin.
   */
  platform: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      icon: z.string(),
      route: z.string(),
    }),
  ),
  /**
   * The addresses of the host's own pages the product leaves out, which search does not offer:
   * the Platform pages it does not show in Settings (ADR 1430) and the pages its kind of business
   * does not have (`without`, ADR 1440). Each still opens by its address for someone with the
   * right to what it shows.
   */
  leftOut: z.array(z.string()),
  /**
   * The one side menu (ADR 2700): `places` arranged into areas and pages, opening nothing they do
   * not. Absent for anyone but a person.
   */
  side: sideOut.optional(),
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
  proofs: proofToCheck as AnyOperation,
  activity: activityList as AnyOperation,
  inbox: inboxList as AnyOperation,
  orders: orderList as AnyOperation,
  subscriptions: subscriptionList as AnyOperation,
  owing: owingList as AnyOperation,
  tell: noticeList as AnyOperation,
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
export const CORE_SETTINGS_GATES: Readonly<
  Record<string, { reads: AnyOperation; writes: AnyOperation }>
> = {
  general: { reads: settingsGet as AnyOperation, writes: settingsUpdate as AnyOperation },
  locations: { reads: locationList as AnyOperation, writes: locationCreate as AnyOperation },
  openingHours: {
    reads: openingHoursGet as AnyOperation,
    writes: openingHoursSet as AnyOperation,
  },
  gettingIn: {
    reads: doorSettingsGet as AnyOperation,
    writes: doorSettingsUpdate as AnyOperation,
  },
  routineEmail: {
    reads: routineMailGet as AnyOperation,
    writes: routineMailSettingsUpdate as AnyOperation,
  },
  notices: {
    reads: noticeSettingsGet as AnyOperation,
    writes: noticeSettingsUpdate as AnyOperation,
  },
  agreements: { reads: agreementList as AnyOperation, writes: agreementCreate as AnyOperation },
  waivers: {
    reads: agreementRules as AnyOperation,
    writes: agreementRulesSave as AnyOperation,
  },
  health: {
    reads: healthSettingsGet as AnyOperation,
    writes: healthSettingsSet as AnyOperation,
  },
  ages: { reads: agesSettings as AnyOperation, writes: agesUpdateSettings as AnyOperation },
  proof: { reads: proofKinds as AnyOperation, writes: proofKindSave as AnyOperation },
  warnings: {
    reads: warningSettingsGet as AnyOperation,
    writes: warningSettingsUpdate as AnyOperation,
  },
  guests: {
    reads: guestSettingsGet as AnyOperation,
    writes: guestSettingsUpdate as AnyOperation,
  },
  rewards: {
    reads: rewardSettingsGet as AnyOperation,
    writes: rewardSettingsUpdate as AnyOperation,
  },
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
  /** Lists and screens with a place that the preset files under Settings (membership plans). */
  filed: ReadonlySet<string>,
): { offers: Map<string, Offer>; settings: SettingsOffer[] } {
  const offers = new Map<string, Offer>();
  const settings: SettingsOffer[] = [];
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
  const screens = myScreens(
    user,
    rights,
    rows.filter((r) => r.source === "shipped"),
  );
  for (const screen of screens) {
    if (screen.record && !screen.place) continue;
    const ref = `${screen.pack}/${screen.key}`;
    offers.set(ref, {
      part: { kind: "screen", ref, label: screen.label, route: screen.route },
      pack: screen.pack,
      suggests: screen.place,
      onToday: screen.onToday,
      passes: true,
    });
    // A set-up screen the preset files under Settings is offered there instead (ADR 2123). Its gate
    // is the tools it opens, the save among them: whoever is given it may change what it holds.
    if (filed.has(ref) && !rights.packRole) {
      settings.push({
        entry: {
          kind: "screen",
          ref,
          label: screen.label,
          route: screen.route,
          mayChange: true,
        },
        pack: screen.pack,
        suggests: null,
      });
    }
  }
  // A set-up list whose records have a screen as their page (ADR 1260) opens that screen
  // (ADR 2073), for whoever may open it.
  const setUpRoute = (object: string) =>
    screens.find((s) => s.page?.object === object)?.route ?? listRoute(object);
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
  let anyAges = false;
  let anyWho = false;
  let anyDoor = false;
  let anyRules = false;
  let anyJoined = false;
  for (const row of rows) {
    let manifest: ExtensionManifest;
    try {
      manifest = inProductWords(jsonColumn(row.manifest)) as ExtensionManifest;
    } catch {
      continue; // `screens.mine` says it once; a row that cannot be read offers nothing.
    }
    const mayList = (object: string) => personMayCall(recordList, user, rights, { object });
    for (const [name, object] of Object.entries(manifest.objects ?? {})) {
      const ref = `${row.id}.${name}`;
      if (object.ages) anyAges = true;
      if (object.houseRules) anyRules = true;
      if (object.whoCan) anyWho = true;
      if (hasDoor(object)) anyDoor = true;
      if (object.joined) anyJoined = true;
      if (object.navigation === "settings") {
        if (!isPackRole && mayList(ref)) {
          settings.push({
            entry: {
              kind: "list",
              ref,
              label: object.plural,
              route: setUpRoute(ref),
              mayChange: personMayCall(recordCreate, user, rights, { object: ref, values: {} }),
            },
            pack: row.id,
            suggests: object.place?.key ?? null,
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
        suggests: object.place ? { key: object.place.key, order: object.place.order ?? 100 } : null,
        passes,
      });
      // A list the preset files under Settings (membership plans) is offered there instead.
      if (filed.has(ref) && !isPackRole && passes) {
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
        filter: view.filter as ViewFilter | undefined,
      });
    }
    if (Object.keys(manifest.settings ?? {}).length > 0 && !isPackRole) {
      settings.push({
        entry: {
          kind: "packSettings",
          ref: row.id,
          label: extensionLabel(manifest.label),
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
  // Ages, and proof for a price, are for a business with something to set them on (ADRs 2041 and
  // 2301), and getting in is for one people come to (ADR 2290), as health holds are (stage 177).
  // Warnings are for one with house rules (ADR 2400), guests for one with something to bring them to
  // (ADR 2410), and rewards for one with plans to join on (stage 189). A trades business has none of
  // them.
  if (!anyWho) offers.delete("proofs");
  // Telling members is for a business people join (ADR 2480).
  if (!anyJoined) offers.delete("tell");
  const none = new Set([
    ...(anyAges ? [] : ["ages"]),
    ...(anyRules ? [] : ["warnings"]),
    ...(anyWho ? [] : ["proof"]),
    ...(guestObjects().length ? [] : ["guests"]),
    ...(planSources().length ? [] : ["rewards"]),
    ...(anyDoor ? [] : ["gettingIn", "health"]),
    ...(anyJoined ? [] : ["notices"]),
  ]);
  return {
    offers,
    settings: settings.filter(({ entry }) => entry.kind !== "core" || !none.has(entry.ref)),
  };
}

export const placesMine = defineOperation({
  name: "places.mine",
  description:
    "The signed-in person's menu in the admin: the places their role sees, in the business's " +
    "order and words, each with its tabs (a pack screen, a list or a core page, with its route), " +
    "how they group into the business's slices (each slice's places, its settings link and its " +
    "packs; the landing place; the places across every slice), the side menu made of them, " +
    "Settings → Your business grouped by the same places, and for an admin the pages of " +
    "Settings → Platform the product shows, with the addresses of the host's own pages the " +
    "product leaves out. Only what is installed and the " +
    "person may open is listed. Empty for anyone but a person. Read-only.",
  input: z.object({}),
  output: placesOut,
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(_input, ctx) {
    const product = currentProduct();
    const menu = product?.menu ?? null;
    if (ctx.actor !== "human" || ctx.principal.kind !== "staff") {
      return {
        preset: product?.id ?? null,
        role: "",
        glossary: currentGlossary(),
        places: [],
        landing: null,
        slices: [],
        across: [],
        settings: [],
        platform: [],
        leftOut: [],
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
    const filed = new Set(
      Object.values(menu?.settings ?? {}).flatMap((held) => [
        ...(held.lists ?? []),
        ...(held.screens ?? []),
      ]),
    );
    const { offers, settings } = offersOf(ctx.user, rights, rows, filed);
    const business = buildSettings(menu, settings);
    // A role with nothing to change in Settings has no Settings entry (U15).
    const changes = business.some((place) => place.entries.some((e) => e.mayChange));
    // AI turned off (ADR 1800): the assistant is in no menu, whoever's menu names it.
    const ai = !aiOff(ctx.aiEnv ?? {});
    const assistant = offers.get("assistant");
    if (assistant && !ai) offers.set("assistant", { ...assistant, passes: false });
    const page = offers.get("settings");
    if (page && ctx.user.role !== "admin" && !changes)
      offers.set("settings", { ...page, passes: false });
    const packRole = rights.packRole !== null;
    const isAdmin = ctx.user.role === "admin" && !packRole;
    const places = buildPlaces({ menu, role, packRole, offers });
    const platform = buildPlatform(menu, isAdmin, ai);
    // A manager is a member with more granted (ADR 2461): the side menu may arrange theirs its own way.
    const manager =
      !packRole &&
      ctx.user.role === "member" &&
      menu?.sideMenu?.roles[SIDE_MANAGER] !== undefined &&
      (await isManager(ctx.db, ctx.user.id));
    return {
      preset: product?.id ?? null,
      role,
      glossary: currentGlossary(),
      places,
      ...buildSlices(menu, places, business),
      settings: business,
      platform,
      leftOut: pagesLeftOut(menu, ai),
      side: buildSideMenu({
        menu,
        role: manager ? SIDE_MANAGER : role,
        packRole,
        offers,
        places,
        settings: business,
        platform,
        isAdmin,
        mayCreate: (what) => {
          const own = CREATES[what as keyof typeof CREATES];
          return own
            ? personMayCall(own as AnyOperation, ctx.user, rights)
            : personMayCall(recordCreate as AnyOperation, ctx.user, rights, {
                object: what,
                values: {},
              });
        },
      }),
    };
  },
});

export const placeOperations = [placesMine] as const;
