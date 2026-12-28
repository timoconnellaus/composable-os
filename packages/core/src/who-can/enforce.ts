// Who can have it, checked wherever someone buys (stage 170, ADR 2300). One question for an offer,
// a plan, a price, a pass and an event: is this person one of the people it is for? The host asks
// beside the ages (ages/enforce.ts), at the same three seams, so the web, an app, the desk and an
// AI get one answer:
//
// - an order, for each line's record; a plan started; a plan changed to. For a plan, its price too.
// - an offer asks it when it is weighed (discounts/deal.ts), and simply does not apply.
//
// It is asked about the person who will hold it, never who pays. Nothing ticked: nobody is asked
// anything. A refusal is `invalid_input` with the rule `who_can`, and `needs` says what would open
// it: sign in, add a photo of a card, wait for it to be checked, or give a postcode. With null, it
// is for other people, and the screen shows what fits. Staff may let one person past (ADR 2041).
import type { CoreDatabase } from "@composable-os/db";
import {
  foldPostcode,
  postcodesIn,
  WHO_CAN,
  WHO_RULE,
  type WhoCan,
  type WhoNeeds,
  whoWords,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { targetOf } from "../ages/enforce.ts";
import { ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { entryAsked, idIn } from "../records/entry-asked.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { pathReader } from "../records/windows.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { monthsBefore, PersonFacts } from "./facts.ts";

type Db = Kysely<CoreDatabase>;

/** The rule staff may let someone past, as an operation's `letPast` takes it. */
export const WHO_RULES = [WHO_RULE] as const;

/** Who one record is for, as stored. */
export interface WhoCanValues {
  title: string;
  who: WhoCan[];
  away: number | null;
  postcodes: string[];
  proofs: string[];
  plans: string[];
}

/** A stored list: a JSON array as text or as read, or one value. */
export function listIn(value: unknown): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.startsWith("[")) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [String(value)];
}

/** Who a record is for, from its values by field name; `who` empty: anyone. */
export function whoCanIn(
  object: ObjectDefinition,
  values: Readonly<Record<string, unknown>>,
): WhoCanValues {
  const spec = object.whoCan;
  const title = object.titleField ? values[object.titleField] : null;
  const away = spec ? Number(values[spec.away] ?? Number.NaN) : Number.NaN;
  return {
    title: typeof title === "string" && title.trim() ? title.trim() : object.label,
    who: spec
      ? listIn(values[spec.who]).filter((v): v is WhoCan =>
          (WHO_CAN as readonly string[]).includes(v),
        )
      : [],
    away: Number.isInteger(away) && away > 0 ? away : null,
    postcodes: spec ? postcodesIn(values[spec.postcodes] as string | null) : [],
    proofs: spec ? listIn(values[spec.proofs]) : [],
    plans: spec?.plans ? listIn(values[spec.plans]) : [],
  };
}

/** Who records are for, read as the host: what they say is what the business published. */
export async function whoCanOfRecords(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, WhoCanValues>> {
  if (!object.whoCan || !ids.length) return new Map();
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where("id", "in", [...new Set(ids)])
    .execute()) as Record<string, unknown>[];
  return new Map(
    rows.map((row) => {
      const values: Record<string, unknown> = {};
      for (const field of object.fields) {
        const column = viewColumnOf(field);
        if (column && Object.hasOwn(row, column)) values[field.name] = row[column];
      }
      return [String(row.id), whoCanIn(object, values)];
    }),
  );
}

/** Why it is theirs, one of the ticked ones in each half; or what would make it so. */
export type WhoAnswer =
  | { fits: true; by: WhoCan[]; proofs: string[] }
  | { fits: false; needs: WhoNeeds | null };

/**
 * Whether someone is one of the people `values` is for. `by` is every ticked one that is true of
 * them, so whoever keeps a standing price knows what it stands on. Null facts: a visitor.
 */
