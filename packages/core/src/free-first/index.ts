// A free first one (stage 187, ADR 2470): somebody who has never been books one without paying, once.
// The spender declares it (the SDK's FreeFirstSpec); this says which can be had free, whether
// somebody has had theirs, and makes the record as the host, marked and spending nothing.
//
// Who somebody is comes from what they typed, matched as everything counted by person is (ADR
// 2303): the same address, the same mobile, or the same name and date of birth. A visitor is never
// told which of them matched, or what is known: only that it is for a first visit. What they typed is
// kept on the record too, as codes (`given`): the address may be on file for somebody with nothing
// else known of them, and what a stranger types is not written on that Person as fact.
//
// The count is held by the write. Free ones are taken one at a time (an advisory lock for the
// object), and the batch counts again once it has the lock, by the database's own
// `core_same_people`, so two forms sent at once never give one person two.
import { sha256Hex } from "@composable-os/db/digest";
import {
  ageWords,
  FREE_FIRST_RULE,
  type FreeFirstManifest,
  foldPostcode,
  postcodesIn,
  withinAges,
} from "@composable-os/sdk";
import { type RawBuilder, sql } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { agesInForce, agesOfRecord } from "../ages/enforce.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { birthDateOf, birthdayFrom, businessDayAt, queueSetBirthDate } from "../ages/store.ts";
import {
  creatorFor,
  foldAddress,
  foldedSql,
  inviteCustomerStatement,
  samePeople,
} from "../customers/accounts.ts";
import { personForAddress, usableAddress } from "../customers/address-person.ts";
import { personNameKey } from "../duplicates/normalise.ts";
import { NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { offersFromForm } from "../intake/offers.ts";
import { locationOfRecord } from "../locations/index.ts";
import type { HandlerContext } from "../operation.ts";
import { buyerSees, hostView } from "../orders/moves.ts";
import { enforceHold } from "../person-stops/enforce.ts";
import { viewColumnOf } from "../records/columns.ts";
import { assertCreateRules } from "../records/states.ts";
import { extensionSettingValues, pathReader, UNREADABLE } from "../records/windows.ts";
import { loadGeneralSettings } from "../settings.ts";
import { peopleHoldingMobile } from "../texts/history.ts";
import { localParts } from "../time/local.ts";
import { isChild } from "../visibility/guardians.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { hasBeenHere } from "../who-can/facts.ts";

type Db = HandlerContext["db"];

/** Under this age a parent or guardian books, and nobody is asked for more than that. */
const ADULT = 18;
/** The most places one answer looks at. */
export const FREE_FIRST_IDS = 100;

export interface FreeFirst {
  object: ObjectDefinition;
  spec: FreeFirstManifest;
  /** Switched on: some can be had free. */
  on: boolean;
  /** Every kind, or only those marked. */
  all: boolean;
  /** How many of one class's places go free; null: any that are left. */
  most: number | null;
  /** The postcodes it is for; null: anyone new. */
  postcodes: string[] | null;
}

/** An object's free first one as the business has it set, or a refusal as if there were none. */
export async function freeFirstOf(db: Db, name: string): Promise<FreeFirst> {
  const object = getObject(name);
  const spec = object?.freeFirst;
  if (!object?.extension || !spec) throw new NotFoundError("object", name);
  const settings = await extensionSettingValues(db, object.extension);
  const on = settings[spec.on.setting];
  const most = Number(settings[spec.most] ?? Number.NaN);
  return {
    object,
    spec,
    on: on === "all" || on === "chosen",
    all: on === "all",
    most: Number.isInteger(most) && most >= 0 ? most : null,
    postcodes:
      settings[spec.who] === "locals"
        ? postcodesIn(settings[spec.postcodes] as string | null)
        : null,
  };
}

const columnIn = (object: ObjectDefinition | undefined, name: string): string => {
  const field = object?.fields.find((f) => f.name === name);
  const column = field ? viewColumnOf(field) : null;
  if (!column) throw new Error(`free first: ${object?.name ?? "?"} has no ${name}`);
  return column;
};

/** The objects behind `of` and `kind`: a class, and its class type. */
function targets(free: FreeFirst): { of: ObjectDefinition; kind: ObjectDefinition; via: string } {
  const of = getObject(
    free.object.fields.find((f) => f.name === free.spec.of)?.options?.to as string,
  );
  const via = free.spec.kind.slice(free.spec.of.length + 1);
  const kind = getObject(of?.fields.find((f) => f.name === via)?.options?.to as string);
  if (!of || !kind) throw new NotFoundError("object", free.object.name);
  return { of, kind, via };
}

/** The free ones that count, as SQL: marked, in a counted state, and more as asked. */
function had(free: FreeFirst, more: RawBuilder<unknown>): RawBuilder<unknown> {
  const { object, spec } = free;
  const state = columnIn(object, object.states?.field as string);
  return sql`FROM ${sql.raw(object.source)} f
    WHERE f.${sql.ref(columnIn(object, spec.mark))} IS TRUE
      AND f.${sql.ref(state)} IN (${sql.join(spec.counts.map((s) => sql`${s}`))}) AND ${more}`;
}

/** Of `ids`, those whose kind can be had free and that still have a free one to give. */
export async function freeOnes(
  db: Db,
  free: FreeFirst,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!free.on || !ids.length || free.most === 0) return new Set();
  const { of, kind, via } = targets(free);
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const reader = db as any;
  const kindColumn = columnIn(of, via);
  const rows = (await reader
    .selectFrom(visibleSource(orgReader(db), of))
    .select(["id", sql<string | null>`${sql.ref(kindColumn)}`.as("kind")])
    .where("id", "in", [...ids])
    .execute()) as { id: string; kind: string | null }[];
  const kinds = [...new Set(rows.flatMap((row) => (row.kind ? [row.kind] : [])))];
  if (!kinds.length) return new Set();
  const marked = free.all
    ? new Set(kinds)
    : new Set(
        (
          (await reader
            .selectFrom(visibleSource(orgReader(db), kind))
            .select("id")
            .where("id", "in", kinds)
            .where(sql<boolean>`${sql.ref(columnIn(kind, free.spec.on.field))} IS TRUE`)
            .execute()) as { id: string }[]
        ).map((row) => row.id),
      );
  const open = rows.filter((row) => row.kind && marked.has(row.kind)).map((row) => row.id);
  if (free.most === null || !open.length) return new Set(open);
  const on = columnIn(free.object, free.spec.of);
  const taken = await sql<{ id: string; n: string | number }>`SELECT f.${sql.ref(on)} AS id,
    count(*) AS n ${had(free, sql`f.${sql.ref(on)} IN (${sql.join(open)})`)}
    GROUP BY f.${sql.ref(on)}`.execute(db);
  const full = new Set(
    taken.rows.filter((row) => Number(row.n) >= (free.most as number)).map((row) => row.id),
  );
  return new Set(open.filter((id) => !full.has(id)));
}

