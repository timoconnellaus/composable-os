// Which of the shipped packs' staff screens the caller may open (stage 47, ADR 0660). The admin's
// navigation and record tabs render this answer and nothing else; a screen opened by URL that is
// not in it renders "not found", and the block's own calls are the host's to refuse anyway.
//
// A screen is listed when its pack is installed, active and shipped; the admin's build holds that
// pack's screens as this row declares them (`setBuiltScreens`: the build's gate fingerprint of each
// pack in the repository, so a row holding a pack's id with another manifest lists nothing); and
// the caller passes the pipeline's own authority check (`staffAuthority`: their role, pack role,
// grants and restricted permissions) for every tool its gate names, as a person, and may write
// every object it `writes`. The answer names nothing else: no counts, nothing greyed out. Screens
// are for people, so any other actor gets an empty list (an assistant has the tools). Staff only:
// a customer or the public is told no such operation exists.
//
// Two statements whatever is installed: the account's rights (with its pack role's manifest) and
// the shipped manifests. A pack role reaches this one core read beside its own tools
// (`PACK_ROLE_CORE_READS`), so a coach's or a door account's admin can ask it.

import { jsonColumn } from "@composable-os/db";
import {
  type ExtensionManifest,
  placeLabel,
  type ScreenManifest,
  screenGateFingerprint,
} from "@composable-os/sdk";
import { z } from "zod";
import { toolOperation } from "../extensions/tools.ts";
import { type AnyOperation, defineOperation } from "../operation.ts";
import { loadStaffRights, personMayCall, type StaffRights } from "../pack-roles.ts";
import type { Role } from "../principals.ts";
import { currentProduct, inProductWords } from "../product.ts";
import { agreementDeskFind, agreementDeskStart } from "./agreement-desk.ts";
import { doorLog, visitCheckIn, visitList } from "./door.ts";
import { recordCreate, recordUpdate } from "./record.ts";

const screenOut = z.object({
  pack: z.string(),
  key: z.string(),
  label: z.string(),
  /**
   * The place the screen is suggested for (ADR 1000) and its position among what else suggests
   * it. Null: the screen is in no menu, reached from a record or a link.
   */
  place: z.object({ key: z.string(), order: z.number().int() }).nullable(),
  /**
   * The place as a heading and the position in it. Kept for clients compiled before ADR 1000,
   * when a screen named a section of its own; read `place`.
   */
  nav: z.object({ group: z.string(), order: z.number().int() }).nullable(),
  /**
   * The screen is suggested as a part of Today's page (ADR 1410): above the day's numbers
   * (`lead`) or after what waits for the person, and its position among the packs' parts there.
   * Null: it is no part of Today unless the product's menu puts it there (`places.mine` says
   * which parts Today has for this person).
   */
  onToday: z.object({ lead: z.boolean(), order: z.number().int() }).nullable(),
  /** The pack's own settings page, shown in Settings in place of its list of settings (ADR 2132). */
  onSettings: z.boolean(),
  /** The screen's page in the admin: `/s/<pack>/<key>`. */
  route: z.string(),
  /**
   * A record screen: the object whose record page shows it, the prop it is given, and whether it
   * is in a tab or in the page's header beside the record's name (ADR 1880).
   */
  record: z
    .object({
      object: z.string(),
      as: z.string(),
      at: z.enum(["tab", "header"]),
      /** Fields the screen shows itself: the page's Details leaves them out (ADR 2132). */
      covers: z.array(z.string()),
    })
    .nullable(),
  /** The objects it edits (its `writes`): a record page of one links to it (U14). */
  writes: z.array(z.string()),
  /**
   * The packs named in the screen's `usesIfInstalled` that are installed here, so whose hooks it
   * is given (ADR 1385). Absent for a screen that names none.
   */
  with: z.array(z.string()).optional(),
  /**
   * The object whose records this screen is the page of (ADR 1260): a link to one of them opens
   * the screen on it (`<route>?record=<id>`). Null for a screen that is no record's page.
   */
  page: z.object({ object: z.string() }).nullable(),
});
export type MyScreen = z.infer<typeof screenOut>;

/** The route of a screen in the admin. */
export const screenRoute = (pack: string, key: string) => `/s/${pack}/${key}`;

/**
 * The screens the admin's build holds: each repository pack's gate fingerprint
 * (`screenGateFingerprint`), set once by the host that serves the admin. Unset, no screen is
 * listed (fail closed): a host without the admin's build has no screens to show.
 */
