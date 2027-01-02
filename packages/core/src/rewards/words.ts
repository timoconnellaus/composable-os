// How a reward is said, in an email and to staff (stage 189).
import { formatMinor } from "@composable-os/sdk/display";
import type { Give } from "./settings.ts";

type Said =
  | Give
  | { what: "credit"; amount: number }
  | { what: "visit" }
  | { what: "words"; words: string };

/** "$30.00 off your next payment", "4 free weeks". Null for nothing. */
export function giveWords(give: Said, currency: string | null, whose = "your"): string | null {
  switch (give.what) {
    case "off":
      return `${formatMinor(give.amount, currency ?? "AUD")} off ${whose} next payment`;
    case "credit":
      return `${formatMinor(give.amount, currency ?? "AUD")} credit`;
    case "free":
      return give.count === 1
        ? give.unit === "payment"
          ? "a free payment"
          : `a free ${give.unit}`
        : `${give.count} free ${give.unit}s`;
    case "visit":
      return "a visit to give a friend";
    case "words":
      return give.words;
    default:
      return null;
  }
}

const same = (a: Give, b: Give) => JSON.stringify(a) === JSON.stringify(b);

/** "You both get $30.00 off your next payment.", or each of them by name. */
export function bothGet(
  terms: { member: Give; friend: Give },
  currency: string | null,
  /** Who reads it, and the other's name. */
  to: "member" | "friend",
  other: string,
): string {
  if (terms.member.what !== "nothing" && same(terms.member, terms.friend)) {
    return `You both get ${giveWords(terms.member, currency)}.`;
  }
  const mine = giveWords(terms[to], currency);
  const theirs = giveWords(terms[to === "member" ? "friend" : "member"], currency, "their");
  return [mine ? `You get ${mine}.` : "", theirs ? `${other} gets ${theirs}.` : ""]
    .filter(Boolean)
    .join(" ");
}