export interface Typed {
  name: string;
  email: string;
  mobile: string;
  birthDate: string;
}

/**
 * Everyone on file who could be who typed this: the address folded, the mobile, or the name with
 * the date of birth. A mobile shared by people whose dates of birth differ is a family's.
 */
async function peopleTyped(db: Db, typed: Typed): Promise<string[]> {
  const mobiles = [...(await peopleHoldingMobile(db, typed.mobile))];
  const key = personNameKey(typed.name);
  const { month, day } = birthdayFrom(typed.birthDate);
  const { rows } = await sql<{ id: string }>`
    SELECT e.person_id AS id FROM core_person_emails e
      WHERE ${foldedSql("e.email")} = ${foldAddress(typed.email) ?? typed.email}
    UNION SELECT p.id FROM core_person p
      LEFT JOIN core_person_birth_date b ON b.person_id = p.id
      WHERE p.id IN (${mobiles.length ? sql.join(mobiles) : sql`NULL`})
        AND (b.birth_date IS NULL OR b.birth_date = CAST(${typed.birthDate} AS date))
    UNION SELECT p.id FROM core_person p
      LEFT JOIN core_person_birth_date b ON b.person_id = p.id
      WHERE p.name_key = ${key ?? ""} AND p.name_key <> ''
        AND (b.birth_date = CAST(${typed.birthDate} AS date)
          OR (b.birth_date IS NULL AND p.birth_day = ${day} AND p.birth_month = ${month}))
    LIMIT 200`.execute(db);
  return rows.map((row) => row.id);
}

