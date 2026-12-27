// What a parent does to their own family (stage 163, ADR 2230): adds a child, takes one off, gives
// one a sign-in of their own. Whatever touches somebody the business already knows is not theirs to
// decide: it waits for staff, and the parent is told only that it is being checked.
//
// - Adding makes a **new** Person, with the date of birth, and the link. A live Person with the same
//   first name, last name and birthday is never linked by this: staff look, and link or add.
// - Taking a child off ends the link, unless the child holds a plan: then staff are asked, since
//   somebody still pays for it.
// - An address somebody else signs in with, or that is on another Person, waits for staff.
import type { CoreFamilyRequestTable } from "@composable-os/db";
import { type Selectable, sql } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { birthDateOf, businessDayAt, queueSetBirthDate } from "../ages/store.ts";
import { firstNameOf, paperCopyAddress } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { inviteCustomerStatement, sameEmailPeople } from "../customers/accounts.ts";
import { asPersonCreator, usableAddress } from "../customers/address-person.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  ValidationError,
} from "../errors.ts";
import { newId } from "../ids.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { SYSTEM_USER } from "../users.ts";
import { GUARDIAN_LINK, isLiveDependant } from "../visibility/guardians.ts";
import { queueFamilyMail } from "./mail.ts";
import { tellFamilyStaff } from "./staff.ts";
import { ADULT } from "./turning.ts";

export type FamilyRequestRow = Selectable<CoreFamilyRequestTable>;

const DAY = 86_400_000;
/** The most a parent asks for in a day, and the most children on one account. */
export const REQUESTS_A_DAY = 5;
export const CHILDREN_MOST = 12;

export interface NewChild {
  givenName: string;
  familyName: string;
  birthDate: string;
  note?: string | undefined;
}

/** Live People with this first name, last name and birthday, whatever the letters' case. */
export async function sameChild(
  ctx: HandlerContext,
  child: Pick<NewChild, "givenName" | "familyName" | "birthDate">,
): Promise<string[]> {
  const given = child.givenName.trim().toLowerCase();
  const family = child.familyName.trim().toLowerCase();
  const rows = await ctx.db
    .selectFrom("core_person as p")
    .innerJoin("core_person_birth_date as b", "b.person_id", "p.id")
    .select("p.id")
    .where("p.deleted_at", "is", null)
    .where("b.birth_date", "=", child.birthDate)
    .where(
      sql<boolean>`((lower(trim(p.given_name)) = ${given} AND lower(trim(p.family_name)) = ${family})
        OR lower(trim(p.display_name)) = ${`${given} ${family}`})`,
    )
    .orderBy("p.id")
    .execute();
  return rows.map((r) => r.id);
}

async function requireRoom(ctx: HandlerContext, guardianId: string): Promise<void> {
  const { n } = await ctx.db
    .selectFrom("core_family_request")
    .select((eb) => eb.fn.countAll().as("n"))
    .where("guardian_id", "=", guardianId)
    .where("created_at", ">", new Date(Date.parse(ctx.now) - DAY).toISOString())
    .executeTakeFirstOrThrow();
  if (Number(n) >= REQUESTS_A_DAY) {
    throw new RateLimitedError("That is a lot for one day. Try again tomorrow, or ask us.", {
      retryAfterSeconds: DAY / 1000,
    });
  }
}

/** Queues one request row; its id. */
function queueRequest(
  ctx: HandlerContext,
  guardianId: string,
  row: Pick<FamilyRequestRow, "kind" | "state"> & Partial<FamilyRequestRow>,
): string {
  const id = newId("familyRequest");
  ctx.write(
    ctx.db.insertInto("core_family_request").values({
      ...row,
      id,
      guardian_id: guardianId,
      created_at: ctx.now,
      ...(row.state === "waiting" ? {} : { decided_at: ctx.now, decided_by: SYSTEM_USER.id }),
    }),
  );
  return id;
}

/** Queues a live link, and the line on both timelines, which names no one. */
export function queueLink(
  ctx: HandlerContext,
  guardianId: string,
  childId: string,
  by: { id: string; note: string | null },
): string {
  const id = newId("personLink");
  ctx.write(
    ctx.db.insertInto("core_person_link").values({
      id,
      kind: GUARDIAN_LINK,
      guardian_id: guardianId,
      dependant_id: childId,
      note: by.note,
      created_by: by.id,
      created_at: ctx.now,
    }),
  );
  ctx.postActivity({
    subject: "Guardian linked",
    payload: { kind: "person_link", action: "added", linkId: id },
    links: [
      { object: "person", id: guardianId },
      { object: "person", id: childId },
    ],
  });
  return id;
}

