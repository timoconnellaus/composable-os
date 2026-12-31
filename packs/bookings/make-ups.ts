// Make-up classes (stage 182, ADR 2422): the pack's half. The host gives one as someone's own cancel
// is saved, in time, for a class type that has them, and holds what it pays for, for whom and until
// when; here are the records it uses, the business's rules, and what a cancel gives in words. The
// tools are in make-up-tools.ts.
import {
  type ExtensionContext,
  formatDay,
  type ObjectSpec,
  OpsCallError,
  type SettingSpec,
  z,
} from "@composable-os/sdk";

type Ctx = ExtensionContext;

export const MAKEUP = "bookings.makeup";
const BOOKING = "bookings.booking";
const CLASS_TYPE = "bookings.classtype";

// --- The records ----------------------------------------------------------------------------------

export const makeUpObjects = {
  // One class to use in place of one they said in time they couldn't come to. An allowance of one
  // use: only its own person spends it, on the class types it names, until its last day.
  makeup: {
    label: "Make-up class",
    plural: "Make-up classes",
    icon: "rotate-ccw",
    titleField: "title",
    description:
      "One class a {term:customer} may book in place of one they said in time they couldn't come " +
      "to: theirs alone, for the class types it names, until its last day.",
    place: { key: "bookings", order: 36 },
    fields: {
      title: { type: "text", label: "Title", readOnly: true, default: "Make-up class" },
      person: { type: "relation", label: "Person", to: "person", readOnly: true },
      uses: { type: "number", label: "Classes", default: 1, readOnly: true, internal: true },
      classTypes: {
        type: "relation",
        label: "For",
        to: CLASS_TYPE,
        many: true,
        readOnly: true,
      },
      until: {
        type: "datetime",
        label: "Use by",
        readOnly: true,
        description: "The end of its last day. Empty: it has none.",
      },
      withinHours: {
        type: "number",
        label: "Only this many hours before",
        readOnly: true,
        description: "Empty: a class can be booked with it as soon as booking opens.",
      },
      missed: { type: "relation", label: "For missing", to: BOOKING, readOnly: true },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "ready", label: "Theirs" },
          { value: "taken_off", label: "Taken off" },
        ],
      },
      reason: { type: "text", label: "Why it was added or taken off", readOnly: true },
    },
    states: {
      field: "state",
      initial: "ready",
      moves: [
        {
          from: "ready",
          to: "taken_off",
          by: ["host"],
          tools: ["makeUpTakeOff"],
          final: true,
        },
      ],
    },
    allowance: {
      holds: {
        person: "person",
        uses: "uses",
        per: "total",
        until: "until",
        within: "withinHours",
        live: ["ready"],
        spendsOn: {
          object: "booking",
          when: [{ field: "classType", in: "classTypes", empty: "none" }],
        },
      },
    },
    customer: {
      field: "person",
      read: ["title", "person", "classTypes", "until", "withinHours", "missed", "state"],
      write: [],
      guardians: {},
    },
    timelineLinks: ["person"],
    indexes: [["person", "state"]],
  },
  // The business's terms, for make-ups used by the end of one.
  term: {
    label: "Term",
    plural: "Terms",
    icon: "calendar-range",
    titleField: "name",
    byHand: { label: "New term", fields: ["name", "from", "until"] },
    description:
      "A term's dates. A make-up class can be used until the end of the term the missed one was in.",
    navigation: "settings",
    place: { key: "bookings" },
    fields: {
      name: { type: "text", label: "Name", required: true },
      from: { type: "date", label: "First day", required: true },
      until: { type: "date", label: "Last day", required: true },
    },
  },
} satisfies Record<string, ObjectSpec>;

/** What a class type says of make-ups. */
export const MAKE_UP_FIELDS = {
  makeUps: {
    type: "boolean",
    label: "Missed classes can be made up",
    description: "When Class settings gives make-ups for chosen class types only.",
    personApproves: true,
  },
  makeUpIn: {
    type: "relation",
    label: "Make-ups can also be used in",
    to: CLASS_TYPE,
    many: true,
    description:
      "Other class types a make-up for one of these may be used in, of the same level. Empty: " +
      "this class type only.",
    personApproves: true,
  },
} as const;

/** What a booking says of them (`allowance.spends.makeUp`). */
export const MAKE_UP_SPEC = {
  object: "makeup",
  source: "missed",
  kinds: "classTypes",
  within: { field: "withinHours", setting: "makeUpWithinHours" },
  in: ["cancelled", "late_cancelled"],
  kind: "class.classType",
  also: "makeUpIn",
  on: { setting: "makeUps", field: "makeUps" },
  notice: "makeUpMinutes",
  most: { setting: "makeUpMost", over: "makeUpOver" },
  useBy: { setting: "makeUpUseBy", days: "makeUpDays" },
  terms: { object: "term", from: "from", until: "until" },
  held: "makeUps",
} as const;