/** The last nine digits: as `peopleHoldingMobile` compares one the business's countries can't read. */
const mobileTail = (number: string) => number.replace(/\D/g, "").slice(-9);

/**
 * What somebody gives, as codes that find the same details again: the address folded, and each
 * mobile and the name with the date of birth (a mobile alone may be a family's).
 */
async function codesOf(given: {
  emails: readonly string[];
  mobiles: readonly string[];
  name: string | null;
  birthDate: string | null;
}): Promise<string[]> {
  const { birthDate } = given;
  const name = given.name ? personNameKey(given.name) : null;
  const parts = [
    ...given.emails.map((email) => `email:${foldAddress(email) ?? email}`),
    ...(birthDate
      ? [
          ...given.mobiles
            .map(mobileTail)
            .filter((tail) => tail.length >= 8)
            .map((tail) => `mobile:${tail}:${birthDate}`),
          ...(name ? [`name:${name}:${birthDate}`] : []),
        ]
      : []),
  ];
  return Promise.all([...new Set(parts)].map((part) => sha256Hex(`free_first:${part}`)));
}

/** A signed-in customer's own details, as codes: they may have typed them before they signed in. */
async function codesOfPerson(db: Db, personId: string, birthDate: string | null) {
  const [emails, phones, person] = await Promise.all([
    db
      .selectFrom("core_person_emails")
      .select("email")
      .where("person_id", "=", personId)
      .limit(20)
      .execute(),
    db
      .selectFrom("core_person_phones")
      .select("number")
      .where("person_id", "=", personId)
      .limit(20)
      .execute(),
    db
      .selectFrom("core_person")
      .select("display_name")
      .where("id", "=", personId)
      .executeTakeFirst(),
  ]);
  return codesOf({
    emails: emails.map((row) => row.email),
    mobiles: phones.map((row) => row.number),
    name: person?.display_name ?? null,
    birthDate,
  });
}

/** As SQL, on `f`: one of these people's, or one got with any of these details. */
function theirs(free: FreeFirst, people: RawBuilder<unknown>, codes: readonly string[]) {
  const { object, spec } = free;
  const person = sql`f.${sql.ref(columnIn(object, object.customer?.field as string))} IN (${people})`;
  if (!codes.length) return person;
  return sql`(${person} OR string_to_array(f.${sql.ref(columnIn(object, spec.given))}, ' ')
    && CAST(ARRAY[${sql.join([...codes])}] AS text[]))`;
}

/** Whether any of these people have been here, or have had their free one with these details. */
async function notNew(
  db: Db,
  free: FreeFirst,
  people: readonly string[],
  codes: readonly string[],
  now: string,
) {
  const ids = people.length ? sql.join([...people]) : sql`NULL`;
  const before = await sql<{ n: number }>`SELECT 1 AS n
    ${had(free, theirs(free, ids, codes))} LIMIT 1`.execute(db);
  return before.rows.length > 0 || (await hasBeenHere(db, people, now));
}

