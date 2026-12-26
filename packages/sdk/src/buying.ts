// What the seller decides about buying a thing beside its price (stage 183): what members pay (ADR
// 2430), whether one may be free (2431), paying what you like (2432), who each one is for and the most
// a person, a family and a group take (2433), and what giving one up gives back (2434). Parts of the
// `sellable` behaviour: the host asks them in packages/core/src/orders/.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import type { SellableManifest } from "./sellable.ts";
import { resolveFieldPath } from "./states.ts";
import { fieldInPart } from "./who-can.ts";

/**
 * A price for people on a plan (stage 183, ADR 2430). The host reads it wherever the thing is priced,
 * for the person who will hold it, who must be on a live plan at that moment.
 *
 * - `price`: a number or currency field. Empty: no member price. 0: free for members (`mayBeFree`).
 *   For an object with `moves`, whose price is read through a path, a path of the same kind
 *   (`class.classType.memberPrice`).
 * - `plans`: a relation (many) to a plan object, or a path to one. Empty: any plan. It may be a field a
 *   part adds: while the part is off, it is any plan.
 *
 * `memberPriceField` and `memberPlansField` give both fields. A line of something each person holds
 * (`grants`) gives the member price to the ones whose holder is on a plan; a line of anything else is
 * priced whole for the person buying.
 */
export interface MemberPriceSpec {
  price: string;
  plans?: string;
}

/**
 * The buyer says what they pay (stage 183, ADR 2432). The host holds them to it: the amount is taken
 * only while `on` is ticked on the record, never under `least`, and never above the most one may cost.
 *
 * - `on`: a boolean field.
 * - `least`: a number or currency field: the least they may pay. Empty: nothing at all (`mayBeFree`).
 * - `suggested`: a number or currency field: what the screen starts at.
 * - `cause`: a text field, or a path to one: who the money is for. With it, anybody may give something
 *   on top, on a line of its own, and a free one may be had with a gift.
 */
export interface PayWhatYouLikeSpec {
  on: string;
  least?: string;
  suggested?: string;
  cause?: string;
}

/**
 * Who each one is for (stage 183, ADR 2433). A buyer names them: themselves, their children, and
 * other people by name. Each gets their own record, and the host asks the rules about each one.
 *
 * - `of`: the relation to the record the limits count over (a ticket type's event). Left out: the
 *   record itself.
 * - `each`, `family`, `others`: number fields, or paths to them: the most one person may have, the
 *   most one buyer may have for everybody, and the most other people they may bring. Empty: no limit.
 */
export interface PeopleSpec {
  of?: string;
  each?: string;
  family?: string;
  others?: string;
}

/**
 * What giving one up gives back, by how long before (stage 183, ADR 2434). The host works it out from
 * `pullOutNow` (pull-out.ts), which a screen may ask too, so what is shown is what is given.
 *
 * - `at`: a date and time field, or a path to one: when it starts.
 * - `moneyDays`, `moneyPart`: number fields or paths: money back until so many days before, and how
 *   much of it as a percent (empty: all). `moneyDays` empty: never.
 * - `creditHours`, `creditPart`: the same for credit, in hours before.
 *
 * With both empty nobody gives one up by themselves: staff do it, as before.
 */
export interface PullOutSpec {
  at: string;
  moneyDays: string;
  moneyPart?: string;
  creditHours: string;
  creditPart?: string;
}

/** The field a thing's member price is in, spread into its object's `fields` (ADR 2430). */
export function memberPriceField() {
  return {
    memberPrice: {
      type: "currency",
      label: "Price for people on a plan",
      min: 0,
      description: "What someone on a plan pays. 0 is free for them. Empty: the same price.",
    },
  } as const satisfies Record<string, FieldSpec>;
}

/**
 * The plans the member price is for, for the part of a pack that needs the pack whose plans they are
 * (ADR 1130), as `whoPlansField` is.
 */
