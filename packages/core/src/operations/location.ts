// Locations (stage 64, ADR 0910): the places the business works from, inside the one
// organisation. Every host has one from migration 1390, the main location, whose zone is the
// organisation's (Settings → General changes both, settings.update).
//
//   location.list     staff                 every location, the main one first
//   location.get      staff                 one location
//   location.create   settings:manage       a new location, set up from another when asked; an AI's
//                                           asks, a person applies
//   location.plans    settings:manage       the plans and passes a new location is answered for
//   location.shown    staff, customers, the public: the locations to choose between
//   location.page     staff, customers, the public: a location's own page (ADR 2286)
//   location.update   settings:manage       its name, address, zone, price; an AI's asks
//   location.close    settings:manage       a person only; never the last open one
//   location.reopen   settings:manage       a person only
//   location.relocate settings:manage       a room with everything using it; an AI's asks
//
// The public reads a location through public.list and public.get (ADR 0916): what the object
// declares, only while it is shown to the public and open. Nothing deletes a location: it is
// closed. What a closed location refuses (a new class, a duty shift) is the located declaration's,
// stage 64 step 2.

import { flag, jsonColumn } from "@composable-os/db";
import { CompiledQuery, type RawBuilder, type SqlBool, sql } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import {
  LOCATION_HAS,
  LOCATION_HAS_WORDS,
  LOCATION_STATES,
  locationObject,
  MAIN_LOCATION_FALLBACK,
  MAIN_LOCATION_ID,
} from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { homeOf } from "../locations/home.ts";
import { usersOf } from "../locations/index.ts";
import { assertAnswered, queueAnswers, queueCopy, worksQuestions } from "../locations/opening.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { isTimezone, loadGeneralSettings } from "../settings.ts";
import { smallPicture } from "../small-picture.ts";
import { type Reader, visibleSource, visibleTable } from "../visibility/index.ts";

/** At most this many locations on one host: the list is one page, never a cursor. */
export const LOCATION_MAX = 100;

const locationId = z.string().min(1).max(64).describe("A location's id (loc_…)");

const name = z.string().trim().min(1).max(120).describe("The location's name, e.g. City studio");
const shortName = z
  .string()
  .trim()
  .min(1)
  .max(16)
  .describe('A short name for a badge, at most 16 characters, e.g. "City"');
const address = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .describe("The location's address, one line per line of the address");
const timezone = z
  .string()
  .max(64)
  .refine(isTimezone, "Unknown IANA timezone")
  .describe("The IANA time zone the location works in, e.g. Europe/London");
const dropInPrice = z
  .number()
  .int()
  .min(0)
  .max(100_000_000)
  .describe(
    "A drop-in's price at this location, in minor units of the deployment's currency (cents). " +
      "Read by a product's own app; what a visit costs at a location is set with location.values.set",
  );
const phone = z.string().trim().min(3).max(40).describe("Its phone number, as people read it");
const mapUrl = z
  .url({ protocol: /^https$/ })
  .max(2000)
  .describe("A link that opens it on a map (https)");
const photo = smallPicture.describe("A small photo of it as a data: URL");
const gettingThere = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .describe("Parking and how to get there, as customers read it");
const has = z
  .array(z.enum(LOCATION_HAS))
  .max(LOCATION_HAS.length)
  .describe("What it has, shown on its page");
const notes = z.string().trim().max(5000).describe("Notes for staff; never shown to the public");