export async function whoFits(values: WhoCanValues, facts: PersonFacts | null): Promise<WhoAnswer> {
  const { who } = values;
  if (!who.length) return { fits: true, by: [], proofs: [] };
  if (!facts) return { fits: false, needs: "sign_in" };
  const by: WhoCan[] = [];
  let proofs: string[] = [];
  let needs: WhoNeeds | null = null;

  const history = who.filter((w) => w === "new" || w === "returning");
  if (history.length) {
    const past = await facts.past();
    if (who.includes("new") && !past.ever) by.push("new");
    if (
      who.includes("returning") &&
      past.ever &&
      !past.here &&
      past.last !== null &&
      past.last <= monthsBefore(facts.now, values.away ?? 1)
    ) {
      by.push("returning");
    }
    // Somebody whose past is wrong for it: nothing they do now opens it.
    if (!by.length) return { fits: false, needs: null };
  }

  const are = who.length - history.length;
  if (are) {
    const before = by.length;
    if (who.includes("families") && (await facts.family())) by.push("families");
    if (who.includes("members")) {
      const on = await facts.plans();
      if (values.plans.length ? values.plans.some((plan) => on.has(plan)) : on.size > 0) {
        by.push("members");
      }
    }
    if (who.includes("locals")) {
      const postcode = await facts.postcode();
      if (postcode === null) needs = "postcode";
      else if (values.postcodes.map(foldPostcode).includes(postcode)) by.push("locals");
    }
    if (who.includes("proof")) {
      const held = [...(await facts.proofs()).keys()];
      proofs = held.filter((kind) => !values.proofs.length || values.proofs.includes(kind));
      if (proofs.length) by.push("proof");
      else {
        const sent = [...(await facts.waiting())];
        needs = sent.some((kind) => !values.proofs.length || values.proofs.includes(kind))
          ? "proof_waiting"
          : "proof";
      }
    }
    if (by.length === before) return { fits: false, needs };
  }
  return { fits: true, by, proofs };
}

/** The names behind the ids rules mention, and the kinds of proof taken now. */
export interface WhoNames {
  proofs: Map<string, string>;
  /** What "any kind" is: read only when a rule takes any. */
  taken: { id: string; name: string }[];
  plans: Map<string, string>;
}

/** The names behind the ids a rule mentions, for its sentence. */
export async function whoNames(db: Db, all: readonly WhoCanValues[]): Promise<WhoNames> {
  const proofIds = [...new Set(all.flatMap((v) => (v.who.includes("proof") ? v.proofs : [])))];
  const planIds = [...new Set(all.flatMap((v) => (v.who.includes("members") ? v.plans : [])))];
  const proofs = proofIds.length
    ? await db
        .selectFrom("core_proof_kind")
        .select(["id", "name"])
        .where("id", "in", proofIds)
        .execute()
    : [];
  const taken = all.some((v) => v.who.includes("proof") && !v.proofs.length)
    ? await db
        .selectFrom("core_proof_kind")
        .select(["id", "name"])
        .where("state", "=", "open")
        .orderBy("name")
        .limit(200)
        .execute()
    : [];
  const plans = new Map<string, string>();
  if (planIds.length) {
    for (const object of planObjects()) {
      const found = await titlesOf(db, object, planIds);
      for (const [id, title] of found) plans.set(id, title);
    }
  }
  return { proofs: new Map(proofs.map((row) => [row.id, row.name])), taken, plans };
}

/** The kinds of proof that would open a record: the ones it names, or any the business takes. */
export function proofsTaken(values: WhoCanValues, names: WhoNames): { id: string; name: string }[] {
  if (!values.who.includes("proof")) return [];
  if (!values.proofs.length) return names.taken;
  return values.proofs.flatMap((id) => {
    const name = names.proofs.get(id);
    return name ? [{ id, name }] : [];
  });
}

/** The plan objects any `whoCan` points at. */
function planObjects(): ObjectDefinition[] {
  const names = new Set<string>();
  for (const object of listWhoCan()) {
    const plans = object.fields.find((f) => f.name === object.whoCan?.plans)?.options?.to;
    if (plans) names.add(plans);
  }
  return [...names].flatMap((name) => getObject(name) ?? []);
}

const listWhoCan = () => listObjects().filter((object) => object.whoCan);

