// Who something is for (stage 170, ADRs 2300 to 2302), as every screen that sells it says it: the
// host's refusal of someone it is not for and what would open it, the choices staff tick, a
// member's own proof in words, and an offer's price beside the usual one. Who gets what, and what
// is charged, is the host's; this only reads its answers.
import { everyWords, formatDay, formatMinor, type PaidEvery } from "@composable-os/sdk/display";
import {
  WHO_AWAY_MAX,
  WHO_CAN,
  WHO_CAN_LABELS,
  WHO_NEEDS,
  WHO_RULE,
  type WhoCan,
  type WhoNeeds,
  whoWords,
} from "@composable-os/sdk/who-words";
import { hostDetails } from "./errors.ts";

export { WHO_CAN, WHO_CAN_LABELS, type WhoCan, type WhoNeeds };

export interface WhoRefusal {
  rule: typeof WHO_RULE;
  /** The host's sentence: "Student is for people with proof (Student). Ask us to check…" */
  message: string;
  /** Who it is about; null for a visitor, who signs in first. */
  personId: string | null;
  name: string | null;
  /** They are the one asking. */
  self: boolean;
  /** What it is: the offer, the plan, the pass. */
  title: string;
  /** Who it is for, after "for": "new people". */
  words: string;
  /** What would open it; null: nothing, it is for other people. */
  needs: WhoNeeds | null;
  /** The kinds of proof it takes. */
  proofs: { id: string; name: string }[];
}

const said = (value: unknown): string | null => (typeof value === "string" ? value : null);
const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

/**
 * Reads an error from a call that buys, books or joins, or a pack tool's own answer
 * (`{ result: "refused", reason, message, who }`): the refusal of someone it is not for, or null
 * when it is something else.
 */
export function whoRefusal(from: unknown): WhoRefusal | null {
  const answer = object(from);
  const inside = object(answer?.who);
  const details = inside ?? hostDetails(from);
  const rule = inside ? answer?.reason : details?.rule;
  if (!details || rule !== WHO_RULE) return null;
  return {
    rule: WHO_RULE,
    message: said(answer?.message) ?? "",
    personId: said(details.personId),
    name: said(details.name),
    self: details.self === true,
    title: said(details.title) ?? "",
    words: said(details.words) ?? "",
    needs: WHO_NEEDS.find((need) => need === details.needs) ?? null,
    proofs: Array.isArray(details.proofs)
      ? details.proofs.flatMap((one) => {
          const [id, name] = [said(object(one)?.id), said(object(one)?.name)];
          return id && name ? [{ id, name }] : [];
        })
      : [],
  };
}

/** Whether the person can open it here themselves: send their proof, or give their postcode. */
export function asksWho(
  refusal: WhoRefusal | null,
): refusal is WhoRefusal & { personId: string; needs: "proof" | "proof_waiting" | "postcode" } {
  return (
    refusal !== null &&
    refusal.personId !== null &&
    (refusal.needs === "proof" || refusal.needs === "proof_waiting" || refusal.needs === "postcode")
  );
}

// --- What a member may have ----------------------------------------------------------------------

/** Who a thing on sale is for and whether that is the person asked about, as a tool answers it. */
export interface WhoAnswer {
  words: string | null;
  fits: boolean;
  needs: WhoNeeds | null;
  proofs: { id: string; name: string }[];
}

/** Whether to show it at all: what is for other people is left out, what they can open is not. */
export const showsWho = (who: WhoAnswer): boolean => who.fits || who.needs !== null;

/** Who it is for, as it stands beside a price: "For people with proof (Student)". */
export const forWords = (who: Pick<WhoAnswer, "words">): string | null =>
  who.words === null ? null : `For ${who.words}`;

/** What the button of something not open to them yet says. */
export function openWords(needs: WhoNeeds | null): string | null {
  switch (needs) {
    case "sign_in":
      return "Sign in to see if it's yours";
    case "proof":
      return "Show us your card";
    case "proof_waiting":
      return "We're checking your card";
    case "postcode":
      return "Add your postcode";
    default:
      return null;
  }
}

// --- Proof ---------------------------------------------------------------------------------------

/** One kind of proof and where someone's own is with it (`me.proof.list`). */
export interface OwnProof {
  kindId: string;
  name: string;
  ask: string | null;
  state: "none" | "waiting" | "approved" | "refused" | "ended";
  goodUntil: string | null;
  words: string | null;
  checking: boolean;
}

/** Where someone's proof is, in words: "Student price until 31 Dec 2027". */
export function ownProofWords(proof: OwnProof): string {
  switch (proof.state) {
    case "approved":
      return `${proof.name} price until ${formatDay(proof.goodUntil)}`;
    case "waiting":
      return "We'll check it today";
    case "refused":
      return proof.words ?? "We could not accept this one. Show us your card at the desk.";
    case "ended":
      return `Ended${proof.goodUntil ? ` ${formatDay(proof.goodUntil)}` : ""}`;
    case "none":
      return proof.ask ?? "Show us your card at the desk";
  }
}