export const locationOut = z.object({
  id: z.string(),
  name: z.string(),
  shortName: z.string().nullable(),
  address: z.string().nullable(),
  timezone: z.string(),
  public: z.boolean().describe("Shown on the website and in the app while open"),
  dropInPrice: z.number().int().nullable(),
  state: z.enum(LOCATION_STATES),
  notes: z.string().nullable(),
  phone: z.string().nullable(),
  mapUrl: z.string().nullable(),
  gettingThere: z.string().nullable(),
  has: z.array(z.enum(LOCATION_HAS)),
  hasPhoto: z.boolean().describe("Whether it has a photo (location.page gives it)"),
  main: z
    .boolean()
    .describe("The main location: the first, whose zone is the organisation's (pay and the books)"),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Location = z.infer<typeof locationOut>;

interface LocationRow {
  id: string;
  name: string;
  short_name: string | null;
  address: string | null;
  timezone: string;
  public: number;
  drop_in_price: number | null;
  state: "open" | "closed";
  notes: string | null;
  phone: string | null;
  map_url: string | null;
  photo: string | null;
  getting_there: string | null;
  has: unknown;
  main: number;
  created_at: string;
  updated_at: string;
}

const out = (row: LocationRow): Location => ({
  id: row.id,
  name: row.name,
  shortName: row.short_name,
  address: row.address,
  timezone: row.timezone,
  public: flag(row.public),
  dropInPrice: row.drop_in_price === null ? null : Number(row.drop_in_price),
  state: row.state,
  notes: row.notes,
  phone: row.phone,
  mapUrl: row.map_url,
  gettingThere: row.getting_there,
  has: LOCATION_HAS.filter((h) => (jsonColumn(row.has) as string[] | null)?.includes(h)),
  hasPhoto: Boolean(row.photo),
  main: flag(row.main),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** What the audit diff of a location holds: its fields, by their API names. */
const audited = (l: Location) => ({
  name: l.name,
  shortName: l.shortName,
  address: l.address,
  timezone: l.timezone,
  public: l.public,
  dropInPrice: l.dropInPrice,
  state: l.state,
  notes: l.notes,
  phone: l.phone,
  mapUrl: l.mapUrl,
  gettingThere: l.gettingThere,
  has: l.has,
  hasPhoto: l.hasPhoto,
});

/** Every location through the seam, the main one first, then by name. */
export async function listLocations(ctx: Reader): Promise<Location[]> {
  const rows = (await ctx.db
    .selectFrom(visibleSource(ctx, locationObject))
    .selectAll()
    .orderBy(sql`main`, "desc")
    .orderBy(sql`lower(name)`)
    .orderBy("name")
    .limit(LOCATION_MAX)
    .execute()) as unknown as LocationRow[];
  return rows.map(out);
}

/** Whether the caller may know of a location: any, for staff; one shown to the public, otherwise. */
export async function locationSeen(ctx: Reader, id: string): Promise<boolean> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, locationObject))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  return row !== undefined;
}

async function findLocation(ctx: Reader, id: string): Promise<Location | null> {
  const row = (await ctx.db
    .selectFrom(visibleSource(ctx, locationObject))
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst()) as LocationRow | undefined;
  return row ? out(row) : null;
}

async function requireLocation(ctx: Reader, id: string): Promise<Location> {
  const location = await findLocation(ctx, id);
  if (!location) throw new NotFoundError("location", id);
  return location;
}

const nameTaken = (taken: string) =>
  new ConflictError(`There is already a location called ${taken}.`, { rule: "location_name" });

/** Another location already has this name, whatever the case (the index refuses it too). */
async function assertNameFree(ctx: Reader, wanted: string, except?: string): Promise<void> {
  const same = await ctx.db
    .selectFrom(visibleSource(ctx, locationObject))
    .select(["id", "name"])
    .where(sql<boolean>`lower(name) = lower(${wanted})`)
    .execute();
  const other = same.find((row) => row.id !== except);
  if (other) throw nameTaken(String(other.name));
}

export const locationList = defineOperation({
  name: "location.list",
  description:
    "Every place the business works from (a studio, a branch), the main location first: each " +
    "one's name, short name, address, time zone, whether the public is shown it, its drop-in " +
    "price, and whether it is open or closed. Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(locationOut) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return { items: await listLocations(ctx) };
  },
});

export const locationGet = defineOperation({
  name: "location.get",
  description: "One place the business works from. Read-only.",
  input: z.object({ id: locationId }),
  output: locationOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return requireLocation(ctx, input.id);
  },
});