/** Whether a signed-in customer can still have theirs, for the screen that offers it. */
export async function mayHaveFree(ctx: HandlerContext, free: FreeFirst): Promise<boolean> {
  const caller = ctx.principal;
  if (caller.kind !== "customer") return true;
  const people = await samePeople(ctx.db, caller.personId).execute();
  const held = await birthDateOf(ctx.db, caller.personId);
  return !(await notNew(
    ctx.db,
    free,
    [caller.personId, ...people.map((row) => row.person_id)],
    await codesOfPerson(ctx.db, caller.personId, held?.birthDate ?? null),
    ctx.now,
  ));
}

const refuse = (
  reason: string,
  message: string,
  field?: string,
  more: Record<string, unknown> = {},
) =>
  new ValidationError(message, {
    rule: FREE_FIRST_RULE,
    reason,
    ...more,
    ...(field ? { field } : {}),
  });

/** The one answer to a visitor whose details match somebody who has been: it says nothing of them. */
const firstVisitOnly = (known: boolean) =>
  known
    ? refuse("had", "You've had your free class. Here's what's next.")
    : refuse(
        "first_visit",
        "We can't book a free class with these details. It is for a first visit. If you've been " +
          "before, see passes and memberships.",
      );

const underAge = () =>
  refuse(
    "adult",
    "A parent or guardian books for anyone under 18. Contact us and we'll sort it out.",
    "birthDate",
  );

/**
 * `check`, with any refusal of its own about the person said to a visitor as one for a first visit:
 * they are not the person the address is on file for until they show it. A refusal about what they
 * are booking is said as it is.
 */
async function unnamed<T>(
  visitor: boolean,
  check: () => Promise<T>,
  about: (error: OperationError) => boolean = () => true,
): Promise<T> {
  try {
    return await check();
  } catch (error) {
    if (visitor && error instanceof OperationError && about(error)) throw firstVisitOnly(false);
    throw error;
  }
}

/** Refused for what the person already has: this very one, or as many as they may. */
const forWhatTheyHave = (error: OperationError) => {
  const rule = (error.details as { rule?: unknown } | undefined)?.rule;
  return rule === "unique" || (typeof rule === "string" && rule.startsWith("limit_"));
};

/** The words of the question about offers, as the form shows it and the register keeps it. */
export async function offersWords(db: Db): Promise<string> {
  const { orgName } = await loadGeneralSettings(db);
  return `Can ${orgName || "we"} text you about offers and news? You can stop at any time.`;
}

export interface TakeFree {
  object: string;
  id: string;
  name?: string | undefined;
  email?: string | undefined;
  mobile?: string | undefined;
  birthDate?: string | undefined;
  postcode?: string | undefined;
  offers?: boolean | undefined;
}

/**
 * Books a free first one for whoever is asking, in the calling operation's batch: a visitor by what
 * they typed, a signed-in customer as themselves. What is booked is asked for as any caller asks
 * (one they can't see isn't there), and its times, places and ages, and a person's hold and limits,
 * are asked as for a paid booking. Not asked: what they must have first, health answers and what
 * they must agree to. The business chose this one for people who have never been, and they sign
 * once they have a place.
 */