let built: ReadonlyMap<string, string> | null = null;
export function setBuiltScreens(fingerprints: Readonly<Record<string, string>> | null): void {
  built = fingerprints ? new Map(Object.entries(fingerprints)) : null;
}

/**
 * Core's own staff screens, declared the way a pack declares its screens (stage 47's shape: a
 * label, where it sits, and the operations whose callers may open it), and listed by the same
 * rule: a person who could call every operation in `opens`. The admin's build holds their
 * components itself (`pack: "core"`). Stage 44 step 6 (ADR 0649): Sign at the desk, so a coach
 * granted agreements:desk (a fixed-role account, ADR 0600 amended) finds it in their small shell.
 */
export const CORE_SCREENS: Readonly<
  Record<
    string,
    {
      label: string;
      place: { key: string; order: number };
      opens: readonly string[];
      /** Only on a host people come to: something books or holds a person (`hasDoor`). */
      needs?: "door";
    }
  >
> = Object.freeze({
  desk: {
    label: "Sign at the desk",
    // Signing is about a person: the neutral place people are found in (ADR 1000).
    place: { key: "people", order: 80 },
    opens: ["agreement.desk.start", "agreement.desk.find"],
  },
  // Who came, and checking someone in with nothing booked (stage 169, ADR 2290).
  door: {
    label: "Who's in now",
    place: { key: "people", order: 85 },
    opens: ["visit.checkIn", "visit.list", "door.log"],
    needs: "door",
  },
});

/** A screen's place as `screens.mine` gives it: the suggestion, and the older `nav` from it. */
function placed(
  place: { key: string; order?: number } | undefined,
): Pick<MyScreen, "place" | "nav"> {
  if (!place) return { place: null, nav: null };
  const order = place.order ?? 100;
  return { place: { key: place.key, order }, nav: { group: placeLabel(place.key), order } };
}

/** An object by which people come to the business: one that books a person, or lets one in. */
export const hasDoor = (object: { personRules?: unknown; allowance?: unknown }): boolean =>
  Boolean(object.personRules || object.allowance);

/** Core's screens are under this name, which no extension may take as its id (reserved). */
export const CORE_SCREEN_PACK = "core";

/** Packs whose installed manifest could not be read, said once each per isolate. */
const unreadable = new Set<string>();

export const screensMine = defineOperation({
  name: "screens.mine",
  description:
    "The staff screens of the installed packs the signed-in person may open in the admin: each " +
    "one's pack, key, label, the place it is suggested for, whether it is suggested as a part " +
    "of Today's page, its route, the object whose " +
    "record page shows it as a tab, and the object whose records it is the page of. A screen is " +
    "listed only when the person could call every tool that gates it. With them, the product's " +
    "own words for what packs name neutrally (`words`, by `<pack>.<key>`), which a pack's screen " +
    "is given. Empty for anyone but a person. Read-only.",
  input: z.object({}),
  output: z.object({
    screens: z.array(screenOut),
    words: z.record(z.string(), z.string()).default({}),
  }),
  permission: "records:read",
  risk: "read",
  // For the admin only: an MCP client is a non-human caller, which gets no screens anyway.
  mcp: { expose: false },
  async handler(_input, ctx) {
    // Screens are for people (ADR 0660): an assistant, MCP client, automation or extension code
    // has the tools themselves, and no screen.
    if (ctx.actor !== "human" || ctx.principal.kind !== "staff" || !built) {
      return { screens: [], words: {} };
    }
    const [rights, rows] = await Promise.all([
      loadStaffRights(ctx.db, ctx.user.id),
      ctx.db
        .selectFrom("core_extensions")
        .select(["id", "manifest"])
        .where("status", "=", "active")
        .where("source", "=", "shipped")
        .orderBy("id")
        .execute(),
    ]);
    // The product's words (ADR 0980 decision 5): code, no statement.
    return { screens: myScreens(ctx.user, rights, rows), words: { ...currentProduct()?.words } };
  },
});

/**
 * The screens a person with these rights may open, of core and of the shipped packs whose rows
 * are given (active, shipped): `screens.mine`'s answer, and `places.mine`'s screens.
 */