/** The hooks a "who can have it" step calls, as the client of the pack that asks has them. */
export interface WhoHooks {
  useSendProof(): {
    mutateAsync(input: { kindId: string; personId?: string | undefined }): Promise<unknown>;
  };
  useGivePostcode(): {
    mutateAsync(input: { postcode: string; personId?: string | undefined }): Promise<unknown>;
    reset?: () => void;
  };
}

/** What to say when proof or a postcode was not taken: the host's sentence, or that it did not go. */
export function whoErrorWords(error: unknown): string {
  const given = object(error);
  if (
    given?.code === "invalid_input" ||
    given?.code === "forbidden" ||
    given?.code === "conflict"
  ) {
    return said(given.message) ?? "Check it and try again.";
  }
  return "We could not save that just now. Check your connection and try again.";
}

// --- What an offer makes of a price ----------------------------------------------------------------

/** An offer on something on sale, as a tool answers it: amounts in the minor unit. */
export interface OfferAnswer {
  title: string;
  usual: number;
  amount: number;
  /** Of a plan's first payments, then the usual price; null: every one, or a thing paid once. */
  payments: number | null;
  gift: string | null;
}

/** An amount as an offer says it, always with its cents: "$14.00". */
const price = (minor: number, currency: string | null | undefined) => formatMinor(minor, currency);

/**
 * What an offer's price is and what follows it, never one without the other: "$14.00 every
 * 2 weeks for 2 payments, then $50.00". `every` null: something paid once.
 */
export function offerPriceWords(
  offer: OfferAnswer,
  every: PaidEvery | null,
  currency: string | null | undefined,
): string {
  const now = price(offer.amount, currency);
  if (!every) return now;
  const often = everyWords(every);
  if (offer.payments === null) return `${now} ${often}`;
  const [first, after] = [offer.payments, price(offer.usual, currency)];
  return first === 1
    ? `${now} for the first payment, then ${after} ${often}`
    : `${now} ${often} for ${first} payments, then ${after}`;
}

/** The same with its last day, once a start day is known: "$14.00 every 2 weeks until 23 Mar, …" */
export function offerUntilWords(
  offer: Pick<OfferAnswer, "amount" | "usual">,
  every: PaidEvery,
  until: string,
  currency: string | null | undefined,
): string {
  return `${price(offer.amount, currency)} ${everyWords(every)} until ${formatDay(until)}, then ${price(offer.usual, currency)}`;
}

// --- What staff tick -------------------------------------------------------------------------------

/** Who an offer, a plan, a price or a pass is for, while staff pick it. */
export interface WhoPick {
  whoCan: WhoCan[];
  /** Months away, for coming back. Empty: 1. */
  whoAway: string;
  /** As typed: 2261, 2260. */
  whoPostcodes: string;
  whoProofs: string[];
  whoPlans: string[];
}

export const anyone = (): WhoPick => ({
  whoCan: [],
  whoAway: "",
  whoPostcodes: "",
  whoProofs: [],
  whoPlans: [],
});

/** The fields as a tool reads and saves them. */
export interface WhoSaved {
  whoCan: WhoCan[];
  whoAway: number | null;
  whoPostcodes: string | null;
  whoProofs: string[];
  whoPlans: string[];
}

export const whoPickOf = (saved: WhoSaved): WhoPick => ({
  whoCan: saved.whoCan,
  whoAway: saved.whoAway === null ? "" : String(saved.whoAway),
  whoPostcodes: saved.whoPostcodes ?? "",
  whoProofs: saved.whoProofs,
  whoPlans: saved.whoPlans,
});

/** What is saved: only what goes with a tick that is on. */
export function whoSaved(pick: WhoPick): WhoSaved {
  const on = (one: WhoCan) => pick.whoCan.includes(one);
  return {
    whoCan: WHO_CAN.filter(on),
    whoAway: on("returning") && /^\d+$/.test(pick.whoAway) ? Number(pick.whoAway) : null,
    whoPostcodes: (on("locals") && pick.whoPostcodes.trim()) || null,
    whoProofs: on("proof") ? pick.whoProofs : [],
    whoPlans: on("members") ? pick.whoPlans : [],
  };
}

/** What is missing before it is saved, in words; null when nothing is. */
export function whoPickProblem(pick: WhoPick): string | null {
  if (pick.whoCan.includes("locals") && !pick.whoPostcodes.trim()) {
    return "Add at least one postcode";
  }
  if (pick.whoCan.includes("returning") && pick.whoAway !== "") {
    const months = /^\d+$/.test(pick.whoAway) ? Number(pick.whoAway) : 0;
    if (months < 1 || months > WHO_AWAY_MAX) return `Months away is 1 to ${WHO_AWAY_MAX}`;
  }
  return null;
}

/** Who staff have picked, as members read it, with the names of the proofs and plans. */
export function pickedWords(
  pick: WhoPick,
  names: { proofs: ReadonlyMap<string, string>; plans: ReadonlyMap<string, string> },
): string | null {
  const known = (ids: readonly string[], from: ReadonlyMap<string, string>) =>
    ids.flatMap((id) => from.get(id) ?? []);
  const saved = whoSaved(pick);
  return whoWords({
    who: saved.whoCan,
    away: saved.whoAway,
    proofs: known(saved.whoProofs, names.proofs),
    plans: known(saved.whoPlans, names.plans),
  });
}