export async function takeFree(ctx: HandlerContext, input: TakeFree): Promise<{ id: string }> {
  const free = await freeFirstOf(ctx.db, input.object);
  const { object, spec } = free;
  const states = object.states;
  const customer = object.customer;
  const waived = object.allowance?.kind === "spender" ? (object.allowance.waived ?? null) : null;
  if (!states || !customer || !waived || !free.on) {
    throw refuse("off", "Free classes aren't on offer just now.");
  }
  const caller = ctx.principal;
  const known = caller.kind === "customer" ? caller.personId : null;
  const host = hostView(ctx);
  const today = await businessDayAt(ctx.db, ctx.now);

  // What they gave, checked before anything is looked up.
  const held = known ? await birthDateOf(ctx.db, known) : null;
  const birthDate = held?.birthDate ?? input.birthDate;
  if (!birthDate) throw new ValidationError("Enter your date of birth", { field: "birthDate" });
  if (birthDate > today || ageOn(birthDate, today, "years") > 120) {
    throw new ValidationError("Check your date of birth", { field: "birthDate" });
  }
  let typed: Typed | null = null;
  if (!known) {
    const name = input.name?.trim();
    const mobile = input.mobile?.trim();
    if (!name) throw new ValidationError("Enter your name", { field: "name" });
    if (!mobile || mobile.replace(/\D/g, "").length < 8) {
      throw new ValidationError("Enter your mobile number", { field: "mobile" });
    }
    if (!input.email?.trim()) throw new ValidationError("Enter your email", { field: "email" });
    typed = { name, mobile, email: await usableAddress(ctx, input.email), birthDate };
  }
  if (ageOn(birthDate, today, "years") < ADULT) throw underAge();
  if (free.postcodes !== null) {
    const postcode = input.postcode ? foldPostcode(input.postcode) : "";
    if (!postcode) throw new ValidationError("Enter your postcode", { field: "postcode" });
    if (!free.postcodes.some((one) => foldPostcode(one) === postcode)) {
      throw refuse("locals", "Free classes are for people who live nearby.", "postcode");
    }
  }
  // Seen as who is asking, never as the host: one kept off the website isn't there for a visitor.
  if (!(await buyerSees(ctx, caller, targets(free).of, input.id))) {
    throw refuse("closed", "This one can't be booked. Choose another class.");
  }
  if (!(await freeOnes(ctx.db, free, [input.id])).has(input.id)) {
    throw refuse("none_left", "The free places in this class are taken. Choose another class.");
  }

  // Whether they are new.
  const matched = known
    ? [known, ...(await samePeople(ctx.db, known).execute()).map((row) => row.person_id)]
    : await peopleTyped(ctx.db, typed as Typed);
  const codes = typed
    ? await codesOf({ ...typed, emails: [typed.email], mobiles: [typed.mobile] })
    : await codesOfPerson(ctx.db, known as string, birthDate);
  if (await notNew(ctx.db, free, matched, codes, ctx.now)) throw firstVisitOnly(known !== null);

  // Whose it is: the address's Person, or a new one.
  let personId = known;
  let created = false;
  if (typed) {
    const found = await personForAddress(host, typed.email, {
      several: {
        title: "A free class was asked for with an address several people have",
        body: (count, email) => `${count} people have ${email}. Merge them, then book it for them.`,
        dedupeKey: `free_first.several_people:${typed.email}`,
      },
      create: { displayName: typed.name.slice(0, 200), phone: typed.mobile.slice(0, 50) },
    });
    if (!found.personId) throw firstVisitOnly(false);
    personId = found.personId;
    created = found.created;
  }
  const person = personId as string;
  const visitor = typed !== null;
  // Somebody on file is as old as the file says, whatever is typed now.
  const onFile = visitor && !created ? await birthDateOf(ctx.db, person) : held;
  const age = onFile?.birthDate ?? birthDate;
  if (!created && (ageOn(age, today, "years") < ADULT || (await isChild(ctx.db, person)))) {
    throw visitor ? firstVisitOnly(false) : underAge();
  }
  if (created || (known && !held)) {
    await queueSetBirthDate(ctx, host.recordChange, {
      personId: person,
      before: null,
      after: birthDate,
      birthday: null,
      givenBy: "person",
      setBy: null,
    });
  }

  const madeBy = customer.guardians?.madeBy;
  const after: Record<string, unknown> = {
    [customer.field]: person,
    [spec.of]: input.id,
    [states.field]: spec.enter,
    [spec.mark]: true,
    [spec.given]: codes.join(" "),
    [waived]: true,
    ...(madeBy ? { [madeBy]: person } : {}),
  };
  if (!created) {
    await unnamed(visitor, () =>
      enforceHold(ctx, object, null, after, { written: {}, imported: false }),
    );
  }
  await unnamed(visitor, () => assertCreateRules(host, object, after, "customer"), forWhatTheyHave);
  await unnamed(visitor && age !== birthDate, () => assertAge(host, free, after, age));

  const { createRecord } = await import("../operations/record-create.ts");
  const id = await unnamed(
    visitor,
    () =>
      createRecord(host, object, after, {
        by: "host",
        seamSet: new Set(madeBy ? [madeBy] : []),
        ...(created ? { checkReferences: false } : {}),
      }),
    forWhatTheyHave,
  );

  if (typed && input.offers !== undefined) {
    await offersFromForm(ctx, {
      questions: {
        items: [
          {
            kind: "yesNo",
            key: "offers",
            label: await offersWords(ctx.db),
            offers: true,
            required: true,
          },
        ],
      },
      answers: { answers: [{ kind: "yesNo", key: "offers", value: input.offers }] },
      given: { email: typed.email, phone: typed.mobile, name: typed.name },
      submitter: { personId: person, certainty: "address", email: typed.email, created },
      title: "Free class",
      asker: "public",
      child: false,
      spam: false,
    });
  }
  // So they can sign in to see it, sign what they must and cancel it, where sign-up is by invite.
  const inviter = typed ? await creatorFor(ctx.db, typed.email) : null;
  if (typed && inviter) {
    ctx.write((await inviteCustomerStatement(ctx.db, typed.email, inviter.id, ctx.now)).statement);
  }
  guard(ctx, free, { id, person, codes, of: input.id });
  return { id };
}

