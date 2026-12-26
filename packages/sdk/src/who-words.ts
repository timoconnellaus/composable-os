// Who something is for, in words and values (stage 170, ADR 2300), with nothing else: the host, a
// pack's tools and the apps' screens all say it the same way, and an app takes no schema with it.

/** Who something may be for. Nothing ticked: anyone. */
export const WHO_CAN = ["new", "returning", "locals", "proof", "families", "members"] as const;
export type WhoCan = (typeof WHO_CAN)[number];

/** The ones about someone's past here; the others are about who they are. */
export const WHO_CAN_PAST = ["new", "returning"] as const satisfies readonly WhoCan[];

export const WHO_CAN_LABELS: Record<WhoCan, string> = {
  new: "New people",
  returning: "Coming back",
  locals: "Locals",
  proof: "People with proof",
  families: "Families",
  members: "People on a plan",
};

/** The rule the host refuses with, in `details.rule`; staff may let someone past it. */
export const WHO_RULE = "who_can";

/** What someone could do about not fitting; null: nothing, it is for other people. */
export const WHO_NEEDS = ["sign_in", "proof", "proof_waiting", "postcode"] as const;
export type WhoNeeds = (typeof WHO_NEEDS)[number];

/** The longest "coming back" asks for. */
export const WHO_AWAY_MAX = 120;

/** A postcode as compared: no spaces, capitals. */
export const foldPostcode = (value: string): string => value.replace(/\s+/g, "").toUpperCase();

/**
 * A list of postcodes as typed. Commas, semicolons and new lines come between them; spaces do too
 * when every part has a digit (`2261 2260`, but `SW1A 1AA` with commas around it is one).
 */
export function postcodesIn(value: string | null | undefined): string[] {
  const parts = (value ?? "").split(/[,;\n]+/).flatMap((part) => {
    const words = part.trim().split(/\s+/);
    return words.every((word) => /^\d{3,}$/.test(word)) ? words : [part];
  });
  return [...new Set(parts.map(foldPostcode).filter(Boolean))];
}

const orWords = (parts: readonly string[]): string =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} or ${parts.at(-1)}`;

/** What `whoWords` reads: the ticks, with the names of the proofs and plans they mention. */
export interface WhoValues {
  who: readonly WhoCan[];
  away: number | null;
  proofs: readonly string[];
  plans: readonly string[];
}

/**
 * Who it is for, to go after "for": "new people", "students and locals". Null: anyone.
 * One function for the host's refusals, the tools and the screens.
 */
export function whoWords({ who, away, proofs, plans }: WhoValues): string | null {
  const months = away ?? 1;
  const past = [
    ...(who.includes("new") ? ["new people"] : []),
    ...(who.includes("returning")
      ? [`people back after ${months === 1 ? "a month" : `${months} months`} or more away`]
      : []),
  ];
  const are = [
    ...(who.includes("locals") ? ["locals"] : []),
    ...(who.includes("proof")
      ? [proofs.length ? `people with proof (${orWords(proofs)})` : "people with proof"]
      : []),
    ...(who.includes("families") ? ["families"] : []),
    ...(who.includes("members")
      ? [plans.length ? `people on ${orWords(plans)}` : "people on a plan"]
      : []),
  ];
  const halves = [orWords(past), orWords(are)].filter(Boolean);
  return halves.length ? halves.join(", and only ") : null;
}