export const locationCreate = defineOperation({
  name: "location.create",
  description:
    "Add a place the business works from (a second studio, a branch), open from now. Its time " +
    "zone defaults to the organisation's. Its name is unique among locations. `copyFrom` sets it up " +
    "like another one: its rooms, its week, and whatever is different there; never people, " +
    "bookings or payments. Every plan and pass that works at every location or at chosen ones " +
    "(location.plans) needs an answer in `plans`: whether it works here too, for the people who " +
    "have it as well. Refused with rule location_plans and what is missing. A request from an " +
    "AI always waits for a person to apply it. Returns the location and what was copied.",
  input: z.object({
    name,
    shortName: shortName.optional(),
    address: address.optional(),
    timezone: timezone.optional(),
    public: z.boolean().default(true).describe("Show it on the website and in the app"),
    dropInPrice: dropInPrice.optional(),
    notes: notes.optional(),
    phone: phone.optional(),
    mapUrl: mapUrl.optional(),
    photo: photo.optional(),
    gettingThere: gettingThere.optional(),
    has: has.optional(),
    copyFrom: locationId.optional().describe("Set it up like this location"),
    plans: z
      .array(
        z.object({
          object: z.string().min(1).max(81),
          id: z.string().min(1).max(64),
          works: z.boolean().describe("Whether it works at the new location"),
        }),
      )
      .max(500)
      .default([])
      .describe("The answers for the plans and passes of location.plans"),
  }),
  output: locationOut.extend({
    copied: z.array(z.object({ object: z.string(), count: z.number().int() })),
  }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // What members see and pay changes: an AI drafts, a person applies (ADR 0910).
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    await assertNameFree(ctx, input.name);
    const existing = await listLocations(ctx);
    if (existing.length >= LOCATION_MAX) {
      throw new ValidationError(`A host has at most ${LOCATION_MAX} locations.`, {
        rule: "location_max",
        max: LOCATION_MAX,
      });
    }
    const from = input.copyFrom ? await requireLocation(ctx, input.copyFrom) : null;
    const questions = await worksQuestions(ctx);
    assertAnswered(questions, input.plans);
    const zone = input.timezone ?? from?.timezone ?? (await loadGeneralSettings(ctx.db)).timezone;
    const row: LocationRow = {
      id: newId("location"),
      name: input.name,
      short_name: input.shortName ?? null,
      address: input.address ?? null,
      timezone: zone,
      public: input.public ? 1 : 0,
      drop_in_price: input.dropInPrice ?? null,
      state: "open",
      notes: input.notes || null,
      phone: input.phone ?? null,
      map_url: input.mapUrl ?? null,
      photo: input.photo ?? null,
      getting_there: input.gettingThere ?? null,
      has: input.has ?? [],
      main: 0,
      created_at: ctx.now,
      updated_at: ctx.now,
    };
    ctx.write(
      ctx.db.insertInto("core_location").values({
        ...row,
        has: JSON.stringify(row.has),
        created_by: ctx.user.id,
        updated_by: ctx.user.id,
      }),
    );
    const location = out(row);
    ctx.recordChange({
      object: "location",
      id: row.id,
      action: "create",
      after: { ...audited(location), ...(from ? { copiedFrom: from.id } : {}) },
    });
    const copied = from ? await queueCopy(ctx, from, location) : [];
    queueAnswers(
      ctx,
      location.id,
      existing.map((l) => l.id),
      questions,
      input.plans,
    );
    return { ...location, copied };
  },
});