/** Whether they are the age it is for on the day, by the date they gave. */
async function assertAge(
  host: HandlerContext,
  free: FreeFirst,
  after: Record<string, unknown>,
  birthDate: string,
) {
  const spec = free.object.agesOf;
  if (!spec) return;
  const { kind } = targets(free);
  const reader = pathReader(host, free.object, after);
  const read = async (path: string | undefined) => {
    const value = path ? await reader.read(path) : null;
    return typeof value === "string" && (value as unknown) !== UNREADABLE ? value : null;
  };
  const kindId = await read(free.spec.kind);
  if (!kindId) return;
  const { title, own } = await agesOfRecord(
    host.db,
    kind,
    kindId,
    await locationOfRecord(host, free.object, after),
  );
  const force = agesInForce(own, (await loadAgeSettings(host.db)).joinFrom);
  if (!force) return;
  const at = (await read(spec.on)) ?? host.now;
  const zone = (await read(spec.zone)) ?? (await loadGeneralSettings(host.db)).timezone;
  if (withinAges(force.range, ageOn(birthDate, localParts(at, zone).date, force.range.in))) return;
  throw refuse("ages", `${title} is for ${ageWords(force.range)}. Choose another class.`);
}

/** Counted again as the batch commits, one free one at a time: the person's, then the class's. */
function guard(
  ctx: HandlerContext,
  free: FreeFirst,
  { id, person, codes, of }: { id: string; person: string; codes: readonly string[]; of: string },
) {
  if (ctx.simulation) return;
  const { object, spec } = free;
  const on = columnIn(object, spec.of);
  const counted = (most: number, more: RawBuilder<unknown>) =>
    sql`INSERT INTO core_limit_guard (object_type, record_id, rule, most, others)
      SELECT ${object.name}, ${id}, 'at_once', CAST(${most} AS bigint), count(*)
      ${had(free, sql`f.id <> ${id} AND ${more}`)}`.compile(ctx.db);
  ctx.write(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`free_first:${object.name}`}, 0))`.compile(
      ctx.db,
    ),
    counted(1, theirs(free, sql`SELECT s.person_id FROM core_same_people(${person}) s`, codes)),
    ...(free.most === null ? [] : [counted(free.most, sql`f.${sql.ref(on)} = ${of}`)]),
  );
}
