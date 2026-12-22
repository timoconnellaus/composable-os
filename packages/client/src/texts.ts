// A person's texts for a staff screen (stage 98, ADR 1320): the headless entry the conversation
// block shares, web and native. Functions and hooks over a staff client, no markup.
//
// It holds no rules. Whether a person can be texted, what a text may be, quiet hours and the
// limits are the host's (`text.thread` says before a word is typed; `text.send` decides again in
// full). The counting here is the host's own (`textSegments` and `textForm`, `@composable-os/sdk`),
// so the box never shows a count the host would not agree with.
import { TEXT_MAX_SEGMENTS, textForm, textSegments } from "@composable-os/sdk/text-count";
import { addDays, dateIn, formatClock, formatDay, todayIn } from "./display.ts";
import { type ClientHolding, type PackClient, packHooks } from "./hooks.ts";

// --- What the host answers ------------------------------------------------------------------------

export type TextSource = "person" | "staff" | "campaign" | "follow_up" | "program";
export type TextStatus = "scheduled" | "sending" | "sent" | "delivered" | "failed" | "received";

/** One text in a person's history (`text.thread`). */
export interface TextMessage {
  id: string;
  direction: "in" | "out";
  body: string;
  source: TextSource;
  sourceLabel: string | null;
  author: { id: string; name: string | null } | null;
  status: TextStatus;
  error: string | null;
  keyword: "stop" | "start" | "help" | null;
  segments: number;
  sendAfter: string | null;
  occurredAt: string;
  deliveredAt: string | null;
}

export type TextRefusalCode =
  | "no_number"
  | "not_textable"
  | "stopped"
  | "texts_off"
  | "too_long"
  | "missing_detail"
  | "quiet_hours"
  | "day_limit"
  | "month_limit"
  | "not_set_up";

export interface TextRefusal {
  code: TextRefusalCode;
  detail: string;
  sendAt?: string;
}

/** What the box needs to know before a word is typed. */
export interface TextWriter {
  canText: boolean;
  refusal: TextRefusal | null;
  quietUntil: string | null;
  mayAnswerNow: boolean;
  details: { key: string; value: string | null }[];
}

/** The record a text is about (`text.send`'s `about`): an object's name and a record's id. */
export interface TextAbout {
  object: string;
  id: string;
}

/** A blank its pack declares for the record a text is about (`text.blanks`), with what goes in. */
export interface TextBlank {
  /** How it is written in a text, in braces: `day of the visit`. */
  key: string;
  name: string;
  /** The heading it is offered under: "The visit". */
  group: string;
  value: string | null;
  problem: string | null;
}

export interface TextThread {
  person: { id: string; name: string; firstName: string | null; number: string | null };
  items: TextMessage[];
  earlierCursor: string | null;
  writer: TextWriter | null;
}

export interface TextLast {
  direction: "in" | "out";
  body: string;
  source: TextSource;
  sourceLabel: string | null;
  authorName: string | null;
  occurredAt: string;
}

export interface TextPerson {
  person: { id: string; name: string };
  last: TextLast;
  needsReply: boolean;
}

export interface SavedText {
  id: string;
  name: string;
  words: string;
  starter: boolean;
  reworded: boolean;
  readyWhen: string | null;
  version: number;
  updatedAt: string;
}

export interface TextPreviewItem {
  person: { id: string; name: string };
  text: string;
  texts: number;
  leftOut: TextRefusal | null;
  lastSaid: "replied_not_answered" | "texted" | "none";
  last: TextLast | null;
  inConversation: boolean;
}

export interface TextPreview {
  items: TextPreviewItem[];
  going: number;
  each: number;
  texts: number;
  priceMinor: number | null;
  costMinor: number | null;
}

/** The operations this entry calls, as the generated client types them. */
export type TextsOperations = {
  "text.thread": {
    kind: "query";
    input: { personId: string; cursor?: string; limit?: number };
    output: TextThread;
  };
  "text.send": {
    kind: "mutation";
    input: {
      personId: string;
      words: string;
      when?: "now" | "after_quiet_hours";
      about?: TextAbout;
    };
    output: TextMessage;
  };
  "text.blanks": {
    kind: "query";
    input: { personId: string; about: TextAbout };
    output: { items: TextBlank[] };
  };
  "text.people": {
    kind: "query";
    input: { needsReply?: boolean; limit?: number };
    output: { items: TextPerson[]; waiting: number };
  };
  "text.preview": {
    kind: "query";
    input: { words: string; personIds: string[]; campaign?: boolean; leaveOut?: string[] };
    output: TextPreview;
  };
  "text.saved.list": {
    kind: "query";
    input: Record<string, never>;
    output: { items: SavedText[]; details: { key: string; value: string | null }[] };
  };
  "text.saved.save": {
    kind: "mutation";
    input: {
      id?: string;
      name: string;
      words: string;
      readyWhen?: string | null;
      version?: number;
    };
    output: SavedText;
  };
  "text.saved.remove": { kind: "mutation"; input: { id: string }; output: { id: string } };
  "text.saved.restore": { kind: "mutation"; input: { id: string }; output: SavedText };
};