async function titlesOf(db: Db, object: ObjectDefinition, ids: readonly string[]) {
  const field = object.fields.find((f) => f.name === object.titleField);
  const column = field ? viewColumnOf(field) : null;
  if (!column) return new Map<string, string>();
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .select(["id", `${column} as title`])
    .where("id", "in", [...ids])
    .execute()) as { id: string; title: string | null }[];
  return new Map(rows.map((row) => [row.id, row.title ?? object.label]));
}

/** Who a record is for in words, after "for"; null: anyone. */
export function wordsOf(
  values: WhoCanValues,
  names: Pick<WhoNames, "proofs" | "plans">,
): string | null {
  const known = (ids: readonly string[], from: Map<string, string>) =>
    ids.flatMap((id) => from.get(id) ?? []);
  return whoWords({
    who: values.who,
    away: values.away,
    proofs: known(values.proofs, names.proofs),
    plans: known(values.plans, names.plans),
  });
}

/**
 * Refuses something being bought by, or for, someone it is not for. `past`: the rules a person on
 * the staff let them past.
 */
export async function enforceWhoPurchase(
  ctx: HandlerContext,
  items: readonly { object: string; id: string }[],
  participantId: string | null,
  past: readonly string[] = [],
): Promise<void> {
  if (past.includes(WHO_RULE)) return;
  const facts = participantId ? new PersonFacts(ctx.db, participantId, ctx.now) : null;
  const byObject = new Map<string, string[]>();
  for (const item of items) {
    byObject.set(item.object, [...(byObject.get(item.object) ?? []), item.id]);
  }
  for (const [name, ids] of byObject) {
    const object = getObject(name);
    if (!object?.whoCan) continue;
    for (const values of (await whoCanOfRecords(ctx.db, object, ids)).values()) {
      const answer = await whoFits(values, facts);
      if (!answer.fits) await refuse(ctx, values, participantId, answer.needs);
    }
  }
}

/**
 * Refuses a record that declares `agesOf` with `who` for someone its target is not for, at the
 * moments ages are asked (ADR 2442): a free place in a challenge, which no order asks about.
 */
export async function enforceWhoEntry(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  options: { written: Record<string, unknown>; imported?: boolean },
): Promise<void> {
  const spec = object.agesOf;
  if (!spec?.who) return;
  const { asked, past } = entryAsked(ctx, object, before, after, by, options);
  const target = targetOf(object, spec.of);
  const id = asked && target ? await pathReader(ctx, object, after).read(spec.of) : null;
  if (!target || typeof id !== "string" || !id) return;
  await enforceWhoPurchase(ctx, [{ object: target.name, id }], idIn(after[spec.person]), [...past]);
}

async function refuse(
  ctx: HandlerContext,
  values: WhoCanValues,
  personId: string | null,
  needs: WhoNeeds | null,
): Promise<never> {
  const names = await whoNames(ctx.db, [values]);
  const words = wordsOf(values, names) ?? "other people";
  const caller = callerOf(ctx);
  const self = caller.kind === "customer" && caller.personId === personId;
  const person = personId
    ? await ctx.db
        .selectFrom("core_person")
        .select(["given_name", "display_name"])
        .where("id", "=", personId)
        .executeTakeFirst()
    : undefined;
  const name = person ? person.given_name?.trim() || person.display_name : null;
  const forWhom = `${values.title} is for ${words}.`;
  const theirs = self ? "your" : name ? `${name}'s` : "their";
  const next = {
    sign_in:
      caller.kind === "public"
        ? "Sign in to carry on."
        : "That address belongs to more than one person: merge them first.",
    proof: self ? "Ask us to check your card to carry on." : `Add ${theirs} proof to carry on.`,
    proof_waiting: `We are still checking ${theirs} card.`,
    postcode: self ? "Add your postcode to carry on." : `Add ${theirs} postcode to carry on.`,
    none: self
      ? "Have a look at what else fits you."
      : "Choose something else, or go ahead anyway.",
  }[needs ?? "none"];
  throw new ValidationError(`${forWhom} ${next}`, {
    rule: WHO_RULE,
    personId,
    name,
    self,
    title: values.title,
    words,
    needs,
    proofs: needs === "proof" || needs === "proof_waiting" ? proofsTaken(values, names) : [],
  });
}