// Off by default, so a business already running gives none until it chooses to.
export const makeUpSettings = {
  makeUps: {
    type: "select",
    label: "Make-up classes",
    description:
      "Whether a {term:customer} who says in time that they can't come gets a make-up class, in " +
      "place of the class going back on their membership or pass.",
    options: [
      { value: "off", label: "Off" },
      { value: "all", label: "Every class type" },
      { value: "chosen", label: "Chosen class types" },
    ],
    default: "off",
    personApproves: true,
  },
  makeUpMinutes: {
    type: "number",
    label: "Make-ups: said this long before (minutes)",
    description: "How long before a class someone must say they can't come (240: 4 hours).",
    default: 240,
    min: 0,
    max: 10_080,
    personApproves: true,
  },
  makeUpMost: {
    type: "number",
    label: "Make-ups: the most",
    description: "The most one person may have, at once or in a month or a term. Empty: no limit.",
    default: 2,
    min: 1,
    max: 50,
    personApproves: true,
  },
  makeUpOver: {
    type: "select",
    label: "Make-ups: the most is",
    description: "At once: those not used yet. A month, a term: those given in it, used or not.",
    options: [
      { value: "at_once", label: "At once" },
      { value: "month", label: "A month" },
      { value: "term", label: "A term" },
    ],
    default: "at_once",
    personApproves: true,
  },
  makeUpUseBy: {
    type: "select",
    label: "Make-ups: use by",
    description: "The last day to use one. A term's end needs your terms' dates.",
    options: [
      { value: "next_month", label: "The end of next month" },
      { value: "term", label: "The end of the term" },
      { value: "days", label: "A number of days later" },
      { value: "never", label: "No last day" },
    ],
    default: "next_month",
    personApproves: true,
  },
  makeUpDays: {
    type: "number",
    label: "Make-ups: days to use one",
    description: "With a number of days later: how many, from the day of the missed class.",
    default: 30,
    min: 1,
    max: 730,
    personApproves: true,
  },
  makeUpWithinHours: {
    type: "number",
    label: "Make-ups: classes open to them (hours before)",
    description:
      "A class can be booked with a make-up only this many hours before it, when there's room. " +
      "Empty: as soon as booking opens.",
    min: 1,
    max: 1_344,
    personApproves: true,
  },
} satisfies Record<string, SettingSpec>;

// --- What a cancel gives, in words ----------------------------------------------------------------

const answered = z.object({
  id: z.string().nullable(),
  until: z.string().nullable(),
});
/** On a cancel's answer: the make-up it gives, or gave. */
export const makeUpGiven = answered
  .nullable()
  .describe(
    "The make-up class it gives in place of the class (its id once it is given, and the end of its " +
      "last day; null until: no last day). Null: none.",
  );
export type MakeUpGiven = z.infer<typeof makeUpGiven>;

interface MakeUpAnswer {
  gives: boolean;
  id: string | null;
  /** A make-up paid for the class: it goes back, or is used. */
  own: boolean;
  until: string | null;
  why: "off" | "too_late" | "most" | "back" | "nothing" | null;
  notice: number | null;
  most: number | null;
  over: "at_once" | "month" | "term" | null;
}

const before = (minutes: number): string => {
  const [n, unit] =
    minutes >= 2_880 && minutes % 1_440 === 0
      ? [minutes / 1_440, "day"]
      : minutes % 60 === 0
        ? [minutes / 60, "hour"]
        : [minutes, "minute"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
};

const lastDayWords = (until: string | null, zone: string | null): string =>
  until ? ` Use it by ${formatDay(until, { zone, weekday: "short", year: false })}.` : "";

/** "2 make-ups is the most at once.": why there is none when they have as many as they may. */
export const mostWords = (most: number, over: MakeUpAnswer["over"]): string =>
  `${most} make-up${most === 1 ? "" : "s"} is the most ${
    over === "month" ? "in a month" : over === "term" ? "in a term" : "at once"
  }.`;

/** Whether the business gives make-ups at all, before asking about each booking of a list. */
export async function makeUpsOn(ctx: Ctx): Promise<boolean> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.mine",
    {},
  );
  return values.makeUps === "all" || values.makeUps === "chosen";
}

interface MakeUpSaid {
  makeUp: MakeUpGiven;
  says: string | null;
  /** Said instead of the sentence about the class going back or staying used. */
  replaces: boolean;
  /** A make-up paid for it, and is used. */
  used: boolean;
  /** " Use it by Sat 28 Feb.", or nothing. */
  lastDay: string;
}

/**
 * What saying they can't come gives, beside what the cancel itself does: the make-up, or why there
 * is none where the business gives them. For a class a make-up paid for, what becomes of that one.
 * `who`: the child it is for, by first name; null: the reader.
 */
