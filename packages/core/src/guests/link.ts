// A guest's own link (stage 181, ADR 2412). It opens one page of the business's: what they are coming
// to, who they are, what to sign, and then how to get in. It is theirs for that one visit and ends
// with it. Emailed when there is an address, and then never shown to who brings them; else given to
// the member to pass on. What it shows is what was typed for this visit, never what is on a record.
import { jsonColumn } from "@composable-os/db";
import type { CompiledQuery } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { birthDateOf, queueSetBirthDate } from "../ages/store.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { gearAsked } from "../bring/gear.ts";
import { CONTACT_RULE } from "../care/enforce.ts";
import { loadCareSettings } from "../care/settings.ts";
import { contactOf, type EmergencyContact, queueContact } from "../care/store.ts";
import { recordFromForm } from "../contact/index.ts";
import { sameEmailPeople } from "../customers/accounts.ts";
import { asPersonCreator, usableAddress } from "../customers/address-person.ts";
import { sha256Hex, toHex } from "../digest.ts";
import { ConflictError, RateLimitedError } from "../errors.ts";
import { hasWebAddress } from "../family/names.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { hostView } from "../orders/moves.ts";
import { localParts } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";
import { codesIn } from "./bring.ts";
import { whereTo } from "./known.ts";
import { queueGuestMail } from "./mail.ts";
import { visitNow } from "./moved.ts";
import {
  bookedThen,
  countAgain,
  type GuestVisit,
  guestFits,
  guestLock,
  limitReached,
  onceThen,
  refuse,
  sameAs,
  timesSaid,
} from "./rule.ts";
import { loadGuestSettings } from "./settings.ts";

/** The most links made for one visit. */
export const LINKS_MOST = 5;
const TOKEN = /^[0-9a-f]{64}$/;

/** Where a link went: emailed to them, or the page's token, once, for the member to pass on. */
export type Link =
  | { sent: "email"; mailId: string; id: string; token: null }
  | { sent: "member"; mailId: null; id: string; token: string }
  | { sent: "none"; mailId: null; id: string; token: null };