export const locationUpdate = defineOperation({
  name: "location.update",
  description:
    "Change a location's name, short name, address, phone, map link, photo, how to get there, what " +
    "it has, time zone, whether the public is shown it, its drop-in price or its notes; null clears an optional one. The main location's zone is " +
    "the organisation's, changed in Settings → General (settings.update), not here. Records " +
    "already made keep their own zone. A request from an AI always waits for a person to apply " +
    "it. Returns the location.",
  input: z.object({
    id: locationId,
    name: name.optional(),
    shortName: shortName.nullable().optional(),
    address: address.nullable().optional(),
    timezone: timezone.optional(),
    public: z.boolean().optional().describe("Show it on the website and in the app"),
    dropInPrice: dropInPrice.nullable().optional(),
    notes: notes.nullable().optional(),
    phone: phone.nullable().optional(),
    mapUrl: mapUrl.nullable().optional(),
    photo: photo.nullable().optional(),
    gettingThere: gettingThere.nullable().optional(),
    has: has.optional(),
  }),
  output: locationOut,
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // Its name, zone, price and whether it is shown change what members see: an AI drafts.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const before = await requireLocation(ctx, input.id);
    if (input.timezone !== undefined && input.timezone !== before.timezone && before.main) {
      throw new ValidationError(
        "The main location's time zone is the organisation's: change it in Settings → General.",
        { rule: "main_location_zone" },
      );
    }
    if (input.name !== undefined && input.name.toLowerCase() !== before.name.toLowerCase()) {
      await assertNameFree(ctx, input.name, before.id);
    }
    const after: Location = {
      ...before,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.shortName !== undefined ? { shortName: input.shortName } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.public !== undefined ? { public: input.public } : {}),
      ...(input.dropInPrice !== undefined ? { dropInPrice: input.dropInPrice } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.mapUrl !== undefined ? { mapUrl: input.mapUrl } : {}),
      ...(input.photo !== undefined ? { hasPhoto: input.photo !== null } : {}),
      ...(input.gettingThere !== undefined ? { gettingThere: input.gettingThere } : {}),
      ...(input.has !== undefined
        ? { has: LOCATION_HAS.filter((h) => input.has?.includes(h)) }
        : {}),
    };
    // A photo is long: only that there is one is compared, so a new one always counts as a change.
    if (!input.photo && JSON.stringify(audited(after)) === JSON.stringify(audited(before)))
      return before;
    const changed: Location = { ...after, updatedAt: ctx.now };
    ctx.write(
      ctx.db
        .updateTable("core_location")
        .set({
          name: changed.name,
          short_name: changed.shortName,
          address: changed.address,
          timezone: changed.timezone,
          public: changed.public ? 1 : 0,
          drop_in_price: changed.dropInPrice,
          notes: changed.notes,
          phone: changed.phone,
          map_url: changed.mapUrl,
          ...(input.photo !== undefined ? { photo: input.photo } : {}),
          getting_there: changed.gettingThere,
          has: JSON.stringify(changed.has),
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        })
        .where("id", "=", before.id),
    );
    ctx.recordChange({
      object: "location",
      id: before.id,
      action: "update",
      before: audited(before),
      after: audited(changed),
    });
    return changed;
  },
});

export const locationPlans = defineOperation({
  name: "location.plans",
  description:
    "The plans and passes a new location must be answered for (location.create's `plans`): each " +
    "one on sale, or held by somebody, that works at every location or at chosen ones now, and " +
    "how many people have it. One that works at a person's home location needs no answer. " +
    "Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        object: z.string(),
        id: z.string(),
        title: z.string(),
        now: z.enum(["every", "chosen"]).describe("Where it works now"),
        holders: z.number().int().describe("How many people have it"),
      }),
    ),
  }),
  permission: "settings:manage",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return { items: await worksQuestions(ctx) };
  },
});

