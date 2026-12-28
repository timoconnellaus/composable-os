// A member brings somebody (stage 181, ADR 2410): the two places, the visit and what pays for it in
// one batch, so both are booked or neither is. The member's own place is theirs, judged as when they
// press Book; the guest's is the host's to make, once the guest rules (rule.ts) have let it.
//
// Who a guest is: somebody the member brought before, by that visit; whoever has the address they
// give; else a new Person. A mobile alone never says it is somebody on file, because their link goes
// to the member to pass on. Nothing here tells a member whose record an address or a mobile found.
import { jsonColumn } from "@composable-os/db";
import { type CompiledQuery, sql } from "kysely";
import { bumpRev } from "../agreements/documents.ts";
import { spendStatements } from "../allowance/index.ts";
import { periodOf } from "../allowance/periods.ts";
import { keyingAt, theirHolders } from "../allowance/records.ts";
import { asPersonCreator, personForAddress } from "../customers/address-person.ts";
import { NotFoundError, RateLimitedError } from "../errors.ts";
import { hasWebAddress } from "../family/names.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { createRecord } from "../operations/record-create.ts";
import { usedInPerson } from "../orders/in-app.ts";
import { hostView } from "../orders/moves.ts";
import { assertCreateRules } from "../records/states.ts";
import { localParts } from "../time/local.ts";
import { memberFirstName } from "./door.ts";
import { whereTo } from "./known.ts";
import { type Link, newLink } from "./link.ts";
import {
  type Cost,
  type GuestPast,
  type GuestVisit,
  guestLock,
  judge,
  judgeMember,
  refuse,
  sameAs,
} from "./rule.ts";
import { loadGuestSettings } from "./settings.ts";
import { guestPlace, ownPlace, readTarget, type Target, type To } from "./target.ts";

const DAY_MS = 86_400_000;
/** The most people one member books in a day, cancelled ones too: each may be a new Person. */
export const BOOKED_A_DAY = 10;

/** Who to bring: somebody brought before, by that visit, or somebody typed in. */
export type Who =
  | { visitId: string }
  | {
      firstName: string;
      lastName?: string | null | undefined;
      mobile?: string | null | undefined;
      email?: string | null | undefined;
    };

export interface Bring {
  memberId: string;
  to: To;
  guest: Who;
  /** What the member was told it costs; null when nobody has been told, and it is refused. */
  expect?: Pick<Cost, "pay" | "amount"> | null | undefined;
  /** Booked by staff: what they let past, and why. */
  staff?: { past: readonly GuestPast[]; reason: string | null } | undefined;
}

export interface Brought {
  id: string;
  personId: string;
  name: string;
  title: string;
  startsAt: string;
  cost: Cost;
  /** The member's own place was booked with it. */
  bookedBoth: boolean;
  link: Link;
}

interface Found {
  personId: string | null;
  /** Their Person is made in this batch. */
  created?: boolean;
  known: boolean;
  firstName: string;
  lastName: string | null;
  email: string | null;
  mobile: string | null;
  linkEnded: boolean;
}

const blank = (value: string | null | undefined) => value?.trim() || null;

/** Somebody this member brought before, as the last visit has them; not found for any other. */
export async function broughtBefore(
  db: HandlerContext["db"],
  memberId: string,
  visitId: string,
): Promise<GuestVisit> {
  const row = await db
    .selectFrom("core_guest_visit as g")
    .innerJoin("core_person as p", "p.id", "g.person_id")
    .selectAll("g")
    .where("g.id", "=", visitId)
    .where("g.member_id", "=", memberId)
    .where("p.deleted_at", "is", null)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("guest", visitId);
  return row;
}

async function find(ctx: HandlerContext, input: Bring): Promise<Found> {
  const { guest } = input;
  if ("visitId" in guest) {
    const row = await broughtBefore(ctx.db, input.memberId, guest.visitId);
    const to = await whereTo(ctx.db, row);
    return {
      personId: row.person_id,
      known: true,
      firstName: row.first_name,
      lastName: row.last_name,
      email: to.email,
      mobile: row.mobile,
      linkEnded: to.ended,
    };
  }
  const firstName = guest.firstName.trim();
  const lastName = blank(guest.lastName);
  const name = [firstName, lastName].filter(Boolean).join(" ");
  if (hasWebAddress(name)) {
    throw refuse("name_web_address", "A name can't have a web address in it.");
  }
  const email = blank(guest.email);
  const mobile = blank(guest.mobile);
  if (!email && !mobile) {
    throw refuse("guest_contact", "Add their mobile or email, so they get their link.");
  }
  if (!email) {
    return { personId: null, known: false, firstName, lastName, email, mobile, linkEnded: false };
  }
  return { ...(await byAddress(ctx, email, name, mobile)), firstName, lastName, mobile };
}

