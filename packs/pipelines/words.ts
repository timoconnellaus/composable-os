// The words on Pipelines' screens that a kind of business says its own way (stage 103, ADR 1370
// as amended 2026-12-22). These are the pack's own, neutral enough for any business; a product
// gives its own under `pipelines.<key>` in its `words` (ADR 0980 decision 5) and the screens take
// them from the host. A word left out stays the pack's.

export const PIPELINES_WORDS = {
  /** The boards' name: the page title and the way back to it. */
  title: "Pipelines",
  none: "No pipelines yet",
  /** Adding a person to a board by hand. */
  newCard: "New enquiry",
  newCardFailed: "The enquiry could not be added. Try again soon.",
  /** The two ways a card ends. */
  won: "Done",
  lost: "Dropped",
  /** Set-up: examples of where a card ends, in the box for an ending's name. */
  endingHint: "Won, Not now",
  /** The person on a card: a customer, a member, an enquiry. */
  person: "person",
  people: "people",
  /** What a yes is a yes to, inside a sentence: "said no to marketing". */
  offers: "offers by text",
  /** The two answers to the question below, as the buttons a staff member presses. */
  yes: "Yes please",
  no: "No thanks",
  /** The one question a form or a staff member asks before offers go by text. */
  offersQuestion: "Want offers by text?",
  /** Messages: what accepting terms counts as, when the business switches it on. */
  termsCount: "Accepting the terms counts as a yes.",
  /** A step's follow-ups: who gets the text that answers a new card. */
  firstText: "For a new enquiry that starts here it goes without a yes to offers by text",
  /** A card: the next class its person is booked into, and one that is their free first. */
  nextClass: "Next class",
  freeClass: "Free first class",
} as const;

export type PipelinesWords = { readonly [K in keyof typeof PIPELINES_WORDS]: string };

/** The pack's words with a product's own over them (`pipelines.<key>`); blank ones are left. */
export function pipelinesWords(given?: Readonly<Record<string, string>> | null): PipelinesWords {
  const words: Record<string, string> = { ...PIPELINES_WORDS };
  for (const key of Object.keys(PIPELINES_WORDS)) {
    const own = given?.[`pipelines.${key}`]?.trim();
    if (own) words[key] = own;
  }
  return words as PipelinesWords;
}