export type TextsClient = PackClient<TextsOperations>;

// --- Counting and filling -------------------------------------------------------------------------

/** The most texts one message may be (the host's rule, ADR 0670). */
export const TEXTS_MOST = TEXT_MAX_SEGMENTS;

/** What a text costs to send, as the message writer shows it. */
export interface TextCount {
  /** Characters counted. */
  units: number;
  /** How many one text holds: 160, or 70 with a character plain SMS cannot hold. */
  perText: number;
  texts: number;
  /** The characters that make it hold 70 (an emoji), each once. */
  odd: string[];
  /** How many texts it would be without them. */
  leanTexts: number;
}

/** A text's characters as a person sees them: an emoji with its parts is one. */
function characters(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(
      (part) => part.segment,
    );
  }
  return [...text];
}

const plainSms = (character: string) => textSegments(character).encoding === "gsm";

/** The words without the characters plain SMS cannot hold, and without the gap each leaves. */
export function withoutOddCharacters(text: string): string {
  return characters(textForm(text)).filter(plainSms).join("").replace(/ {2,}/g, " ");
}

/**
 * How many characters and how many texts the words are, as the host counts them: curly quotes and
 * long dashes made plain first, so pasting from a document costs nothing.
 */
export function measureText(text: string): TextCount {
  const plain = textForm(text).trim();
  if (!plain) return { units: 0, perText: 160, texts: 0, odd: [], leanTexts: 0 };
  const counted = textSegments(plain);
  const odd = [...new Set(characters(plain).filter((c) => !plainSms(c)))];
  const lean = odd.length ? withoutOddCharacters(plain).trim() : plain;
  return {
    units: counted.units,
    perText: counted.encoding === "gsm" ? 160 : 70,
    texts: counted.segments,
    odd,
    leanTexts: odd.length ? (lean ? textSegments(lean).segments : 0) : counted.segments,
  };
}

const DETAIL = /\{([^{}]+)\}/g;

/**
 * The words with each detail that has a value put in: what the person would get, as far as the
 * screen knows. A detail with no value, or one the list does not hold, is left as written; the
 * host fills and checks again when it sends.
 */
export function fillTextDetails(
  words: string,
  details: readonly { key: string; value?: string | null }[],
): string {
  const values = new Map(details.map((d) => [d.key, d.value?.trim() || null]));
  return words.replace(DETAIL, (whole, key: string) => values.get(key.trim()) ?? whole);
}

/** Why the host refused a text, when the error says (`text.send`'s `details.refusal`). */
export function textRefusalOf(error: unknown): TextRefusal | null {
  if (error === null || typeof error !== "object") return null;
  const details = (error as { details?: unknown }).details;
  if (details === null || typeof details !== "object") return null;
  const refusal = (details as { refusal?: unknown }).refusal;
  if (refusal === null || typeof refusal !== "object") return null;
  const { code, detail, sendAt } = refusal as Partial<TextRefusal>;
  if (typeof code !== "string" || typeof detail !== "string") return null;
  return {
    code: code as TextRefusalCode,
    detail,
    ...(typeof sendAt === "string" ? { sendAt } : {}),
  };
}

/** What sent one of the business's texts, as the conversation draws it. */
export function textSentBy(
  message: Pick<TextMessage, "direction" | "source" | "sourceLabel" | "author">,
): { kind: "person" | "automatic" | "campaign"; name: string } | undefined {
  if (message.direction === "in") return undefined;
  if (message.source === "staff") {
    const name = message.author?.name?.trim().split(/\s+/)[0];
    return name ? { kind: "person", name } : undefined;
  }
  const name = message.sourceLabel?.trim();
  if (!name) return undefined;
  return { kind: message.source === "campaign" ? "campaign" : "automatic", name };
}

/** The day a text was sent, as the conversation's day line says it: Today, Yesterday, `Thu 3 Dec`. */
export function textDayWords(iso: string, zone?: string | null): string {
  const day = dateIn(iso, zone);
  const today = todayIn(zone);
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return formatDay(iso, { zone, weekday: "short", year: day.slice(0, 4) !== today.slice(0, 4) });
}

/** When the newest text was sent, for a list of people: its time today, else its day. */
export function textWhenWords(iso: string, zone?: string | null): string {
  const day = textDayWords(iso, zone);
  return day === "Today" ? formatClock(iso, zone) : day;
}

/** What was last said between a person and the business, for the check before one text goes to many. */
export function textLastSaidWords(
  item: Pick<TextPreviewItem, "lastSaid" | "last" | "inConversation">,
  zone?: string | null,
): string {
  if (!item.last || item.lastSaid === "none") return "No texts yet";
  const day = textDayWords(item.last.occurredAt, zone);
  const lower = day === "Today" || day === "Yesterday" ? day.toLowerCase() : day;
  if (item.lastSaid === "replied_not_answered") return `Replied ${lower}, not answered`;
  return item.inConversation ? `Texted ${lower}` : `Last text ${lower}`;
}