export function myScreens(
  user: { id: string; role: Role },
  rights: StaffRights,
  rows: readonly { id: string; manifest: string }[],
): MyScreen[] {
  if (!built) return [];
  // A screen that reads other packs (`uses`, ADR 1385) is listed only where each is installed.
  const installed = new Set(rows.map((row) => row.id));
  const screens: MyScreen[] = [];
  const door = rows.some((row) => {
    try {
      return Object.values((jsonColumn(row.manifest) as ExtensionManifest).objects ?? {}).some(
        hasDoor,
      );
    } catch {
      return false; // Said once below.
    }
  });
  for (const [key, screen] of Object.entries(CORE_SCREENS)) {
    if (screen.needs === "door" && !door) continue;
    const ops = screen.opens.map((name) => coreOperationNamed(name));
    if (!ops.every((op) => op && personMayCall(op, user, rights))) continue;
    screens.push({
      pack: CORE_SCREEN_PACK,
      key,
      label: screen.label,
      ...placed(screen.place),
      onToday: null,
      onSettings: false,
      route: screenRoute(CORE_SCREEN_PACK, key),
      record: null,
      writes: [],
      page: null,
    });
  }
  for (const row of rows) {
    const fingerprint = built.get(row.id);
    if (!fingerprint) continue;
    const theirs: MyScreen[] = [];
    try {
      const stored = jsonColumn(row.manifest) as ExtensionManifest;
      // Another manifest under this pack's id contributes nothing. The fingerprint is of what is
      // stored; what is read out after is in the product's words (ADR 1400).
      if (screenGateFingerprint(stored) !== fingerprint) continue;
      const manifest = inProductWords(stored);
      for (const [key, screen] of Object.entries(manifest.screens ?? {})) {
        if (!mayOpenScreen(manifest, screen, user, rights)) continue;
        if (!(screen.uses ?? []).every((pack) => installed.has(pack))) continue;
        theirs.push({
          pack: row.id,
          key,
          label: screen.label,
          ...placed(screen.place),
          onToday: screen.onToday
            ? { lead: screen.onToday.lead === true, order: screen.onToday.order ?? 100 }
            : null,
          onSettings: screen.onSettings === true,
          route: screenRoute(row.id, key),
          record: screen.record
            ? {
                object: screen.record.object,
                as: screen.record.as,
                at: screen.record.at ?? "tab",
                covers: [...(screen.record.covers ?? [])],
              }
            : null,
          writes: [...(screen.writes ?? [])],
          ...(screen.usesIfInstalled
            ? { with: screen.usesIfInstalled.filter((pack) => installed.has(pack)) }
            : {}),
          page: screen.page ? { object: screen.page.object } : null,
        });
      }
    } catch {
      // One unreadable row never takes the others' screens away: it lists nothing.
      if (!unreadable.has(row.id)) {
        unreadable.add(row.id);
        console.warn(`screens.mine: the installed manifest of ${row.id} could not be read`);
      }
      continue;
    }
    screens.push(...theirs);
  }
  return screens;
}

// Whether a person could call an operation: the pipeline's own checks, kept with the rights
// (pack-roles.ts) so the Trash's rule (ADR 0863) asks the same question.
export { personMayCall };

/**
 * Whether the caller passes the screen's gate: every tool in `opens` (an unknown one opens
 * nothing) and a write of every object in `writes` (a change or an add). A gate naming nothing opens nothing. Today's
 * items open a pack's screen only for a person who passes it (ADR 0874).
 */
export function mayOpenScreen(
  manifest: ExtensionManifest,
  screen: ScreenManifest,
  user: { id: string; role: Role },
  rights: StaffRights,
): boolean {
  const opens = screen.opens ?? [];
  const writes = screen.writes ?? [];
  if (!opens.length && !writes.length) return false;
  const tools = opens.every((name) => {
    const tool = Object.hasOwn(manifest.tools ?? {}, name) ? manifest.tools[name] : undefined;
    if (!tool) return false;
    // A tool's input never decides whether it may be called: only the record reads look at theirs.
    return personMayCall(toolOperation(manifest, name, tool, "shipped"), user, rights);
  });
  // A write of an object: changing its records, or adding one (a role that only adds to the
  // exercise bank, ADR 1001); the screen offers what the host's `access.mine` says it may do.
  return (
    tools &&
    writes.every(
      (object) =>
        personMayCall(recordUpdate, user, rights, { object }) ||
        personMayCall(recordCreate, user, rights, { object, values: {} }),
    )
  );
}

/** The core operation `name`, for core screens' gates (read late: the registry imports this). */
function coreOperationNamed(name: string): AnyOperation | undefined {
  return coreScreenGates.get(name);
}
const coreScreenGates = new Map<string, AnyOperation>(
  [agreementDeskStart, agreementDeskFind, visitCheckIn, visitList, doorLog].map((op) => [
    op.name,
    op as AnyOperation,
  ]),
);

export const screenOperations = [screensMine] as const;
