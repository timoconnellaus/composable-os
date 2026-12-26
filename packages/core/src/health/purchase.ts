// Health answers and paying (stage 177, ADR 2373). A membership can always be joined and its first
// payment waits; anything paid once and used at once (a class, a pass, a plan paid upfront) is not
// sold to somebody who could not use it, and nothing is charged.
//
// A visitor is judged by what they have just answered and by nothing else: whoever types an address
// must not learn that the person it belongs to is held.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { GuestAcceptance } from "../agreements/enforce.ts";
import { pointsOfObjects } from "../agreements/enforce.ts";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { bookedThing, HELD_RULE } from "../person-stops/enforce.ts";
import { hearsOf } from "../person-stops/hears.ts";
import {
  heldThingWords,
  heldWordsNow,
  holdingThese,
  type PersonMay,
  personMay,
  type StopReason,
} from "../person-stops/may.ts";
import { type HeldThing, loadHealthHolds } from "./checks.ts";
import { loadHealthSettings } from "./settings.ts";
import type { HealthDoes } from "./types.ts";

type Db = Kysely<CoreDatabase>;

const GUEST_WORDS: Record<Exclude<HealthDoes, "tell">, string> = {
  letter: "We need a letter from your doctor before you train.",
  read: "We need to talk to you before you train.",
  days: "You need time off to get better before you train.",
};

/** What a visitor's answers would hold, by what each question does now. */
async function answersHold(
  db: Db,
  acceptances: readonly GuestAcceptance[] | undefined,
): Promise<{ words: string; only: HeldThing[] }[]> {
  const yes = (acceptances ?? []).flatMap((a) =>
    (a.answers ?? []).filter((x) => x.yes).map((x) => ({ version: a.versionId, key: x.key })),
  );
  if (!yes.length || !(await loadHealthSettings(db)).on) return [];
  const rows = await db
    .selectFrom("core_health_question as q")
    .innerJoin("core_agreement_version as v", "v.document_id", "q.document_id")
    .select(["v.id", "q.question_key", "q.does", "q.only_records"])
    .where(
      "v.id",
      "in",
      yes.map((y) => y.version),
    )
    .where("q.does", "!=", "tell")
    .execute();
  const order = ["letter", "read", "days"];
  return rows
    .filter((r) => yes.some((y) => y.version === r.id && y.key === r.question_key))
    .sort((a, b) => order.indexOf(a.does) - order.indexOf(b.does))
    .map((r) => ({
      words: GUEST_WORDS[r.does as Exclude<HealthDoes, "tell">],
      only: jsonColumn<HeldThing[]>(r.only_records),
    }));
}

/** Whether a membership's first payment waits: a health answer holds its holder from everything. */
export async function paymentWaits(
  ctx: Pick<HandlerContext, "db" | "now">,
  joining: {
    guest: boolean;
    personId: string;
    agreements: readonly GuestAcceptance[] | undefined;
  },
): Promise<boolean> {
  if (joining.guest) {
    return (await answersHold(ctx.db, joining.agreements)).some((a) => !a.only.length);
  }
  return (await loadHealthHolds(ctx.db, [joining.personId], ctx.now)).has(joining.personId);
}

/** What a bought line lets someone into: itself, and for a booking the kind of thing it books. */
async function boughtThings(
  ctx: HandlerContext,
  line: { object: string; id: string },
): Promise<HeldThing[]> {
  const object = getObject(line.object);
  const itself = [{ object: line.object, id: line.id }];
  if (!object?.personRules?.what?.length) return itself;
  const record = await ctx.records.get(line.object, line.id).catch(() => null);
  if (!record) return itself;
  return [...itself, ...(await bookedThing(ctx, object, record.values)).what];
}

/**
 * Refuses a purchase its person could not use because of a health answer, before anything is
 * written or charged. Only what lets someone in or train (an object that asks for agreements):
 * a drink or a T-shirt is sold to anyone.
 */
export async function enforceHealthPurchase(
  ctx: HandlerContext,
  lines: readonly { object: string; id: string }[],
  buying: {
    guest: boolean;
    personId: string | null;
    agreements: readonly GuestAcceptance[] | undefined;
    /** What the bought record books, when it is made in this batch and cannot be read. */
    books?: readonly HeldThing[] | undefined;
  },
): Promise<void> {
  const training = lines.filter((l) => pointsOfObjects([l.object]).length > 0);
  if (!training.length) return;
  const everythingBought = async () => [
    ...(await Promise.all(training.map((l) => boughtThings(ctx, l)))).flat(),
    ...(buying.books ?? []),
  ];
  const refuse = (message: string, logged: string | null) =>
    new ValidationError(message, {
      rule: HELD_RULE,
      ...(logged ? { logged: { message: logged, details: { rule: HELD_RULE } } } : {}),
    });
  if (buying.guest) {
    const held = await answersHold(ctx.db, buying.agreements);
    if (!held.length) return;
    const bought = await everythingBought();
    const stops = held.find(
      (h) =>
        !h.only.length ||
        h.only.some((o) => bought.some((b) => b.object === o.object && b.id === o.id)),
    );
    if (stops) {
      throw refuse(
        `${stops.words} Nothing was charged. Get in touch with us, and we'll help.`,
        "They can't buy this for now.",
      );
    }
    return;
  }
  if (!buying.personId) return;
  const may = await personMay(ctx.db, buying.personId, ctx.now);
  const everything = may.reasons.filter((r) => r.private);
  const hears = await hearsOf(ctx, buying.personId);
  if (everything.length) {
    const only: PersonMay = { ...may, reasons: everything };
    throw refuse(
      await heldWordsNow(ctx.db, only, ctx.now, hears),
      await heldWordsNow(ctx.db, only, ctx.now, { why: false }),
    );
  }
  if (!may.some.length) return;
  const bought = await everythingBought();
  const held: StopReason[] = holdingThese(may, bought);
  if (held.length) {
    throw refuse(heldThingWords(held, hears), heldThingWords(held, { why: false }));
  }
}