export function memberPlansField<const P extends string>(plans: P) {
  return {
    memberPlans: {
      type: "relation",
      label: "Which plans get it",
      to: plans,
      many: true,
      description: "For the price for people on a plan. Empty: any plan.",
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with both fields. */
export const MEMBER_PRICE: MemberPriceSpec = { price: "memberPrice", plans: "memberPlans" };

const fieldName = z.string().min(1).max(40);
/** A field, or `<relation>.<field>` through up to two relations. */
const fieldPath = z.string().min(1).max(130);

/** The keys of `sellable` these rules are. */
export const buyingManifestShape = {
  memberPrice: z.object({ price: fieldPath, plans: fieldPath.optional() }).strict().optional(),
  mayBeFree: z.union([z.literal(true), z.literal("members")]).optional(),
  payWhatYouLike: z
    .object({
      on: fieldName,
      least: fieldName.optional(),
      suggested: fieldName.optional(),
      cause: fieldPath.optional(),
    })
    .strict()
    .optional(),
  people: z
    .object({
      of: fieldName.optional(),
      each: fieldPath.optional(),
      family: fieldPath.optional(),
      others: fieldPath.optional(),
    })
    .strict()
    .optional(),
  pullOut: z
    .object({
      at: fieldPath,
      moneyDays: fieldPath,
      moneyPart: fieldPath.optional(),
      creditHours: fieldPath,
      creditPart: fieldPath.optional(),
    })
    .strict()
    .optional(),
};

const NUMERIC = new Set(["number", "currency"]);
const TEXT = new Set(["text"]);

/**
 * Checks the rules of a price for members, of what may be free, of paying what you like, of who each
 * one is for and of giving one up (stage 183, ADRs 2430 to 2434): every field and path is there and of
 * the right kind, and each rule sits only where the host asks it.
 */
export function checkBuyingRules(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const sellable = object.sellable as SellableManifest;
  const { memberPrice, payWhatYouLike, people, pullOut } = sellable;
  const at = (key: string, local: string | undefined, types: Set<string>, what: string) => {
    if (local === undefined) return;
    const found = resolveFieldPath(m, object, local);
    if (!found || found.many || !types.has(found.type)) {
      contract(
        `${path}.${key}`,
        `"${local}" must be a ${what} field of ${name}, or <relation>.<field> through up to two relations, every field on the way declared by this extension`,
      );
    }
  };
  const own = (key: string, local: string) => {
    if (local.includes(".")) contract(`${path}.${key}`, `"${local}" must be a field of ${name}`);
  };
  const DATETIME = new Set(["datetime"]);
  if (sellable.recurring || sellable.delivery) {
    for (const key of [
      "memberPrice",
      "mayBeFree",
      "payWhatYouLike",
      "people",
      "pullOut",
    ] as const) {
      if (sellable[key] !== undefined) {
        const what = sellable.recurring ? "A plan" : "A delivery option";
        contract(`${path}.${key}`, `${what} has no ${key}`);
      }
    }
  }
  if (memberPrice) {
    at("memberPrice.price", memberPrice.price, NUMERIC, "currency or number");
    if (!sellable.moves) {
      own("memberPrice.price", memberPrice.price);
      if (memberPrice.plans) own("memberPrice.plans", memberPrice.plans);
    }
    if (memberPrice.plans !== undefined) {
      // The field may be one a part adds, on the object itself or at the end of the path.
      const steps = memberPrice.plans.split(".");
      const last = steps.pop() as string;
      const before = steps.length ? resolveFieldPath(m, object, steps.join(".")) : undefined;
      const holder = steps.length ? before?.to?.split(".").at(-1) : name;
      const holding = holder && Object.hasOwn(m.objects, holder) ? m.objects[holder] : undefined;
      const field =
        holding && holder && Object.hasOwn(holding.fields, last)
          ? holding.fields[last]
          : holder
            ? fieldInPart(m, holder, last)
            : undefined;
      if (field?.type !== "relation" || !field.many) {
        contract(
          `${path}.memberPrice.plans`,
          `"${memberPrice.plans}" must be a relation field (many) to a plan object`,
        );
      }
    }
    if (sellable.moves?.tool?.price) {
      contract(
        `${path}.memberPrice`,
        "The tool says this price: it works out what a plan makes of it too",
      );
    }
  }
  if (sellable.mayBeFree === "members" && !memberPrice) {
    contract(
      `${path}.mayBeFree`,
      "This is about the price for people on a plan: declare memberPrice",
    );
  }
  if (payWhatYouLike) {
    at("payWhatYouLike.on", payWhatYouLike.on, new Set(["boolean"]), "boolean");
    at("payWhatYouLike.least", payWhatYouLike.least, NUMERIC, "currency or number");
    at("payWhatYouLike.suggested", payWhatYouLike.suggested, NUMERIC, "currency or number");
    at("payWhatYouLike.cause", payWhatYouLike.cause, TEXT, "text");
    if (sellable.moves) {
      contract(`${path}.payWhatYouLike`, "A record bought with moves has the host's price");
    }
  }
  if (people) {
    if (!sellable.grants || !Object.values(sellable.grants.set).includes("order.person")) {
      contract(
        `${path}.people`,
        "Each one is somebody's own: grants must set a field from order.person",
      );
    }
    if (people.of !== undefined) {
      const of = Object.hasOwn(object.fields, people.of) ? object.fields[people.of] : undefined;
      if (of?.type !== "relation" || of.many) {
        contract(`${path}.people.of`, `"${people.of}" must be a relation of ${name} to one record`);
      }
    }
    for (const key of ["each", "family", "others"] as const) {
      at(`people.${key}`, people[key], new Set(["number"]), "number");
    }
  }
  if (pullOut) {
    if (!sellable.grants) {
      contract(`${path}.pullOut`, "Giving one up voids what was granted: declare grants");
    }
    at("pullOut.at", pullOut.at, DATETIME, "date and time");
    for (const key of ["moneyDays", "moneyPart", "creditHours", "creditPart"] as const) {
      at(`pullOut.${key}`, pullOut[key], new Set(["number"]), "number");
    }
  }
}
