// Needs, checked wherever someone books or buys (stage 157, ADRs 2170 and 2171), at the ages' two
// seams (ages/enforce.ts) and right after them, so the web, an app, the desk, a waitlist, a repeat,
// a pack's tool and an AI get one answer:
//
// - `enforceNeedsEntry`: a record that declares `agesOf` (a booking), when what it is for declares
//   `needs`;
// - `enforceNeedsPurchase`: something that declares `needs` being bought (a plan, a pass type), for
//   the person who will hold it.
//
// A level or a skill is read as it is now: marked done, it opens within the same moment. An age in
// a need ("under 17") counts on the day of the class, as the ages do. A need that asks for nothing
// of a pack that is here is never asked, and then nobody's level or date of birth is read.
//
// A refusal is `invalid_input` with the rule `needs`, what is needed, and where they get it. Where
// someone is now ("Leo is at Yellow belt.") is said only to a caller who may read the record that
// says so. A need for people under an age, of someone who does not have it and has no date of
// birth, is refused with `birth_date_needed`, as ages are.
import { NEEDS_RULE, type Needs, needsList, needsWords } from "@composable-os/sdk";
import { ageOn } from "../ages/dates.ts";
import { dayOfEntry, isSelf, savedName, targetOf } from "../ages/enforce.ts";
import { birthDateOf, businessDayAt } from "../ages/store.ts";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { entryAsked, idIn } from "../records/entry-asked.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { wasHereBefore } from "../who-can/facts.ts";
import {
  answerItem,
  askedItems,
  enough,
  itemName,
  mayRead,
  type NeedAnswer,
  type NeedFacts,
  type NeedFrom,
  needFacts,
  needsAskedOf,
  whereFrom,
} from "./facts.ts";

/** What stands in the way of one person, in words. */
export interface NeedRefusal {
  rule: typeof NEEDS_RULE | "birth_date_needed";
  message: string;
  from: NeedFrom[];
}

/** What something needs, as it stands on its own; null when it asks for nothing here. */
export function neededWords(facts: NeedFacts, needs: Needs): string | null {
  const names = askedItems(needs).flatMap((item) => itemName(facts, item) ?? []);
  return names.length ? needsWords(needs, names) : null;
}

/** "Reformer needs Reformer Intro first.", from the things somebody is missing. */
function sentence(title: string, needs: Needs, missing: readonly NeedAnswer[]): string {
  const names = missing.flatMap((answer) => answer.name ?? []);
  if (!names.length) return `${title} needs something that is no longer set up.`;
  const list = needsList(names, needs.match);
  if (needs.under !== null) return `Under ${needs.under}, ${title} needs ${list} first.`;
  const range = missing.length === 1 && missing[0]?.item.upTo;
  return range ? `${title} is for ${list}.` : `${title} needs ${list} first.`;
}

interface Who {
  personId: string | null;
  /** Null for a visitor, or a walk-in not saved yet. */
  name: string | null;
  self: boolean;
}