export const locationShown = defineOperation({
  name: "location.shown",
  description:
    "The locations to choose between: those open and shown to the " +
    "public (staff: every open one), the main one first, each with its name, address and time zone, and which is the " +
    "signed-in customer's home. With one there is nothing to choose, and nothing says so. " +
    "Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        shortName: z.string().nullable(),
        address: z.string().nullable(),
        timezone: z.string(),
      }),
    ),
    home: z.string().nullable().describe("A signed-in customer's home location; null otherwise"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const { principal } = ctx;
    // A customer is asked for as the public, so one kept off the app is in none of their choices,
    // their own home included. Staff work at it all the same.
    const staff = principal.kind === "staff";
    const viewer = staff ? principal : { kind: "public" as const };
    const rows = (await ctx.db
      .selectFrom(visibleSource({ principal: viewer }, locationObject))
      .select(["id", "name", "short_name", "address", "timezone"])
      // What the public may read is open already, and does not say so.
      .$if(staff, (q) => q.where("state", "=", "open"))
      .orderBy(sql`(id = ${MAIN_LOCATION_ID})`, "desc")
      .orderBy(sql`lower(name)`)
      .limit(LOCATION_MAX)
      .execute()) as unknown as Pick<
      LocationRow,
      "id" | "name" | "short_name" | "address" | "timezone"
    >[];
    return {
      items: rows.map((l) => ({
        id: l.id,
        name: l.name,
        shortName: l.short_name,
        address: l.address,
        timezone: l.timezone,
      })),
      home:
        principal.kind === "customer" && principal.personId
          ? await homeOf(ctx.db, principal.personId)
          : null,
    };
  },
});

export const locationPage = defineOperation({
  name: "location.page",
  description:
    "What a location's own page says: its name, address, phone, map link, photo, how to get " +
    "there and what it has (step-free, showers, lockers…). Whether it is open is " +
    "openingHours.now. Customers and the public read one that is open and shown to the public. " +
    "Read-only.",
  input: z.object({ id: locationId }),
  output: z.object({
    id: z.string(),
    name: z.string(),
    shortName: z.string().nullable(),
    address: z.string().nullable(),
    timezone: z.string(),
    phone: z.string().nullable(),
    mapUrl: z.string().nullable(),
    photo: z.string().nullable(),
    gettingThere: z.string().nullable(),
    has: z.array(z.object({ id: z.enum(LOCATION_HAS), label: z.string() })),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  // The photo is not a field of the list, which every page reads: it is given here only.
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const l = await requireLocation(ctx, input.id);
    const held = await ctx.db
      .selectFrom("core_location")
      .select("photo")
      .where("id", "=", l.id)
      .executeTakeFirst();
    return {
      id: l.id,
      name: l.name,
      shortName: l.shortName,
      address: l.address,
      timezone: l.timezone,
      phone: l.phone,
      mapUrl: l.mapUrl,
      photo: held?.photo ?? null,
      gettingThere: l.gettingThere,
      has: l.has.map((id) => ({ id, label: LOCATION_HAS_WORDS[id] })),
    };
  },
});

/** Opens or closes a location; the database refuses closing the last open one. */
async function moveLocation(
  ctx: HandlerContext,
  id: string,
  to: "open" | "closed",
): Promise<Location> {
  const before = await requireLocation(ctx, id);
  if (before.state === to) return before;
  if (to === "closed") {
    const open = (await listLocations(ctx)).filter((l) => l.state === "open");
    if (open.length <= 1) throw lastOpenLocation();
  }
  ctx.write(
    ctx.db
      .updateTable("core_location")
      .set({ state: to, updated_at: ctx.now, updated_by: ctx.user.id })
      .where("id", "=", id),
  );
  ctx.recordChange({
    object: "location",
    id,
    action: "update",
    before: { state: before.state },
    after: { state: to },
  });
  return { ...before, state: to, updatedAt: ctx.now };
}

export const lastOpenLocation = () =>
  new ConflictError("This is the only open location, so it cannot be closed.", {
    rule: "last_open_location",
  });

export const locationClose = defineOperation({
  name: "location.close",
  description:
    "Close a location: it takes no new classes, appointments or shifts. Classes already made " +
    "there are not cancelled (cancel them with the closure or cancel tools, which tell customers). " +
    "The last open location cannot be closed. A person only, never an AI. Returns the location.",
  input: z.object({ id: locationId }),
  output: locationOut,
  permission: "settings:manage",
  risk: "destructive",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return moveLocation(ctx, input.id, "closed");
  },
});