/** Where one of the business's texts stands, as the conversation says it under the bubble. */
export function textStateWords(message: Pick<TextMessage, "direction" | "status">): string {
  if (message.direction === "in") return "";
  switch (message.status) {
    case "delivered":
      return "Delivered";
    case "sent":
      return "Sent";
    case "sending":
      return "Sending";
    case "scheduled":
      return "Not sent yet";
    case "failed":
      return "Not sent";
    default:
      return "";
  }
}

/** Why the box is closed for this person, in a line. `name` is their first name. */
export function textRefusalWords(refusal: TextRefusal, name: string): string {
  switch (refusal.code) {
    case "no_number":
      return `${name} has no mobile number.`;
    case "not_textable":
      return `${name}'s number can't be texted.`;
    case "stopped":
      return `${name} replied STOP, so texts to this number are off.`;
    case "texts_off":
      return `${name} asked for no texts.`;
    case "day_limit":
      return `${name} has had the most texts one number gets in a day.`;
    case "month_limit":
      return "This month's limit for texts is reached.";
    case "not_set_up":
      return "Texts are not set up yet.";
    case "quiet_hours":
      return refusal.sendAt
        ? `It is quiet hours. This can go at ${formatClock(refusal.sendAt)}.`
        : "It is quiet hours.";
    case "missing_detail":
      return `There is ${refusal.detail}.`;
    case "too_long":
      return "This text is too long.";
  }
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The app's `useQuery`, as far as these hooks use it. */
export type TextsUseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  enabled?: boolean;
  refetchInterval?: number;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** The app's `useMutation`, as far as these hooks use it. */
export type TextsUseMutation = <I, O>(options: {
  mutationKey: readonly unknown[];
  mutationFn: (input: I) => Promise<O>;
}) => {
  mutateAsync(input: I): Promise<O>;
  isPending: boolean;
  error: unknown;
  reset?: () => void;
};

/** The operations each hook calls (ADR 0453). */
export const TEXTS_HOOKS_CALL = {
  useThread: ["text.thread"],
  useSendText: ["text.send"],
  useTextBlanks: ["text.blanks"],
  useTextPeople: ["text.people"],
  useTextPreview: ["text.preview"],
  useSavedTexts: ["text.saved.list"],
  useSaveText: ["text.saved.save"],
  useRemoveSavedText: ["text.saved.remove"],
  useRestoreSavedText: ["text.saved.restore"],
} as const;

/** How often an open conversation asks again, so a reply appears without a refresh. */
const ASK_AGAIN_MS = 10_000;

/**
 * Hooks for a React or React Native staff screen:
 * `const texts = createTextsHooks({ useQuery, useMutation }, api)`, with the staff client. The
 * hooks it cannot back are not there.
 */
export function createTextsHooks<C extends ClientHolding>(
  react: { useQuery: TextsUseQuery; useMutation: TextsUseMutation },
  client: C,
) {
  return packHooks(client, TEXTS_HOOKS_CALL, (api: TextsClient) => allTextsHooks(react, api));
}

function allTextsHooks(
  react: { useQuery: TextsUseQuery; useMutation: TextsUseMutation },
  api: TextsClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** A person's texts, newest page, asked again while the conversation is open. */
    useThread(personId: string | null) {
      return useQuery({
        ...api.query("text.thread", { personId: personId ?? "", limit: 100 }),
        enabled: personId !== null,
        refetchInterval: ASK_AGAIN_MS,
      });
    },
    /** Send one text. The host decides; a refusal is read with `textRefusalOf`. */
    useSendText() {
      return useMutation(api.mutation("text.send"));
    },
    /** The blanks of the record a text is about, with what goes in. Asked only with a record. */
    useTextBlanks(personId: string | null, about: TextAbout | null | undefined) {
      return useQuery({
        ...api.query("text.blanks", {
          personId: personId ?? "",
          about: about ?? { object: "", id: "" },
        }),
        enabled: personId !== null && !!about,
      });
    },
    /** Who the business has texts with, the newest first. */
    useTextPeople(needsReply: boolean) {
      return useQuery({
        ...api.query("text.people", { needsReply, limit: 100 }),
        refetchInterval: ASK_AGAIN_MS,
      });
    },
    /** One text for many, as each person would get it. Asked only when there are words. */
    useTextPreview(input: {
      words: string;
      personIds: string[];
      campaign: boolean;
      leaveOut?: string[];
    }) {
      return useQuery({
        ...api.query("text.preview", input),
        enabled: input.words.trim().length > 0 && input.personIds.length > 0,
      });
    },
    /** The business's saved messages for texts. */
    useSavedTexts(enabled = true) {
      return useQuery({ ...api.query("text.saved.list", {}), enabled });
    },
    useSaveText() {
      return useMutation(api.mutation("text.saved.save"));
    },
    useRemoveSavedText() {
      return useMutation(api.mutation("text.saved.remove"));
    },
    useRestoreSavedText() {
      return useMutation(api.mutation("text.saved.restore"));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<TextsHooks, "useThread">`. */
export type TextsHooks = ReturnType<typeof allTextsHooks>;