/** Whose an address is, made in this batch when it is nobody's. */
async function byAddress(ctx: HandlerContext, address: string, name: string, phone: string | null) {
  const found = await personForAddress(ctx, address, {
    several: {
      title: "A guest's email matches several people",
      body: (count, email) =>
        `${email} is on ${count} records, so a guest with that address could not be booked. Merge ` +
        "them if they are one person.",
      dedupeKey: `guest-several:${address.toLowerCase()}`,
    },
    create: { displayName: name, ...(phone ? { phone } : {}) },
  });
  if (!found.personId) {
    throw refuse("guest_refused", "They can't be booked as a guest here. Ask us.");
  }
  return {
    personId: found.personId,
    created: found.created,
    known: false,
    email: found.email,
    linkEnded: false,
  };
}

/** The check alone, for a screen: what it would cost, or why not. Nothing is made. */
export async function checkBring(
  ctx: HandlerContext,
  input: Omit<Bring, "guest"> & { guest?: Who | undefined },
): Promise<{ target: Target; cost: Cost }> {
  const settings = await loadGuestSettings(ctx.db);
  const target = await readTarget(ctx, input.memberId, input.to, !input.staff);
  const memberName = input.staff ? await memberFirstName(ctx.db, input.memberId) : null;
  const past = new Set<string>(input.staff?.past ?? []);
  const asked = { memberId: input.memberId, memberName, target, settings, past };
  if (!input.guest || !("visitId" in input.guest)) {
    return { target, cost: (await judgeMember(ctx, asked)).cost };
  }
  const row = await broughtBefore(ctx.db, input.memberId, input.guest.visitId);
  const same = await sameAs(ctx.db, row.person_id, {}, codesIn(row));
  const { cost } = await judge(ctx, {
    ...asked,
    guest: { name: row.first_name, same, known: true },
  });
  return { target, cost };
}

/** The codes kept on a visit. */
export const codesIn = (row: Pick<GuestVisit, "codes">): string[] =>
  jsonColumn<string[]>(row.codes);