/** Makes the child's own Person, in the calling batch, with the birthday their parent gave. */
async function createChild(ctx: HandlerContext, child: NewChild): Promise<string> {
  const asCreator = await asPersonCreator(ctx, null);
  // Loaded lazily: operations/person.ts reaches this module through its own imports.
  const { personCreate } = await import("../operations/person.ts");
  const person = (await personCreate.handler(
    personCreate.input.parse({ givenName: child.givenName, familyName: child.familyName }),
    asCreator,
  )) as { id: string };
  await queueSetBirthDate(ctx, (change) => recordHostChange(ctx, change), {
    personId: person.id,
    before: null,
    after: child.birthDate,
    birthday: null,
    givenBy: "guardian",
    setBy: null,
  });
  return person.id;
}

const nameOf = async (ctx: HandlerContext, id: string) =>
  (
    await ctx.db
      .selectFrom("core_person")
      .select("display_name")
      .where("id", "=", id)
      .executeTakeFirst()
  )?.display_name ?? "Someone";

/** A parent adds a child who is new here. `personId` is null while staff check. */
export async function addChild(
  ctx: HandlerContext,
  guardianId: string,
  child: NewChild,
): Promise<{ requestId: string; personId: string | null }> {
  const settings = await loadAgeSettings(ctx.db);
  if (!settings.parentsAdd) {
    throw new ForbiddenError("Ask us to add your child to your account.", {
      rule: "family_adding_off",
    });
  }
  if (isMinor(await personFacts(ctx.db, guardianId, ctx.now))) {
    throw new ForbiddenError("Ask a parent or guardian to add them.", { rule: "family_minor" });
  }
  const today = await businessDayAt(ctx.db, ctx.now);
  if (child.birthDate > today) {
    throw new ValidationError("That birthday has not come yet.", {
      field: "birthDate",
      rule: "birth_date_future",
    });
  }
  if (ageOn(child.birthDate, today) >= ADULT) {
    throw new ValidationError("They are 18 or over, so they make an account of their own.", {
      field: "birthDate",
      rule: "family_adult",
    });
  }
  await requireRoom(ctx, guardianId);
  const family = await ctx.records.family();
  if (family.dependants.length >= CHILDREN_MOST) {
    throw new ValidationError(
      "That is as many children as one account holds. Ask us to add more.",
      {
        rule: "family_full",
      },
    );
  }
  const same = await sameChild(ctx, child);
  for (const id of same) {
    if (await isLiveDependant(ctx.db, guardianId, id)) {
      throw new ConflictError(`${child.givenName} is on your account already.`, {
        rule: "family_already",
      });
    }
  }
  const facts = {
    kind: "add" as const,
    given_name: child.givenName,
    family_name: child.familyName,
    birth_date: child.birthDate,
    note: child.note || null,
  };
  const parent = await nameOf(ctx, guardianId);
  const name = `${child.givenName} ${child.familyName}`;
  if (same.length) {
    const waiting = await ctx.db
      .selectFrom("core_family_request")
      .select("id")
      .where("guardian_id", "=", guardianId)
      .where("kind", "=", "add")
      .where("state", "=", "waiting")
      .where("birth_date", "=", child.birthDate)
      .where(sql<boolean>`lower(given_name) = ${child.givenName.toLowerCase()}`)
      .executeTakeFirst();
    // Asked again before staff have looked: the same answer, and nobody is told twice.
    if (waiting) return { requestId: waiting.id, personId: null };
    const requestId = queueRequest(ctx, guardianId, { ...facts, state: "waiting" });
    await tellFamilyStaff(ctx, {
      title: `Check and link ${name}`,
      body: `${parent} added ${name}, and someone with that name and birthday is on file already. Open Family on ${parent}'s page to link them or add someone new.`,
      personId: guardianId,
      dedupeKey: `family.request:${requestId}`,
    });
    return { requestId, personId: null };
  }
  const personId = await createChild(ctx, child);
  queueLink(ctx, guardianId, personId, { id: SYSTEM_USER.id, note: "Added by the parent" });
  const requestId = queueRequest(ctx, guardianId, { ...facts, person_id: personId, state: "done" });
  await tellFamilyStaff(ctx, {
    title: `${parent} added a child`,
    body: child.note
      ? `${name} is on their account now. They wrote a note for you: it is under Family on ${name}'s page.`
      : `${name} is on their account now.`,
    personId,
    dedupeKey: `family.request:${requestId}`,
  });
  return { requestId, personId };
}