export const locationReopen = defineOperation({
  name: "location.reopen",
  description:
    "Open a closed location again: it takes new classes, appointments and shifts. A person only, " +
    "never an AI. Returns the location.",
  input: z.object({ id: locationId }),
  output: locationOut,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return moveLocation(ctx, input.id, "open");
  },
});

/**
 * The main location follows the organisation (settings.update, ADR 0910): its zone always, and
 * its name while it still has the one it was given (the organisation's earlier name, or the
 * fallback of a host that had none) and no other location has the new one.
 */
export async function followOrganisation(
  ctx: HandlerContext,
  before: { orgName: string | null; timezone: string },
  after: { orgName: string | null; timezone: string },
): Promise<void> {
  const zoneChanged = after.timezone !== before.timezone;
  const nameChanged = after.orgName !== null && after.orgName !== before.orgName;
  if (!zoneChanged && !nameChanged) return;
  const locations = await listLocations(ctx);
  const main = locations.find((l) => l.main);
  if (!main) return;
  const given = [before.orgName ?? MAIN_LOCATION_FALLBACK, MAIN_LOCATION_FALLBACK];
  let rename: string | null = null;
  if (nameChanged && after.orgName && given.includes(main.name)) {
    const wanted = after.orgName.trim().slice(0, 120);
    const taken = locations.some((l) => !l.main && l.name.toLowerCase() === wanted.toLowerCase());
    if (!taken && wanted !== main.name) rename = wanted;
  }
  const set = {
    ...(zoneChanged ? { timezone: after.timezone } : {}),
    ...(rename ? { name: rename } : {}),
  };
  if (!Object.keys(set).length) return;
  ctx.write(
    ctx.db
      .updateTable("core_location")
      .set({ ...set, updated_at: ctx.now, updated_by: ctx.user.id })
      .where(sql<SqlBool>`main`),
  );
  ctx.recordChange({
    object: "location",
    id: main.id,
    action: "update",
    before: {
      ...(zoneChanged ? { timezone: main.timezone } : {}),
      ...(rename ? { name: main.name } : {}),
    },
    after: set,
  });
}

/**
 * A record filed at the wrong location, moved with everything that names it (ADR 0911): a room the
 * reconciler filed under the main location when its classes were held elsewhere. A room's
 * location never changes on its own while a live record that agrees with it names it; this moves
 * the record and every record of every object whose `agree` passes through it (in the Trash too,
 * past and future alike) in one batch. Each moved record names its relation to it again with the
 * new location in a second statement, so every agree trigger reads the end state: the room at the
 * new location, each class there with it. Zones and times are kept: it says where records are
 * filed, not when anything happens.
 */