/** Books somebody, and both places when the member has none. Queues it all in the calling batch. */
export async function bring(ctx: HandlerContext, input: Bring): Promise<Brought> {
  const { memberId, staff } = input;
  const { db } = ctx;
  const host = hostView(ctx);
  const settings = await loadGuestSettings(db);
  if (!settings.on) throw refuse("guests_off", "Guests can't be brought here.");
  const target = await readTarget(ctx, memberId, input.to, !staff);
  if (!staff) await assertNotTooMany(ctx, memberId);
  // Guests are booked one at a time, from here to the end of the batch.
  ctx.write(guestLock(db));
  const found = await find(ctx, input);
  const memberName = staff ? ((await memberFirstName(db, memberId)) ?? "They") : null;
  const name = [found.firstName, found.lastName].filter(Boolean).join(" ");
  const kept = "visitId" in input.guest ? codesIn(await visitOf(db, input.guest.visitId)) : [];
  const same = await sameAs(
    db,
    found.created ? null : found.personId,
    { email: found.email, mobile: found.mobile, name },
    kept,
  );
  const { cost, guards } = await judge(ctx, {
    memberId,
    memberName,
    guest: { name: found.firstName, same, known: found.known },
    target,
    settings,
    past: new Set(staff?.past ?? []),
  });
  if (!staff && (input.expect?.pay !== cost.pay || input.expect.amount !== cost.amount)) {
    throw refuse("guest_cost_changed", costWords(cost, found.firstName), {
      pay: cost.pay,
      amount: cost.amount,
      currency: cost.currency,
    });
  }
  const personId = found.personId ?? (await newPerson(ctx, name, found.mobile as string));
  const own = target.booked?.guests?.place === "own" ? target.booked : null;
  let hosted = target.host;
  let booking: string | null = null;
  if (own) {
    if (
      own.sellable?.usedIn &&
      !(await usedInPerson(host, own, guestPlace(target, memberId, personId)))
    ) {
      throw refuse("guest_thing", "This class is online only, so there is no guest to bring.");
    }
    if (!hosted) {
      if (staff) {
        throw refuse("guest_member_first", `Book ${memberName} in first, then their guest.`);
      }
      const made = await ctx.records.create(own.name, ownPlace(target));
      hosted = { object: own.name, id: made.id };
    }
    const values = guestPlace(target, memberId, personId);
    await assertCreateRules(host, own, values, staff ? "staff" : "customer");
    booking = await createRecord(host, own, values, { by: "host", checkReferences: false });
  }
  const id = newId("guestVisit");
  const link = await newLink(ctx, {
    visitId: id,
    endsAt: target.endsAt,
    email: found.email,
    linkEnded: found.linkEnded,
  });
  ctx.write(
    db.insertInto("core_guest_visit").values({
      id,
      member_id: memberId,
      person_id: personId,
      first_name: found.firstName,
      last_name: found.lastName,
      email: found.email,
      mobile: found.mobile,
      location_id: target.location,
      day: target.day,
      starts_at: target.startsAt,
      ends_at: target.endsAt,
      object_type: target.what?.object ?? null,
      record_id: target.what?.id ?? null,
      thing_type: target.thing?.object ?? null,
      thing_id: target.thing?.id ?? null,
      host_type: hosted?.object ?? null,
      host_id: hosted?.id ?? null,
      booking_type: booking && own ? own.name : null,
      booking_id: booking,
      state: "coming",
      pay: cost.pay,
      amount: cost.amount,
      currency: cost.currency,
      plan_id: cost.free?.plan ?? null,
      pass_type: cost.pass?.object ?? null,
      pass_id: cost.pass?.id ?? null,
      codes: JSON.stringify(same.codes),
      token_hash: link.hash,
      token_until: link.until,
      links_sent: link.hash ? 1 : 0,
      link_ended: found.linkEnded,
      by_user: staff ? ctx.user.id : null,
      passed: JSON.stringify(staff?.past ?? []),
      reason: staff?.reason ?? null,
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
    ...link.statements,
    ...guards(id, personId),
    ...(cost.pass
      ? await spend(
          ctx,
          id,
          memberId,
          cost.pass,
          target.booked ? target.startsAt : later(target.startsAt, ctx.now),
        )
      : []),
    // What they come as is what a document asks by.
    bumpRev(db),
  );
  return {
    id,
    personId,
    name: found.firstName,
    title: target.title,
    startsAt: target.startsAt,
    cost,
    bookedBoth: own !== null && target.host === null,
    link: link.link,
  };
}

const visitOf = (db: HandlerContext["db"], id: string) =>
  db.selectFrom("core_guest_visit").select("codes").where("id", "=", id).executeTakeFirstOrThrow();

async function assertNotTooMany(ctx: HandlerContext, memberId: string): Promise<void> {
  const { n } = await ctx.db
    .selectFrom("core_guest_visit")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("member_id", "=", memberId)
    .where("created_at", ">", new Date(Date.parse(ctx.now) - DAY_MS).toISOString())
    .executeTakeFirstOrThrow();
  if (Number(n) >= BOOKED_A_DAY) {
    throw new RateLimitedError("You have booked enough guests today. Try again tomorrow.", {
      retryAfterSeconds: DAY_MS / 1000,
    });
  }
}

/** Somebody nobody has an address for: a Person of their own, with the mobile that was given. */
async function newPerson(ctx: HandlerContext, name: string, mobile: string): Promise<string> {
  const asCreator = await asPersonCreator(ctx, null);
  // Loaded lazily: operations/person.ts is reachable from the modules that import this one.
  const { personCreate } = await import("../operations/person.ts");
  const input = personCreate.input.parse({
    displayName: name,
    phones: [{ number: mobile, primary: true }],
  });
  return ((await personCreate.handler(input, asCreator)) as { id: string }).id;
}

/** Takes a visit of the member's pass, for the guest's visit. */
export async function spend(
  ctx: HandlerContext,
  visitId: string,
  memberId: string,
  pass: { object: string; id: string },
  at: string,
): Promise<CompiledQuery[]> {
  const object = getObject(pass.object);
  const [held] = object
    ? (await theirHolders(ctx, [object], memberId)).filter((c) => c.id === pass.id)
    : [];
  if (!held) throw new NotFoundError(pass.object, pass.id);
  const { per, zone } = keyingAt(held.terms, at);
  return spendStatements(
    {
      holder: pass,
      period: periodOf(at, per, zone),
      zone,
      spender: { object: GUEST_SPENDER, id: visitId },
      personId: memberId,
      at,
      atDate: localParts(at, zone).date,
      by: "host",
    },
    ctx.now,
  ).statements;
}

const later = (a: string, b: string) => (a > b ? a : b);
/** What a use of a pass that a guest took is spent by. */
export const GUEST_SPENDER = "guest";

/** What a guest costs, said before it is booked. */
function costWords(cost: Cost, name: string): string {
  if (cost.pay === "free" && cost.free) return `${name} comes on one of your free guest visits.`;
  if (cost.pay === "pass" && cost.pass) return `${name} takes one visit from ${cost.pass.title}.`;
  if (cost.pay === "price")
    return `There is a price for ${name}'s visit. Look at it and book again.`;
  return `${name}'s visit costs nothing.`;
}

/** Another link for somebody, in place of the last. */
export async function linkAgain(ctx: HandlerContext, visit: GuestVisit): Promise<Link> {
  const { email, ended } = await whereTo(ctx.db, visit);
  const link = await newLink(ctx, {
    visitId: visit.id,
    endsAt: visit.ends_at,
    email,
    linkEnded: ended,
    sent: Number(visit.links_sent),
  });
  ctx.write(
    ctx.db
      .updateTable("core_guest_visit")
      .set({
        email,
        token_hash: link.hash,
        token_until: link.until,
        link_ended: ended,
        links_sent: sql`links_sent + 1`,
        updated_at: ctx.now,
      })
      .where("id", "=", visit.id)
      .where("state", "=", "coming"),
    ...link.statements,
  );
  return link.link;
}