/** What the caller is told about one person who does not have what is needed; null when they do. */
export async function refusalFor(
  ctx: HandlerContext,
  facts: NeedFacts,
  asked: {
    title: string;
    needs: Needs;
    who: Who;
    /** Their age on the day it counts; null when no date of birth is held. Read only when needed. */
    age: () => Promise<number | null>;
    past?: ReadonlySet<string>;
    /** The words are for the person, whoever asks: a tablet, staff at a door. */
    toThem?: boolean;
  },
): Promise<NeedRefusal | null> {
  const { needs, title, who, past } = asked;
  const answers = askedItems(needs).map((item) => answerItem(facts, item, who.personId));
  if (enough(needs, answers) || past?.has(NEEDS_RULE)) return null;
  // Whoever was here before the day it was asked from is known already (ADR 2473).
  if (needs.since && who.personId) {
    if (await wasHereBefore(ctx.db, who.personId, needs.since, ctx.now)) return null;
  }
  const caller = callerOf(ctx);
  const staff = caller.kind === "staff" && !asked.toThem;
  const missing = answers.filter((answer) => answer.why !== "has");
  const says = sentence(title, needs, missing);
  if (needs.under !== null && who.personId) {
    const age = await asked.age();
    if (age === null) {
      if (past?.has("birth_date_needed")) return null;
      const add = who.name
        ? staff
          ? `${who.name} has no date of birth.`
          : `Add ${who.self ? "your date of birth" : `a date of birth for ${who.name}`} to carry on.`
        : "We don't have their date of birth: add them as a person first, or go ahead anyway.";
      return {
        rule: "birth_date_needed",
        message: staff && who.name ? `${add} ${says}` : `${says} ${add}`,
        from: [],
      };
    }
    if (age >= needs.under) return null;
  }
  if (!who.personId) {
    return {
      rule: NEEDS_RULE,
      message: `${says} ${
        caller.kind === "public"
          ? "Sign in to carry on: we look up what you have."
          : "That address belongs to more than one person: merge them first."
      }`,
      from: [],
    };
  }
  const from = await whereFrom(ctx.db, { principal: caller }, missing);
  const stands: string[] = [];
  for (const answer of missing) {
    const said = answer.at ?? answer.ran;
    if (!who.name || !said) continue;
    if (!(await mayRead(ctx.db, { principal: caller }, said.by, said.recordId))) continue;
    if (answer.at) {
      stands.push(`${who.self ? "You are" : `${who.name} is`} at ${answer.at.title}.`);
    } else stands.push(`${who.self ? "Your" : `${who.name}'s`} ${answer.name} has run out.`);
  }
  const first = from[0];
  const open = missing.some((answer) => answer.why !== "above" && answer.why !== "gone");
  const how = first
    ? staff
      ? `They get it in ${first.title}.`
      : `Book ${first.title} to get it.`
    : staff
      ? null
      : open
        ? "Ask us how to get it."
        : "Ask us if you're not sure.";
  return {
    rule: NEEDS_RULE,
    message: [says, ...new Set(stands), ...(how ? [how] : [])].join(" "),
    from,
  };
}

/** Refuses one person what they do not have the levels or skills for. */
async function judge(
  ctx: HandlerContext,
  asked: {
    title: string;
    needs: Needs;
    personId: string | null;
    past: ReadonlySet<string>;
    day: () => Promise<string>;
  },
): Promise<void> {
  const { needs, title, personId, past } = asked;
  if (!askedItems(needs).length) return;
  const today = await businessDayAt(ctx.db, ctx.now);
  const facts = await needFacts(ctx.db, [needs], personId ? [personId] : [], today);
  const who: Who = {
    personId,
    name: personId ? await savedName(ctx.db, personId) : null,
    self: personId ? isSelf(ctx, personId) : false,
  };
  const refusal = await refusalFor(ctx, facts, {
    title,
    needs,
    who,
    past,
    age: async () => {
      const held = personId ? await birthDateOf(ctx.db, personId) : null;
      return held ? ageOn(held.birthDate, await asked.day()) : null;
    },
  });
  if (!refusal) return;
  throw new ValidationError(refusal.message, {
    rule: refusal.rule,
    ...who,
    signIn: !personId && callerOf(ctx).kind === "public",
    title,
    words: neededWords(facts, needs) ?? "",
    from: refusal.rule === NEEDS_RULE ? refusal.from : null,
  });
}

/** Checks a record that declares `agesOf` against what it is for, at the moments ages are. */
export async function enforceNeedsEntry(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  options: { written: Record<string, unknown>; imported?: boolean },
): Promise<void> {
  const spec = object.agesOf;
  const target = spec ? targetOf(object, spec.of) : null;
  if (!spec || !target?.needs) return;
  const { asked, past } = entryAsked(ctx, object, before, after, by, options);
  if (!asked) return;
  const id = await pathReader(ctx, object, after).read(spec.of);
  const targetId = id === UNREADABLE ? null : idIn(id);
  if (!targetId) return;
  for (const found of (await needsAskedOf(ctx.db, target, [targetId])).get(targetId) ?? []) {
    await judge(ctx, {
      ...found,
      personId: idIn(after[spec.person]),
      past,
      day: () => dayOfEntry(ctx, object, after),
    });
  }
}

/** Checks what is being bought, for the person who will hold it: a plan started, a pass bought. */
export async function enforceNeedsPurchase(
  ctx: HandlerContext,
  items: readonly { object: string; id: string }[],
  participantId: string | null,
  past: readonly string[] = [],
): Promise<void> {
  for (const name of new Set(items.map((item) => item.object))) {
    const object = getObject(name);
    if (!object?.needs) continue;
    const ids = items.filter((item) => item.object === name).map((item) => item.id);
    // What two ticket types of one event both ask is asked once.
    const asked = new Map(
      [...(await needsAskedOf(ctx.db, object, ids)).values()]
        .flat()
        .map((one) => [JSON.stringify(one), one]),
    );
    for (const one of asked.values()) {
      await judge(ctx, {
        ...one,
        personId: participantId,
        past: new Set(past),
        day: () => businessDayAt(ctx.db, ctx.now),
      });
    }
  }
}