export const locationRelocate = defineOperation({
  name: "location.relocate",
  description:
    "Move a located record (a room) to another location together with every record that uses " +
    "it (its classes and series, past and future, in the Trash too, and what uses those in turn, " +
    "such as bookings with a location of their own, up to three levels), in one change: the way to " +
    "correct a record filed at the wrong location, since a used room's location never changes " +
    "on its own. Times and zones are kept. A request from an AI always waits for a person to " +
    "apply it. Returns how many records of each object moved.",
  input: z.object({
    object: z.string().min(1).max(81).describe("The record's object, e.g. bookings.room"),
    id: z.string().min(1).max(64).describe("The record's id"),
    location: locationId.describe("The location to move it to"),
  }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    location: z.string(),
    moved: z.array(z.object({ object: z.string(), count: z.number().int() })),
  }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // Past records' location changes what every report by location says: an AI drafts.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const object = getObject(input.object);
    const located = object?.located;
    const table = object ? objectTableOf(object.name) : undefined;
    const column = object && located ? columnOfField(object, located.field) : undefined;
    if (!object || !located || located.via || !table || !column) {
      throw new ValidationError(`${input.object} is not located by a field of its own`, {
        field: "object",
      });
    }
    const row = (await ctx.db
      .selectFrom(visibleSource(ctx, object))
      .select(sql<string | null>`${sql.ref(column)}`.as("location"))
      .where("id", "=", input.id)
      .executeTakeFirst()) as { location: string | null } | undefined;
    if (!row) throw new NotFoundError(object.name, input.id);
    const to = await requireLocation(ctx, input.location);
    const result = { object: object.name, id: input.id, location: to.id };
    if (row.location === to.id) return { ...result, moved: [] };
    if (to.state === "closed") {
      throw new ValidationError(`${to.name} is closed: nothing new is filed there`, {
        field: "location",
        rule: "location_closed",
        location: to.id,
      });
    }
    // Everything that moves with it, level by level (a room's classes, their bookings), so no
    // `agree` trigger anywhere down the chain sees two locations (the review of PR #502).
    const users = relocationChain(object).map((u) => ({
      ...u,
      table: objectTableOf(u.user.name) as string,
      linkColumn: columnOfField(u.user, u.link) as string,
      locationColumn: columnOfField(u.user, u.location) as string,
    }));
    /** The ids of the records level `i` points at: the record itself, or the level above's. */
    const parentIds = (i: number): RawBuilder<unknown> => {
      const u = users[i] as (typeof users)[number];
      if (u.parent < 0) return sql`(SELECT ${input.id})`;
      const p = users[u.parent] as (typeof users)[number];
      // Through the seam's table, as the counts read it: every record, in the Trash too.
      const above = ctx.db
        .selectFrom(visibleTable(ctx, p.user, `l${u.parent}`))
        .select(sql.ref(`l${u.parent}.id`).as("id"))
        .where(sql<SqlBool>`${sql.ref(`l${u.parent}.${p.linkColumn}`)} IN ${parentIds(u.parent)}`);
      return sql`(${above})`;
    };
    const moved = await Promise.all(
      users.map(async (u, i) => {
        // Through the seam's table: every record naming it, in the Trash too.
        const counted = await ctx.db
          .selectFrom(visibleTable(ctx, u.user, "r"))
          .select(sql<number>`count(*)`.as("n"))
          .where(sql<SqlBool>`${sql.ref(`r.${u.linkColumn}`)} IN ${parentIds(i)}`)
          .executeTakeFirst();
        const named = await ctx.db
          .selectFrom(visibleTable(ctx, u.user, "r"))
          .select(sql<string>`r.id`.as("id"))
          .where(sql<SqlBool>`${sql.ref(`r.${u.linkColumn}`)} IN ${parentIds(i)}`)
          .orderBy("id")
          .limit(RELOCATE_HISTORY_IDS)
          .execute();
        return {
          object: u.user.name,
          count: Number(counted?.n ?? 0),
          ids: named.map((r) => String(r.id)),
        };
      }),
    );
    // The location still open when the batch commits: a close landing meanwhile fails it.
    ctx.write(locationOpenGuard(to.id));
    // A mark no record's id can be: while it stands in the relation, the record names nothing.
    // Marked from the deepest level up, so each level's records are found by the level above's
    // relation before that one is marked; named again from the top down, each with the new
    // location, so every agree trigger reads the end state.
    for (let i = users.length - 1; i >= 0; i -= 1) {
      const u = users[i] as (typeof users)[number];
      ctx.write(
        sql`UPDATE ${sql.table(u.table)} SET ${sql.ref(u.linkColumn)} = ${RELOCATING} || ${sql.ref(u.linkColumn)} WHERE ${sql.ref(u.linkColumn)} IN ${parentIds(i)}`.compile(
          ctx.db,
        ),
      );
    }
    ctx.write(
      sql`UPDATE ${sql.table(table)} SET ${sql.ref(column)} = ${to.id}, updated_at = ${ctx.now}, updated_by = ${ctx.user.id} WHERE id = ${input.id}`.compile(
        ctx.db,
      ),
    );
    for (const u of users) {
      ctx.write(
        sql`UPDATE ${sql.table(u.table)} SET ${sql.ref(u.linkColumn)} = substr(${sql.ref(u.linkColumn)}, ${RELOCATING.length + 1}), ${sql.ref(u.locationColumn)} = ${to.id}, updated_at = ${ctx.now}, updated_by = ${ctx.user.id} WHERE substr(${sql.ref(u.linkColumn)}, 1, ${RELOCATING.length}) = ${RELOCATING}`.compile(
          ctx.db,
        ),
      );
    }
    // One history entry, on the record, naming what moved with it (at most
    // RELOCATE_HISTORY_IDS ids of each object, and how many): within the limits whatever the
    // count, where an entry per moved record would not be.
    ctx.recordChange({
      object: object.name,
      id: input.id,
      action: "update",
      before: { [located.field]: row.location },
      after: {
        [located.field]: to.id,
        relocatedWith: moved.map((m) => ({
          object: m.object,
          count: m.count,
          ids: m.ids,
          ...(m.count > m.ids.length ? { more: m.count - m.ids.length } : {}),
        })),
      },
    });
    return { ...result, moved: moved.map(({ object: o, count }) => ({ object: o, count })) };
  },
});