/** Whether the child holds a plan or anything a paid order gave them that has not run out. */
export async function holdsPlan(ctx: HandlerContext, personId: string): Promise<boolean> {
  const { rows } = await sql<{ holds: boolean }>`SELECT
    EXISTS (SELECT 1 FROM core_subscription WHERE holder_person_id = ${personId}
      AND state IN ('incomplete', 'trialing', 'active', 'past_due', 'unpaid', 'paused'))
    OR EXISTS (SELECT 1 FROM core_order_grant g
      JOIN core_order_line l ON l.id = g.line_id
      JOIN core_order o ON o.id = l.order_id
      WHERE coalesce(o.for_person_id, o.person_id) = ${personId} AND g.ends_at > ${ctx.now})
    AS holds`.execute(ctx.db);
  return Boolean(rows[0]?.holds);
}

async function endLink(
  ctx: HandlerContext,
  guardianId: string,
  childId: string,
  by: string,
  reason: string,
): Promise<void> {
  const link = await ctx.db
    .selectFrom("core_person_link")
    .select("id")
    .where("guardian_id", "=", guardianId)
    .where("dependant_id", "=", childId)
    .where("kind", "=", GUARDIAN_LINK)
    .where("ended_at", "is", null)
    .executeTakeFirst();
  if (!link) return;
  ctx.write(
    ctx.db
      .updateTable("core_person_link")
      .set({ ended_at: ctx.now, ended_by: by, end_reason: reason })
      .where("id", "=", link.id)
      .where("ended_at", "is", null),
  );
  ctx.postActivity({
    subject: "Guardian link ended",
    payload: { kind: "person_link", action: "ended", linkId: link.id },
    links: [
      { object: "person", id: guardianId },
      { object: "person", id: childId },
    ],
  });
}

/** One waiting request of a kind for a child, so a second press asks nobody twice. */
const waitingFor = (
  ctx: HandlerContext,
  guardianId: string,
  childId: string,
  kind: "remove" | "sign_in",
) =>
  ctx.db
    .selectFrom("core_family_request")
    .select("id")
    .where("guardian_id", "=", guardianId)
    .where("person_id", "=", childId)
    .where("kind", "=", kind)
    .where("state", "=", "waiting")
    .executeTakeFirst();

/** A parent takes a child off their account: now, or once staff have looked at the plan. */
export async function removeChild(
  ctx: HandlerContext,
  guardianId: string,
  childId: string,
): Promise<"removed" | "asked"> {
  if (!(await holdsPlan(ctx, childId))) {
    await endLink(ctx, guardianId, childId, SYSTEM_USER.id, "taken off by the parent");
    queueRequest(ctx, guardianId, { kind: "remove", person_id: childId, state: "done" });
    return "removed";
  }
  if (await waitingFor(ctx, guardianId, childId, "remove")) return "asked";
  await requireRoom(ctx, guardianId);
  const requestId = queueRequest(ctx, guardianId, {
    kind: "remove",
    person_id: childId,
    state: "waiting",
  });
  const [parent, child] = [await nameOf(ctx, guardianId), await nameOf(ctx, childId)];
  await tellFamilyStaff(ctx, {
    title: `${parent} wants to take ${child} off their account`,
    body: `${child} has a plan, so it waits for you. Decide what happens to the plan, then answer under Family on ${child}'s page.`,
    personId: childId,
    dedupeKey: `family.request:${requestId}`,
  });
  return "asked";
}

/** Whether an address is somebody else's already: on another Person, or another account's sign-in. */
async function heldElsewhere(ctx: HandlerContext, email: string, childId: string) {
  if ((await sameEmailPeople(ctx.db, email)).some((id) => id !== childId)) return true;
  const account = await ctx.db
    .selectFrom("core_customer")
    .select("person_id")
    .where("email", "=", email)
    .executeTakeFirst();
  return account !== undefined && account.person_id !== childId;
}

/** Puts the address on the child and lets it sign in, in the calling batch. */
async function giveAddress(ctx: HandlerContext, childId: string, email: string): Promise<void> {
  const asCreator = await asPersonCreator(ctx, null);
  const { updatePerson } = await import("../operations/person.ts");
  const held = await ctx.db
    .selectFrom("core_person_emails")
    .select("email")
    .where("person_id", "=", childId)
    .where("email", "!=", email)
    .orderBy("position")
    .execute();
  await updatePerson(asCreator, childId, {
    emails: [{ email, primary: true }, ...held.map((e) => ({ email: e.email, primary: false }))],
  });
  // The address may sign in whatever the business's rule for new accounts.
  const invite = await inviteCustomerStatement(ctx.db, email, asCreator.user.id, ctx.now);
  ctx.write(invite.statement);
}

