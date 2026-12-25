// When someone may take a place, and which limits they would pass (stage 153, ADRs 2130 and 2131):
// "Booking opens Thu 8:00 am" on a class before anyone presses it, and the line staff read before
// they book somebody past a limit. The same code judges the write, so a screen never says another
// time than the refusal does.
//
// A customer or the public may ask about records they may read, and about nobody but themselves
// or a child they act for. Staff may ask about anyone.
import type { Kysely } from "kysely";
import { rowValues, type Values } from "../allowance/records.ts";
import { ForbiddenError, NotFoundError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import {
  clashesOn,
  type LimitPassed,
  limitsReader,
  limitTarget,
  type TimeClash,
} from "../records/limits.ts";
import {
  boundMoment,
  type OpensDays,
  opensDays,
  pathReader,
  readCache,
} from "../records/windows.ts";
import { loadGeneralSettings } from "../settings.ts";
import { instantSeconds } from "../time/local.ts";
import { unknownObject } from "./customer.ts";
import { isLiveDependant } from "./guardians.ts";
import { type AnyRow, orgReader, type Reader, type VisibleSource, visibleSource } from "./index.ts";

export interface EntryView {
  id: string;
  /** When a customer may first take a place; null when nothing says, or it cannot be worked out. */
  opensAt: string | null;
  /** When they no longer may. */
  closesAt: string | null;
  /** The days ahead it opens for them, and for someone holding a plan (ADR 2130). */
  opens: OpensDays;
  limits: LimitPassed[];
}

/** The object whose records take places on `object` (a booking, on a class). */
function claimantOf(object: string): ObjectDefinition {
  const found = listObjects().find((o) => o.claims?.object === object);
  if (!found) throw unknownObject(object);
  return found;
}

async function mayAsk(ctx: Reader, claimant: ObjectDefinition, person?: string) {
  const who = ctx.principal;
  if (who.kind === "staff") return person ?? null;
  if (who.kind === "public") {
    if (person) throw new ForbiddenError("Sign in to ask about a person");
    return null;
  }
  if (who.kind !== "customer") throw new ForbiddenError("Only the person, or staff, may ask");
  if (person === undefined || person === who.personId) return who.personId;
  if (!claimant.customer?.guardians || !(await isLiveDependant(ctx.db, who.personId, person))) {
    throw new NotFoundError("person", person);
  }
  return person;
}

const iso = (ms: number | null | undefined) =>
  ms === null || ms === undefined ? null : new Date(ms).toISOString();

export interface EntryOptions {
  /** The clock it is judged by (ISO 8601). */
  now: string;
  /** Whose entry; left out, the caller's own. */
  person?: string | undefined;
  /** A record of theirs given up for the new one: not counted. */
  leaving?: string | undefined;
}

/** The entry of each of `ids` the caller may read, for `person` (left out: the caller). */
export async function readEntries(
  ctx: Reader,
  object: string,
  ids: readonly string[],
  options: EntryOptions,
): Promise<EntryView[]> {
  const claimant = claimantOf(object);
  const target = getObject(object);
  if (!target) throw unknownObject(object);
  const claims = claimant.claims as NonNullable<ObjectDefinition["claims"]>;
  const asked = await mayAsk(ctx, claimant, options.person);
  let source: VisibleSource<AnyRow, string>;
  try {
    source = visibleSource(ctx, target);
  } catch {
    return [];
  }
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const db = ctx.db as Kysely<any>;
  const readable = (await db
    .selectFrom(source)
    .select("id")
    .where("id", "in", [...ids])
    .execute()) as { id: string }[];
  if (!readable.length) return [];
  // What the rules read is the host's to read: a class type's days are not on a member's screen.
  const org = { ...orgReader(ctx.db), now: options.now };
  const rows = (await db
    .selectFrom(visibleSource(org, target))
    .selectAll()
    .where(
      "id",
      "in",
      readable.map((r) => r.id),
    )
    .execute()) as (Values & { id: string })[];
  const cache = readCache();
  for (const row of rows) {
    const raw: Values = {};
    for (const field of target.fields) {
      if (field.column && Object.hasOwn(row, field.column)) raw[field.name] = row[field.column];
    }
    cache.records.set(`${target.name}:${row.id}`, Promise.resolve(raw));
    cache.held.related.set(row.id, rowValues(target, row));
  }
  const def = claimant.limits;
  const personField =
    claimant.allowance?.kind === "spender" ? claimant.allowance.person : def?.person;
  const window = claimant.states?.create?.window;
  let zone: string | undefined;
  const judged = [];
  for (const { id } of rows) {
    const after: Values = {
      [claims.on]: id,
      ...(personField && asked ? { [personField]: asked } : {}),
    };
    const reader = pathReader(org, claimant, after, cache);
    const opens = window?.from ? await boundMoment(org, reader, window.from, "from") : null;
    const closes = window?.until ? await boundMoment(org, reader, window.until, "until") : null;
    let at: ReturnType<typeof limitTarget> | null = null;
    if (def && asked) {
      const starts = instantSeconds(await reader.read(def.starts));
      const own = def.zone ? await reader.read(def.zone) : null;
      zone ??= (await loadGeneralSettings(ctx.db)).timezone;
      if (starts !== null) {
        const ends = instantSeconds(await reader.read(def.ends));
        at = limitTarget(starts, ends, typeof own === "string" && own ? own : zone);
      }
    }
    const days = await opensDays(reader, window?.from);
    judged.push({ id, opens, closes, days, at, reader });
  }
  const first = judged[0];
  const limits = first
    ? await limitsReader(
        org,
        claimant,
        asked,
        first.reader,
        judged.flatMap((j) => (j.at ? [j.at] : [])),
      )
    : null;
  return judged.map(({ id, opens, closes, days, at }) => ({
    id,
    opensAt: iso(opens),
    closesAt: iso(closes),
    opens: days,
    limits: at && limits ? limits.passed(at, id, options.leaving) : [],
  }));
}

/** A clash with whose it is, as the caller may read them. */
export interface NamedClash extends Omit<TimeClash, "person"> {
  person: { id: string; name: string };
}

/**
 * Who on the records has another at the same time (staff only, by the operation): where one is
 * being moved to when `times` says so, else where each is now.
 */
export async function readClashes(
  ctx: Reader,
  object: string,
  ids: readonly string[],
  times?: { startsAt: string; endsAt: string },
): Promise<NamedClash[]> {
  const starts = times ? instantSeconds(times.startsAt) : null;
  const ends = times ? instantSeconds(times.endsAt) : null;
  if (times && (starts === null || ends === null)) return [];
  const at = starts === null || ends === null ? undefined : { starts, ends };
  const found = await clashesOn(ctx, claimantOf(object), ids, at);
  if (!found.length) return [];
  const people = await ctx.db
    .selectFrom(visibleSource(ctx, "person", "p"))
    .select(["p.id", "p.display_name"])
    .where("p.id", "in", [...new Set(found.map((clash) => clash.person))])
    .execute();
  const names = new Map(people.map((p) => [p.id, p.display_name]));
  // Someone deleted, or not theirs to read, is not named.
  return found.flatMap(({ person, ...clash }) => {
    const name = names.get(person);
    return name === undefined ? [] : [{ ...clash, person: { id: person, name } }];
  });
}