/** A field's column, from the registry. */
const columnOfField = (object: ObjectDefinition, field: string) =>
  object.fields.find((f) => f.name === field)?.column;

/** The mark a moving record's relation holds in the batch: no record's id starts so. */
const RELOCATING = "relocating:";
/** The most ids of each moved object the relocate's history entry names. */
export const RELOCATE_HISTORY_IDS = 200;
/** How many levels below the record a relocate follows, and how many objects in all. */
export const RELOCATE_MAX_DEPTH = 3;
export const RELOCATE_MAX_OBJECTS = 10;

/**
 * What moves with a relocated record (ADR 0911, the review of PR #502): every object whose
 * `agree` passes through it, then every object whose `agree` passes through one of those, down to
 * RELOCATE_MAX_DEPTH levels and RELOCATE_MAX_OBJECTS objects. Beyond that, or when an object is
 * reached twice, it is refused before anything is written, saying which and what to do.
 */
export function relocationChain(object: ObjectDefinition): {
  user: ObjectDefinition;
  link: string;
  location: string;
  parent: number;
  depth: number;
}[] {
  const out: {
    user: ObjectDefinition;
    link: string;
    location: string;
    parent: number;
    depth: number;
  }[] = [];
  const seen = new Set([object.name]);
  const visit = (name: string, parent: number, depth: number) => {
    for (const u of usersOf(name)) {
      if (depth > RELOCATE_MAX_DEPTH || out.length >= RELOCATE_MAX_OBJECTS) {
        throw new ValidationError(
          `Too much moves with this ${object.label.toLowerCase()}: ${(u.user.plural ?? u.user.label).toLowerCase()} are more than ${RELOCATE_MAX_DEPTH} levels below it, or more than ${RELOCATE_MAX_OBJECTS} kinds of record move with it. Move the furthest records to the new location first, then this one.`,
          { rule: "relocate_too_deep", object: u.user.name },
        );
      }
      if (seen.has(u.user.name)) {
        throw new ValidationError(
          `${u.user.plural ?? u.user.label} agree with this ${object.label.toLowerCase()} by two paths: move them on their own first`,
          { rule: "relocate_twice", object: u.user.name },
        );
      }
      seen.add(u.user.name);
      out.push({ ...u, parent, depth });
      visit(u.user.name, out.length - 1, depth + 1);
    }
  };
  visit(object.name, -1, 1);
  return out;
}

/**
 * A statement that fails the batch when the location is not open at commit (the review of PR
 * #502): it sets a state the location's CHECK refuses, only where the state is not 'open'; an
 * open location matches no row. errors.ts answers it as a conflict.
 */
export function locationOpenGuard(location: string) {
  return CompiledQuery.raw(
    "UPDATE core_location SET state = 'closed_meanwhile' WHERE id = ? AND state <> 'open'",
    [location],
  );
}

export const locationOperations = [
  locationList,
  locationGet,
  locationCreate,
  locationUpdate,
  locationPlans,
  locationShown,
  locationPage,
  locationClose,
  locationReopen,
  locationRelocate,
] as const;