/** A parent gives a child an address to sign in with, from the age the business sets. */
export async function giveSignIn(
  ctx: HandlerContext,
  guardianId: string,
  childId: string,
  address: string,
): Promise<"added" | "asked"> {
  const { signInFrom } = await loadAgeSettings(ctx.db);
  const held = await birthDateOf(ctx.db, childId);
  const age = held ? ageOn(held.birthDate, await businessDayAt(ctx.db, ctx.now)) : null;
  if (age === null || age < signInFrom) {
    throw new ValidationError(
      `${(await firstNameOf(ctx.db, childId)) || "They"} can have a sign-in of their own from ${signInFrom}.`,
      { rule: "family_sign_in_age", from: signInFrom },
    );
  }
  const email = await usableAddress(ctx, address);
  if ((await paperCopyAddress(ctx.db, guardianId)) === email) {
    throw new ValidationError("That is your own address. Give one of theirs.", {
      field: "email",
      rule: "family_own_address",
    });
  }
  const account = await ctx.db
    .selectFrom("core_customer")
    .select("id")
    .where("person_id", "=", childId)
    .executeTakeFirst();
  if (account) {
    throw new ConflictError("They have a sign-in already. They change it in their own account.", {
      rule: "family_sign_in_held",
    });
  }
  if (await waitingFor(ctx, guardianId, childId, "sign_in")) return "asked";
  await requireRoom(ctx, guardianId);
  if (!(await heldElsewhere(ctx, email, childId))) {
    await giveAddress(ctx, childId, email);
    queueRequest(ctx, guardianId, { kind: "sign_in", person_id: childId, email, state: "done" });
    return "added";
  }
  const requestId = queueRequest(ctx, guardianId, {
    kind: "sign_in",
    person_id: childId,
    email,
    state: "waiting",
  });
  const child = await nameOf(ctx, childId);
  await tellFamilyStaff(ctx, {
    title: `Check a sign-in address for ${child}`,
    body: `${await nameOf(ctx, guardianId)} gave ${child} an address to sign in with that is on another record. Look under Family on ${child}'s page: they may be the same person twice.`,
    personId: childId,
    dedupeKey: `family.request:${requestId}`,
  });
  return "asked";
}

/** Staff answer what a parent asked. Gives the id of an email to send now, if there is one. */
export async function answerRequest(
  ctx: HandlerContext,
  id: string,
  answer: { do: "link"; personId: string } | { do: "add" } | { do: "accept" } | { do: "refuse" },
): Promise<string | null> {
  const row = await ctx.db
    .selectFrom("core_family_request")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("family request", id);
  if (row.state !== "waiting") {
    throw new ConflictError("Somebody has answered this already.", { rule: "family_answered" });
  }
  const settle = (state: "done" | "refused", personId: string | null) =>
    ctx.write(
      ctx.db
        .updateTable("core_family_request")
        .set({ state, person_id: personId, decided_at: ctx.now, decided_by: ctx.user.id })
        .where("id", "=", id)
        .where("state", "=", "waiting"),
    );
  if (answer.do === "refuse") {
    settle("refused", row.person_id);
    return null;
  }
  if (row.kind === "add") {
    if (answer.do === "accept" || !row.given_name || !row.family_name || !row.birth_date) {
      throw new ValidationError("Say whether to link someone on file or add someone new.", {
        field: "do",
      });
    }
    const child = {
      givenName: row.given_name,
      familyName: row.family_name,
      birthDate: row.birth_date,
    };
    // Only one of the People it was held up for: anyone else is linked on their own page.
    if (answer.do === "link" && !(await sameChild(ctx, child)).includes(answer.personId)) {
      throw new ValidationError("That is not someone with this name and birthday.", {
        field: "personId",
      });
    }
    const childId = answer.do === "link" ? answer.personId : await createChild(ctx, child);
    if (childId === row.guardian_id) {
      throw new ValidationError("A person cannot be their own guardian", { field: "personId" });
    }
    if (!(await isLiveDependant(ctx.db, row.guardian_id, childId))) {
      queueLink(ctx, row.guardian_id, childId, { id: ctx.user.id, note: null });
    }
    settle("done", childId);
    const to = await paperCopyAddress(ctx.db, row.guardian_id);
    return to
      ? queueFamilyMail(ctx, {
          what: "added",
          childId,
          personId: row.guardian_id,
          subjectId: row.id,
          to,
        })
      : null;
  }
  if (answer.do !== "accept" || !row.person_id) {
    throw new ValidationError("Accept it or refuse it.", { field: "do" });
  }
  if (row.kind === "remove") {
    await endLink(
      ctx,
      row.guardian_id,
      row.person_id,
      ctx.user.id,
      "taken off at the parent's ask",
    );
  } else if (row.email) {
    // Still on another record: the ordinary refusal says whose, to staff.
    await giveAddress(ctx, row.person_id, row.email);
  }
  settle("done", row.person_id);
  return null;
}