export async function makeUpFor(
  ctx: Ctx,
  bookingId: string,
  state: "cancelled" | "late_cancelled",
  done: boolean,
  who: string | null = null,
): Promise<MakeUpSaid> {
  const none = { makeUp: null, says: null, replaces: false, used: false, lastDay: "" };
  let answer: MakeUpAnswer;
  try {
    answer = await ctx.ops.call<MakeUpAnswer>("allowance.makeUp", {
      object: BOOKING,
      id: bookingId,
      ...(done ? {} : { to: state }),
    });
  } catch (error) {
    // The cancel is what was asked for; what is said beside it never stops it.
    if (error instanceof OpsCallError) return none;
    throw error;
  }
  // Its last day is counted by the business's own clock.
  const zone = answer.until
    ? (await ctx.ops.call<{ timezone: string }>("settings.timezone", {})).timezone
    : null;
  const lastDay = lastDayWords(answer.until, zone);
  const whose = who ? `${who}'s` : "Your";
  if (answer.gives) {
    const get = who
      ? `${who} ${done ? "has got" : "will get"}`
      : done
        ? "You've got"
        : "You'll get";
    return {
      ...none,
      makeUp: { id: answer.id, until: answer.until },
      says: `${get} a make-up class.${lastDay}`,
      replaces: true,
      lastDay,
    };
  }
  if (answer.own && answer.why === "back") {
    const back = done
      ? `is ${who ? "theirs" : "yours"} again`
      : `goes back to ${who ? "them" : "you"}`;
    return { ...none, says: `${whose} make-up class ${back}.${lastDay}`, replaces: true };
  }
  if (answer.own && answer.why === "too_late") {
    const need = answer.notice
      ? ` ${who ? "They get" : "You get"} it back up to ${before(answer.notice)} before.`
      : "";
    return {
      ...none,
      says: `${whose} make-up class ${done ? "is used." : `will be used.${need}`}`,
      replaces: true,
      used: true,
    };
  }
  if (answer.why === "too_late" && answer.notice) {
    return {
      ...none,
      says: `Say so at least ${before(answer.notice)} before a class to get a make-up.`,
    };
  }
  if (answer.why === "most" && answer.most) {
    return {
      ...none,
      says: `${mostWords(answer.most, answer.over)} ${who ? `${who} won't` : "You won't"} get one for this.`,
    };
  }
  return none;
}

// --- Several cancelled together -------------------------------------------------------------------

/** What someone gets for a cancel, in the words that go with what the cancel costs. */
export interface CancelGives {
  /** The make-up of the booking asked about, of any others cancelled with it. */
  own: MakeUpGiven;
  /** Said instead of the class going back or staying used. */
  instead: string | null;
  /** Said as well: why there is no make-up. */
  also: string | null;
}
export const NO_GIVES: CancelGives = { own: null, instead: null, also: null };

const listed = (names: readonly (string | null)[]): string => {
  const said = names.map((name, i) => name ?? (i === 0 ? "You" : "you"));
  return said.length < 2 ? (said[0] ?? "") : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
};

/**
 * What cancelling these together gives, the one asked about first. `who`: the child each is for, by
 * first name; null: the reader's own. `comesBack`: a late cancel that is given back once the class
 * starts (a free one, or not their doing), so a make-up that paid is not used by it.
 */
export async function cancelGives(
  ctx: Ctx,
  bookings: readonly { id: string; who: string | null }[],
  how: { state: "cancelled" | "late_cancelled"; done: boolean; comesBack: boolean },
): Promise<CancelGives> {
  const { state, done } = how;
  const all = await Promise.all(
    bookings.map(async ({ id, who }) => ({ who, ...(await makeUpFor(ctx, id, state, done, who)) })),
  );
  const own = all[0]?.makeUp ?? null;
  const got = all.filter((one) => one.makeUp !== null);
  const theirs = all.filter(
    (one) => one.makeUp === null && one.replaces && !(one.used && how.comesBack),
  );
  const plain = all.filter((one) => !got.includes(one) && !theirs.includes(one));
  if (!got.length && !theirs.length) {
    const why = all.length === 1 && !how.comesBack && !all[0]?.used ? (all[0]?.says ?? null) : null;
    return { own, instead: null, also: why };
  }
  const said: string[] = [];
  if (got.length === 1) said.push(got[0]?.says as string);
  else if (got.length) {
    // One class, so one last day for them all.
    const last = got[0]?.lastDay ?? "";
    said.push(
      `${listed(got.map((one) => one.who))} ${done ? "have each got" : "will each get"} a make-up class.${last.replace("Use it", "Use them")}`,
    );
  }
  said.push(...theirs.map((one) => one.says as string));
  if (plain.length) {
    const names = listed(plain.map((one) => one.who));
    const one = plain.length === 1 && plain[0]?.who !== null;
    const back = state === "cancelled" || how.comesBack;
    said.push(
      `${names} ${one ? (back ? "gets" : "uses") : back ? "get" : "use"} the class${back ? " back" : ""}.`,
    );
  }
  return { own, instead: said.join(" "), also: null };
}