/** The page itself, on the business's own address. */
export const guestUrl = (origin: string, id: string, token: string) =>
  `${origin.replace(/\/+$/, "")}/guest/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;

export async function newLink(
  ctx: HandlerContext,
  visit: {
    visitId: string;
    endsAt: string;
    email: string | null;
    linkEnded: boolean;
    sent?: number;
  },
): Promise<{
  link: Link;
  hash: string | null;
  until: string | null;
  statements: CompiledQuery[];
}> {
  // Merged with somebody since: whoever the member would pass it to is not proved to be them.
  if (!visit.email && visit.linkEnded) {
    const link = { sent: "none" as const, mailId: null, id: visit.visitId, token: null };
    return { link, hash: null, until: null, statements: [] };
  }
  if ((visit.sent ?? 0) >= LINKS_MOST) {
    throw new RateLimitedError("Enough links were made for this visit. Ask us at the desk.", {
      retryAfterSeconds: 86_400,
    });
  }
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await sha256Hex(token);
  if (!visit.email) {
    const link = { sent: "member" as const, mailId: null, id: visit.visitId, token };
    return { link, hash, until: visit.endsAt, statements: [] };
  }
  const mail = queueGuestMail(ctx, {
    what: "link",
    visitId: visit.visitId,
    to: visit.email,
    token,
    again: visit.sent ?? 0,
  });
  return {
    link: { sent: "email", mailId: mail.id, id: visit.visitId, token: null },
    hash,
    until: visit.endsAt,
    statements: [mail.statement],
  };
}

/** The visit a link opens; null for a wrong id, a wrong token and an old link alike. */
export async function visitFor(
  ctx: HandlerContext,
  id: string,
  token: string,
): Promise<GuestVisit | null> {
  if (!TOKEN.test(token)) return null;
  const row = await ctx.db
    .selectFrom("core_guest_visit as g")
    .innerJoin("core_person as p", "p.id", "g.person_id")
    .selectAll("g")
    .where("g.id", "=", id)
    .where("g.token_hash", "=", await sha256Hex(token))
    .where("p.deleted_at", "is", null)
    .executeTakeFirst();
  if (!row) return null;
  // It ends with the visit, by its booking's own time now.
  const visit = await visitNow(ctx, row);
  if (Date.parse(visit.ends_at) <= Date.parse(ctx.now)) return null;
  // Passed on by the member, and their record has more on it since: no longer the link's.
  if (visit.email === null) {
    const to = await whereTo(ctx.db, visit);
    if (to.email || to.ended) return null;
  }
  return visit;
}

/** What they come to, as the page says it. */
export async function comingTo(ctx: HandlerContext, visit: GuestVisit) {
  const reader = orgReader(ctx.db);
  const place = await ctx.db
    .selectFrom("core_location")
    .select(["name", "address", "timezone"])
    .where("id", "=", visit.location_id)
    .executeTakeFirstOrThrow();
  const title =
    visit.thing_type && visit.thing_id
      ? await titleOf(reader, visit.thing_type, visit.thing_id)
      : null;
  return {
    title,
    startsAt: visit.starts_at,
    endsAt: visit.ends_at,
    /** A visit has a day and no time. */
    allDay: !visit.host_id && !visit.object_type,
    timezone: place.timezone,
    location: { name: place.name, address: place.address },
    bring: await toBring(ctx, visit),
  };
}

/** The names of what everybody brings to it. */
async function toBring(ctx: HandlerContext, visit: GuestVisit): Promise<string[]> {
  const type = visit.booking_type ?? visit.host_type;
  const id = visit.booking_id ?? visit.host_id;
  const object = type ? getObject(type) : undefined;
  if (!object?.bringOf || !id) return [];
  const host = hostView(ctx);
  const record = await loadRecord(orgReader(ctx.db), object, id);
  if (!record) return [];
  return (await gearAsked(host, object, record.values)).map((item) => item.name);
}

export interface Confirm {
  firstName: string;
  lastName?: string | null | undefined;
  email?: string | null | undefined;
  birthDate?: string | null | undefined;
  /** Whom to call for them in an emergency. */
  contact?: EmergencyContact | null | undefined;
  /** News and offers by text, with the words they were asked in. */
  news?: { yes: boolean; wording: string } | undefined;
}

/** What the page still asks for. */
export async function asksOf(db: HandlerContext["db"], visit: GuestVisit) {
  return {
    email: visit.email === null,
    birthDate: (await birthDateOf(db, visit.person_id)) === null,
    news: visit.mobile !== null,
    contact: await asksContact(db, visit.person_id),
  };
}

/** Whether they are asked whom to call, as the business asks its members; null: held, or not asked. */
async function asksContact(db: HandlerContext["db"], personId: string) {
  const { emergency } = await loadCareSettings(db);
  return emergency === "off" || (await contactOf(db, personId)) ? null : emergency;
}

/**
 * They are coming. What they give is judged again with who they turn out to be: a friend two members
 * bring, once under a mobile and once under an address, is one person by the date of birth. Gives
 * whether a parent has to sign for them, and the address for a copy of what they sign.
 */
export async function confirm(
  ctx: HandlerContext,
  visit: GuestVisit,
  given: Confirm,
  /**
   * Queues what they sign, for a guest who signs for themselves. First in the batch: a date of birth
   * put on their record counts as a change to what is asked, which a signature must not follow.
   */
  sign: (email: string | null) => Promise<void>,
): Promise<{ parentSigns: boolean }> {
  if (visit.state !== "coming") {
    throw new ConflictError("This visit is cancelled or over.", { rule: "guest_over" });
  }
  if (visit.ready_at) {
    throw new ConflictError("You're set already.", { rule: "guest_ready" });
  }
  const { db } = ctx;
  const firstName = given.firstName.trim();
  const lastName = given.lastName?.trim() || null;
  const name = [firstName, lastName].filter(Boolean).join(" ");
  if (hasWebAddress(name)) {
    throw refuse("name_web_address", "A name can't have a web address in it.", {
      field: "firstName",
    });
  }
  const asks = await asksOf(db, visit);
  const email = asks.email ? await usableAddress(ctx, given.email ?? "") : visit.email;
  const born = asks.birthDate ? (given.birthDate ?? null) : null;
  if (asks.birthDate && !born) {
    throw refuse("birth_date_needed", "Add your date of birth.", { field: "birthDate" });
  }
  if (born && born > localParts(ctx.now, "UTC").date) {
    throw refuse("birth_date_future", "A date of birth can't be in the future.", {
      field: "birthDate",
    });
  }
  if (asks.contact === "needed" && !given.contact) {
    throw refuse(CONTACT_RULE, "Tell us who to call in an emergency.", { field: "contact" });
  }
  const settings = await loadGuestSettings(db);
  const past = new Set(passedOf(visit));
  const thing =
    visit.thing_type && visit.thing_id
      ? {
          object: visit.thing_type,
          id: visit.thing_id,
          title: (await titleOf(orgReader(db), visit.thing_type, visit.thing_id)) ?? "this",
        }
      : null;
  await guestFits(
    ctx,
    visit.person_id,
    { thing, day: visit.day, location: visit.location_id },
    settings,
    past,
    firstName,
    born,
  );
  const same = await sameAs(
    db,
    visit.person_id,
    { email, mobile: visit.mobile, name, birthDate: born },
    codesIn(visit),
  );
  const child = await under(ctx, visit.person_id, born);
  if (!child) await sign(email);
  ctx.write(guestLock(db));
  // Two members booked them under a mobile and an address, and they turn out to be one person.
  const at = { startsAt: visit.starts_at, endsAt: visit.ends_at };
  if ((await bookedThen(db, same, at, visit.id)).length) {
    throw refuse("guest_booked", "You're already coming as a guest then. Ask us at the desk.");
  }
  ctx.write(onceThen(db, same, at, visit.id));
  if (!past.has("guest_times")) {
    const reached = await limitReached(db, settings, same, {
      day: visit.day,
      thing,
      except: visit.id,
    });
    if (reached) throw refuse("guest_times", timesSaid(null, reached));
    ctx.write(...countAgain(db, settings, visit, same, thing));
  }
  await keepOnRecord(ctx, visit, { name, email: asks.email ? email : null, born });
  if (asks.contact && given.contact) queueContact(ctx, visit.person_id, given.contact, "self");
  if (asks.news && given.news?.yes && !child) {
    ctx.write(
      await recordFromForm(db, {
        personId: visit.person_id,
        channel: "text",
        yes: true,
        wording: given.news.wording,
        how: "form",
        at: ctx.now,
        reason: "A guest's page",
      }),
    );
  }
  ctx.write(
    db
      .updateTable("core_guest_visit")
      .set({
        first_name: firstName,
        last_name: lastName,
        email,
        codes: JSON.stringify(same.codes),
        ready_at: ctx.now,
        updated_at: ctx.now,
      })
      .where("id", "=", visit.id)
      .where("state", "=", "coming"),
  );
  return { parentSigns: child };
}

export const passedOf = (visit: Pick<GuestVisit, "passed">): string[] =>
  jsonColumn<string[]>(visit.passed);

/** Whether a parent or guardian signs for them: as held, or by the date they give now. */
async function under(ctx: HandlerContext, personId: string, born: string | null): Promise<boolean> {
  const facts = await personFacts(ctx.db, personId, ctx.now);
  if (isMinor(facts)) return true;
  if (!born) return false;
  return ageOn(born, facts.today) < (await loadAgeSettings(ctx.db)).signingAge;
}

/**
 * What they give goes on their record where it says nothing of anybody else: a date of birth where
 * none is held; their name and address where the record holds nothing but guest visits (`visitFor`
 * has ended a passed-on link to any other), and nobody else has the address. An address on another
 * record stays on the visit: staff see the two may be one person, and merge them.
 */
async function keepOnRecord(
  ctx: HandlerContext,
  visit: GuestVisit,
  given: { name: string; email: string | null; born: string | null },
): Promise<void> {
  const { db } = ctx;
  const personId = visit.person_id;
  const as = await asPersonCreator(ctx, null);
  if (given.born) {
    const row = await db
      .selectFrom("core_person")
      .select(["birth_day", "birth_month"])
      .where("id", "=", personId)
      .executeTakeFirstOrThrow();
    await queueSetBirthDate(as, as.recordChange, {
      personId,
      before: null,
      after: given.born,
      birthday: { day: row.birth_day, month: row.birth_month } as never,
      givenBy: "person",
      setBy: null,
    });
  }
  if (visit.email !== null || !given.email) return;
  const [people, held] = await Promise.all([
    sameEmailPeople(db, given.email),
    db
      .selectFrom("core_person_emails")
      .select("id")
      .where("person_id", "=", personId)
      .limit(1)
      .executeTakeFirst(),
  ]);
  if (held) return;
  // Loaded lazily: operations/person.ts is reachable from the modules that import this one.
  const { updatePerson } = await import("../operations/person.ts");
  await updatePerson(as, personId, {
    displayName: given.name,
    ...(people.length ? {} : { emails: [{ email: given.email, primary: true }] }),
  } as never);
}
