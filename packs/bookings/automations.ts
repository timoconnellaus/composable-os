// The Bookings messages (stage 31a step 9, decision 16; ADR 0572). Members' email is routine mail
// (ADR 0590): fixed emails this pack declares (routine-mail.ts), which the host composes, sends
// to whoever the booking belongs to and sends without a person's approval, unless an admin turned
// the kind off or the host holds one for a person. These automations only decide which message,
// about which booking, with which declared choices; they add no rule of their own: every state
// they read was written by the host's behaviours, and they write no record (the pack's own storage
// holds which class changes are still to be told). One notice to staff goes in the app.
//
// Who is written to is the host's rule, the same for every message: the booking's Person, each of
// their live guardians (ADR 0540), or for a visitor's paid drop-in with no Person the order's own
// address (ADR 0560); nobody else, one recipient per email, so no email names another member.
// Not emailed (spec 31): a coach swap, and a booking the member cancelled themselves (the screen
// says so). Nothing here sends a push or a text.
//
// A send step retried after a failure part way sends nothing twice: the host keys each email by
// the run its chain began with, the kind, the message, the booking and the recipient.
import {
  type AutomationEvent,
  defineAutomation,
  type ExtensionContext,
  momentAt,
  type RoutineSendInput,
  todayIn,
} from "@composable-os/sdk";
import { givenAwayAt, smallOf } from "./ahead.ts";
import { ASK } from "./asks.ts";
import { MAKEUP } from "./make-ups.ts";
import { missOf } from "./misses-read.ts";
import { GIVEN_AWAY, NO_SHOW_GIVEN } from "./on-the-day.ts";
import { FREE_SESSION } from "./one-to-one-objects.ts";

const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const CLASS_TYPE = "bookings.classtype";
const REPEAT = "bookings.repeat";
const STAFF_MEMBER = "bookings.staffmember";
const PLACE_BELL = "bookings.placebell";

/**
 * The email-send connection the host sends from: a person binds it to each automation, which is
 * their consent to the pack's mail going out from that address.
 */
export const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Email {term:customers} about their bookings",
} as const;

/** How long a change to a class settles before it is told, so several edits make one email. */
const SETTLE = "2 minutes" as const;

interface RecordShape {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

const PAGE = 200;

/** The pack's settings (the booking rules), stored or default. */
async function settings(ctx: ExtensionContext): Promise<Record<string, unknown>> {
  // Each item names its extension as `extension` (extensionSettings.list's output): reading `id`
  // found none, so every setting read here was its default (found building stage 29 step 5).
  const { items } = await ctx.ops.call<{
    items: { extension: string; values: Record<string, unknown> }[];
  }>("extensionSettings.list", { extension: "bookings" });
  return items.find((item) => item.extension === "bookings")?.values ?? {};
}

/** Which declared words say why the host passed a waiter over (ADR 0520's reasons). */
export function passedOverChoice(
  reason: string | null,
): "noUsesLeft" | "notLive" | "notCovered" | "onHold" | "limited" | "ages" | "birthDate" | "other" {
  switch (reason) {
    case "no_uses_left":
      return "noUsesLeft";
    case "ended":
    case "not_live":
    case "paused":
      return "notLive";
    case "not_covered":
    case "not_at_location":
      return "notCovered";
    case "on_hold":
      return "onHold";
    case "limited":
      return "limited";
    case "ages":
      return "ages";
    case "birth_date_needed":
      return "birthDate";
    default:
      return "other";
  }
}

// --- What a message is about --------------------------------------------------------------------

interface ClassFacts {
  id: string;
  startsAt: string | null;
  state: string | null;
  classType: string | null;
  location: string | null;
  staffMember: string | null;
}

async function classFacts(ctx: ExtensionContext, id: string): Promise<ClassFacts | null> {
  const found = await ctx.ops
    .call<RecordShape>("record.get", { object: CLASS, id })
    .catch(() => null);
  if (!found) return null;
  const v = found.values;
  return {
    id,
    startsAt: text(v.startsAt),
    state: text(v.state),
    classType: text(v.classType),
    location: text(v.location),
    staffMember: text(v.staffMember),
  };
}

/**
 * Whether a booking is a {term:customer}'s guest's (stage 181). The host's own emails tell them that
 * they are coming, with their link, and that it is off (ADR 2412), so the pack's do not say it again;
 * the rest reach them in words of their own, for they have no account to sign in to.
 */
const isGuests = (booking: RecordShape): boolean => text(booking.values.guestOf) !== null;

/** One routine email to ask for: the host decides who it goes to and what it says. */
export type Send = Omit<RoutineSendInput, "kind">;

/** Asks the host for each email of `kind`, in order. */
export async function sendAll(
  ctx: ExtensionContext,
  kind: string,
  sends: Send[],
): Promise<{ sent: number; held: number; off: boolean }> {
  let sent = 0;
  let held = 0;
  let off = false;
  for (const send of sends) {
    const result = await ctx.routineMail.send({ kind, ...send });
    sent += result.sent;
    held += result.held;
    off ||= result.off;
  }
  return { sent, held, off };
}

/** Every booking of a class in some states, page by page. */
async function bookingsOf(
  ctx: ExtensionContext,
  classId: string,
  states: string[],
): Promise<RecordShape[]> {
  const out: RecordShape[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: RecordShape[]; nextCursor: string | null } = await ctx.ops.call(
      "record.list",
      {
        object: BOOKING,
        filter: {
          and: [
            { field: "class", op: "eq", value: classId },
            { field: "state", op: "in", value: states },
          ],
        },
        sort: { field: "createdAt", direction: "asc" },
        limit: PAGE,
        ...(cursor ? { cursor } : {}),
      },
    );
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

/** The run a chain of retries began with (ADR 0574): what a class's turn is held by. */
const chainOf = (event: AutomationEvent) => event.originalRunId ?? event.runId;

// --- Booked -------------------------------------------------------------------------------------

/**
 * Which booked message a change into `booked` is, or none. The record is read when the run starts,
 * which may be after later changes: a waiter created and then moved in, or a drop-in held and then
 * paid for, is booked by the time its creation's run reads it. Those are told by their own move's
 * run (`promoted`, `booked`, `paid`), never by the creation's, so each booking gets one booked message. None
 * for a correction (ticked as come, then unticked).
 */
export function bookedKind(
  change: { action: string; diff: Record<string, { before: unknown; after: unknown }> } | undefined,
  values: Record<string, unknown>,
): "booked" | "free" | "moved" | "changed" | "paid" | "promoted" | null {
  if (!change || change.action === "created") {
    // Staff who move one are named on it; a member changing their own names nobody.
    if (text(values.movedFrom)) return text(values.bookedBy) ? "moved" : "changed";
    // Made waiting and moved in since (the host records when), or held while its order was paid.
    if (text(values.promotedAt) || text(values.toldAt) || text(values.dropInOrder)) return null;
    return values.free === true ? "free" : "booked";
  }
  const state = change.diff.state;
  if (state?.after !== "booked") return null;
  if (state.before === "pending") return "paid";
  // Moved in by the host, or by their own yes to a place: that is a booking like any other.
  if (state.before === "waiting") {
    return text(values.promotedAt) && text(values.answer) !== "yes" ? "promoted" : "booked";
  }
  return null;
}

export const bookingConfirmed = defineAutomation({
  label: "Booking confirmed",
  description:
    "When a booking becomes booked (made by the {term:customer}, a parent or staff; a drop-in paid for; " +
    "moved in from the waitlist; or moved to another class), emails the {term:customer} and " +
    "their parents or guardians the class, its time and room, with an add-to-calendar file (a " +
    "move also takes the old class off the calendar). Routine email: Booking confirmations.",
  trigger: { type: "record", object: BOOKING, on: ["created", "updated"] },
  conditions: { field: "state", op: "eq", value: "booked" },
  // Each change its own run: the message is read from the change (a waiter moved in, a drop-in
  // paid), which coalescing a record's updates into one run would lose.
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check the booking is still booked", reads: [BOOKING] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    const values = event.record?.data ?? {};
    const kind = bookedKind(event.change, values);
    if (!id || !kind) return { skipped: "not a new booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const booking = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id });
      if (text(booking.values.state) !== "booked" || isGuests(booking)) return [];
      return [{ record: id, message: kind }];
    });
    if (!sends.length) return { sent: 0, kind };
    return { ...(await step.do("send", () => sendAll(ctx, "confirmation", sends))), kind };
  },
});

// --- Asked for a place --------------------------------------------------------------------------

export const placeRefused = defineAutomation({
  label: "A place asked for and not given",
  description:
    "When staff say no to someone who asked for a place in a class, emails the {term:customer} and " +
    "their parents or guardians. A yes books them, and Booking confirmed tells them. Routine " +
    "email: Answers to asking for a place.",
  trigger: { type: "fieldChanged", object: ASK, field: "state", to: "no" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check the answer is still no", reads: [ASK] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "nothing asked" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const ask = await ctx.ops.call<RecordShape>("record.get", { object: ASK, id });
      return text(ask.values.state) === "no" ? [{ record: id, message: "no" }] : [];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "placeAnswer", sends));
  },
});

// --- The waitlist -------------------------------------------------------------------------------

export const waitlistAsked = defineAutomation({
  label: "Asked about a place",
  description:
    "When a place comes free and the next person on the waitlist is asked if they want it (or " +
    "staff offer them one), tells them until when they can say yes. Only where the {term:business} " +
    "has people asked. Routine email: Asked about a place.",
  trigger: { type: "fieldChanged", object: BOOKING, field: "askedAt" },
  conditions: { field: "state", op: "eq", value: "waiting" },
  // Each ask its own run, at once: their time to answer is running.
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check they have not answered yet", reads: [BOOKING] },
    { name: "send", label: "Tell the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values } = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id });
      const by = Date.parse(text(values.answerBy) ?? "");
      if (text(values.state) !== "waiting" || text(values.answer) || !(by > Date.now())) return [];
      return [{ record: id, message: "asked" }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "placeAsk", sends));
  },
});

export const waitlistPassedOver = defineAutomation({
  label: "Passed over on the waitlist",
  description:
    "When a place came free but the next person could not be booked (nothing they hold could pay " +
    "for it, their bookings are on hold, their age), emails them why; and when somebody asked did " +
    "not say yes in time, that the place went on. They stay on the waitlist. Routine email: " +
    "Waitlist news.",
  trigger: { type: "fieldChanged", object: BOOKING, field: "passedOverReason" },
  conditions: { field: "state", op: "eq", value: "waiting" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Read why they were passed over", reads: [BOOKING] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const booking = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id });
      const reason = text(booking.values.passedOverReason);
      if (text(booking.values.state) !== "waiting" || !reason) return [];
      if (reason === "no_answer") return [{ record: id, message: "noAnswer" }];
      return [{ record: id, message: "passedOver", values: { why: passedOverChoice(reason) } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "waitingList", sends));
  },
});

/** Whether a class is still to come and has a place that anyone may take. */
async function hasPlace(ctx: ExtensionContext, classId: string | null): Promise<boolean> {
  const cls = classId ? await classFacts(ctx, classId) : null;
  if (cls?.state !== "scheduled" || !cls.startsAt) return false;
  if (Date.parse(cls.startsAt) <= Date.now()) return false;
  const places = await ctx.ops
    .call<{ available: number | null }>("capacity.get", { object: CLASS, id: cls.id })
    .catch(() => null);
  return places !== null && (places.available === null || places.available >= 1);
}

// --- The same class every week (stage 166, ADR 2260) ---------------------------------------------

const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const weekdayKey = (values: Record<string, unknown>) => WEEKDAY_KEYS[Number(values.weekday) - 1];

/**
 * What to say of the last class a weekly booking was for, or nothing: a week that was booked is a
 * booking confirmation, and a paused membership is not told every week that it is paused. The
 * host asks for every choice the kind declares, so a message that says no reason passes "other".
 */
export function weeklyWord(reason: string): { message: string; why?: string } | null {
  if (reason === "waiting") return { message: "waiting" };
  if (reason === "class_moved") return { message: "movedOnce" };
  if (reason === "not_live" || reason === "paused") return null;
  const why = /^limit_/.test(reason)
    ? "limit"
    : ({
        no_uses_left: "noUsesLeft",
        no_holder: "notCovered",
        not_covered: "notCovered",
        not_at_location: "notCovered",
        ended: "notCovered",
        person_on_hold: "onHold",
        capacity: "full",
        kept_taken: "full",
        list_full: "full",
        closed: "full",
        agreements_due: "agreement",
        guardian_signs: "signs",
        emergency_contact_needed: "contact",
        needs: "needs",
        ages: "ages",
        birth_date_needed: "birthDate",
      }[reason] ?? "other");
  return { message: "notBooked", why };
}

// The host notes who is told of a place that anyone may take (`toldAt`, ADR 2250), once for each
// place: everyone waiting, where the business tells everyone, and for every business once the
// waitlist has stopped. These two only send it, if the place is still there.

export const placeFree = defineAutomation({
  label: "A place free to whoever takes it first",
  description:
    "When a place comes free that is kept for nobody, tells everyone still waiting: whoever says " +
    "yes first gets it. That is every place once a class's waitlist has stopped (2 hours before " +
    "by default), and before then where the {term:business} tells everyone at once. Routine " +
    "email: Waitlist news.",
  trigger: { type: "fieldChanged", object: BOOKING, field: "toldAt" },
  conditions: { field: "state", op: "eq", value: "waiting" },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Check the place is still free",
      reads: [BOOKING, CLASS],
      calls: ["capacity.get"],
    },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values } = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id });
      if (text(values.state) !== "waiting") return [];
      return (await hasPlace(ctx, text(values.class)))
        ? [{ record: id, message: "placeFree" }]
        : [];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "waitingList", sends));
  },
});

export const placeAlert = defineAutomation({
  label: "A place opened in a full class",
  description:
    "Tells whoever turned on the bell on a full class that a place is free. They are not on the " +
    "waitlist and are not booked in. Routine email: Place alerts.",
  trigger: { type: "fieldChanged", object: PLACE_BELL, field: "toldAt" },
  conditions: { field: "active", op: "eq", value: true },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Check the place is still free",
      reads: [PLACE_BELL, CLASS],
      calls: ["capacity.get"],
    },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no alert" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values } = await ctx.ops.call<RecordShape>("record.get", { object: PLACE_BELL, id });
      if (values.active !== true) return [];
      return (await hasPlace(ctx, text(values.class))) ? [{ record: id, message: "open" }] : [];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "placeAlert", sends));
  },
});

/** What someone holds is used up or over, or it is not for them yet: the same every week, until they do something about it. */
const TOLD_ONCE = new Set(["noUsesLeft", "notCovered", "needs", "ages", "birthDate"]);

/**
 * Whether the week before was refused for the same reason, told then: `lastReason` is in the change
 * only when it became another one, and a week that was booked clears it.
 */
function toldAlready(event: AutomationEvent, why: string | undefined): boolean {
  if (!why || !TOLD_ONCE.has(why)) return false;
  const diff = event.change?.diff ?? {};
  if (!("lastReason" in diff)) return true;
  const before = text(diff.lastReason?.before);
  return before !== null && weeklyWord(before)?.why === why;
}

export const weeklyBooking = defineAutomation({
  label: "Weekly booking not booked, or nearly out of classes",
  description:
    "When a class someone has every week could not be booked, went on its waiting list or was at " +
    "another time this week, emails them why (once, not every week, while nothing they hold " +
    "covers it or they are without what it needs); and when it was booked with a pass that has two " +
    "classes left, says so. Routine email: Weekly bookings.",
  trigger: { type: "fieldChanged", object: REPEAT, field: "lastAt" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Read what came of it", reads: [REPEAT], calls: ["repeat.left"] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no weekly booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values } = await ctx.ops.call<RecordShape>("record.get", { object: REPEAT, id });
      if (text(values.state) !== "active" || !text(values.lastClass)) return [];
      const reason = text(values.lastReason);
      const weekday = weekdayKey(values);
      if (!weekday) return [];
      if (reason) {
        const said = weeklyWord(reason);
        if (!said || toldAlready(event, said.why)) return [];
        return [
          { record: id, message: said.message, values: { weekday, why: said.why ?? "other" } },
        ];
      }
      const { left } = await ctx.ops.call<{ left: number | null }>("repeat.left", {
        object: REPEAT,
        id,
      });
      return left === 2
        ? [{ record: id, message: "twoLeft", values: { weekday, why: "other" } }]
        : [];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "weekly", sends));
  },
});

export const weeklyClassMoved = defineAutomation({
  label: "Weekly booking's class moved",
  description:
    "When a class someone has every week is no longer on at its time, asks them whether to book " +
    "the new time every week, or tells them it has finished. Nothing is booked until they say. " +
    "Routine email: Weekly bookings.",
  trigger: { type: "fieldChanged", object: REPEAT, field: "state", to: "asking" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Read the new time", reads: [REPEAT] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no weekly booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values } = await ctx.ops.call<RecordShape>("record.get", { object: REPEAT, id });
      const weekday = weekdayKey(values);
      if (text(values.state) !== "asking" || !weekday) return [];
      const message = values.newWeekday == null ? "over" : "newTime";
      return [{ record: id, message, values: { weekday, why: "other" } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "weekly", sends));
  },
});

/**
 * Several runs for one class within a moment are told once (ADR 0572): each run takes the class's
 * turn in the pack's storage (`claimTurn`), waits for things to settle, and only the run that took
 * the turn last tells, with what is true then. A run never loses the turn without a later run
 * holding it, so the last change is always told. The turn is given up only after the send
 * (`releaseTurn`, its own step): a compose or send step retried after a failure still holds it.
 */
async function claimTurn<T extends Record<string, unknown>>(
  ctx: ExtensionContext,
  key: string,
  runId: string,
  merge: (before: T | null) => T,
): Promise<void> {
  const before = await ctx.storage.get<T & { turn: string }>(key);
  await ctx.storage.set(key, { ...merge(before), turn: runId });
}

/** What this run noted, while it still holds the turn; null when a later run took it. */
async function heldTurn<T>(
  ctx: ExtensionContext,
  key: string,
  runId: string,
): Promise<(T & { turn: string }) | null> {
  const held = await ctx.storage.get<T & { turn: string }>(key);
  return held?.turn === runId ? held : null;
}

/** Gives the turn up after telling, unless a later run has taken it meanwhile. */
async function releaseTurn(ctx: ExtensionContext, key: string, runId: string): Promise<void> {
  if (await heldTurn(ctx, key, runId)) await ctx.storage.delete(key);
}

// --- A change or a cancellation by the gym ------------------------------------------------------

/** Bookings that a change to their class concerns: with a place, held while paying, or waiting. */
const LIVE = ["booked", "pending", "waiting"];

/** What the changes to a class since it was last told add up to (kept in the pack's storage). */
interface ClassChange extends Record<string, unknown> {
  /** Its start before the first change not yet told. */
  startsBefore: string | null;
  time: boolean;
  end: boolean;
  room: boolean;
}

export const classChanged = defineAutomation({
  label: "Class time or room changed",
  description:
    "When staff change a scheduled class's time, day, end or room (one class, or a series from a " +
    "date), emails everyone booked or waiting what it is now, with an updated add-to-calendar " +
    "file; several changes within two minutes make one email. A change of {term:staffmember} is told by " +
    "its own automation, when the {term:business} chose to. " +
    "Routine email: Class changes.",
  trigger: { type: "record", object: CLASS, on: ["updated"], includeBulk: true },
  conditions: { field: "state", op: "eq", value: "scheduled" },
  // Each change its own run: a coach swap then a new time a moment later must not coalesce into
  // one run that sees only the swap. The runs then agree among themselves which tells (claimTurn).
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "note", label: "Note what changed" },
    { name: "settle", kind: "sleep", duration: SETTLE },
    { name: "compose", label: "Read who is booked or waiting", reads: [BOOKING, CLASS] },
    { name: "send", label: "Email each {term:customer} (and their guardians)" },
    { name: "release", label: "Give up the class's turn" },
  ],
  async run(event, step, ctx) {
    const classId = event.record?.id;
    const diff = event.change?.diff ?? {};
    const changed = { time: "startsAt" in diff, end: "endsAt" in diff, room: "room" in diff };
    // A coach swap (coachChanged's), the places or the notes: nothing to tell here.
    if (!classId || (!changed.time && !changed.end && !changed.room)) {
      return { skipped: "no time or room change" };
    }
    const key = `changed:${classId}`;
    await step.do("note", () =>
      claimTurn<ClassChange>(ctx, key, chainOf(event), (before) => ({
        startsBefore: before ? before.startsBefore : text(diff.startsAt?.before),
        time: Boolean(before?.time) || changed.time,
        end: Boolean(before?.end) || changed.end,
        room: Boolean(before?.room) || changed.room,
      })),
    );
    await step.sleep("settle", SETTLE);
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      // A later change took the turn: it tells, with everything changed since.
      const told = await heldTurn<ClassChange>(ctx, key, chainOf(event));
      if (!told) return [];
      const cls = await classFacts(ctx, classId);
      if (cls?.state !== "scheduled") return [];
      const before = told.startsBefore;
      const moved = told.time && (!before || Date.parse(before) !== Date.parse(cls.startsAt ?? ""));
      // Changed and changed back: nothing to tell.
      if (!moved && !told.end && !told.room) return [];
      const bookings = await bookingsOf(ctx, classId, LIVE);
      return bookings.map((booking) => {
        const waiting = text(booking.values.state) === "waiting";
        return {
          record: booking.id,
          message: isGuests(booking) ? "guest" : "changed",
          values: {
            moved,
            notMoved: !moved,
            ...(moved && before ? { before } : {}),
            endChanged: told.end,
            roomChanged: told.room,
            stays: waiting ? "waiting" : "booking",
            keep: !waiting,
          },
        };
      });
    });
    const sent = sends.length
      ? await step.do("send", () => sendAll(ctx, "change", sends))
      : { sent: 0 };
    await step.do("release", () => releaseTurn(ctx, key, chainOf(event)));
    return sent;
  },
});

/** Who took a class before the changes to it since it was last told. */
interface CoachChange extends Record<string, unknown> {
  coachBefore: string | null;
}

export const coachChanged = defineAutomation({
  label: "{Term:staffmember} of a class changed",
  description:
    "When somebody else takes a scheduled class, emails everyone booked who takes it now, only " +
    "when the {term:business} chose to tell them (Tell people booked when the {term:staffmember} changes: off to " +
    "begin with). Several changes within two minutes make one email, and one changed back makes " +
    "none. Routine email: {Term:staffmember} changes.",
  trigger: { type: "record", object: CLASS, on: ["updated"], includeBulk: true },
  conditions: { field: "state", op: "eq", value: "scheduled" },
  // Each change its own run, as a time or room change's: the runs agree which tells (claimTurn).
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    {
      name: "note",
      label: "Note who took it before, if people are told",
      calls: ["extensionSettings.list"],
    },
    { name: "settle", kind: "sleep", duration: SETTLE },
    { name: "compose", label: "Read who is booked", reads: [BOOKING, CLASS] },
    { name: "send", label: "Email each {term:customer} (and their guardians)" },
    { name: "release", label: "Give up the class's turn" },
  ],
  async run(event, step, ctx) {
    const classId = event.record?.id;
    const swap = event.change?.diff?.staffMember;
    if (!classId || !swap) return { skipped: "no change of who takes it" };
    const key = `coach:${classId}`;
    const telling = await step.do("note", async () => {
      if ((await settings(ctx)).tellCoachChange !== true) return false;
      await claimTurn<CoachChange>(ctx, key, chainOf(event), (before) => ({
        coachBefore: before ? before.coachBefore : text(swap.before),
      }));
      return true;
    });
    if (!telling) return { skipped: "people booked are not told" };
    await step.sleep("settle", SETTLE);
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const told = await heldTurn<CoachChange>(ctx, key, chainOf(event));
      if (!told) return [];
      const cls = await classFacts(ctx, classId);
      // Started, called off, changed back, or nobody takes it now: nothing to tell.
      if (cls?.state !== "scheduled" || !cls.staffMember) return [];
      if (!cls.startsAt || Date.parse(cls.startsAt) <= Date.now()) return [];
      if (cls.staffMember === told.coachBefore) return [];
      const bookings = await bookingsOf(ctx, classId, ["booked"]);
      return bookings.map((booking) => ({
        record: booking.id,
        message: isGuests(booking) ? "guest" : "changed",
        values: {},
      }));
    });
    const sent = sends.length
      ? await step.do("send", () => sendAll(ctx, "coachChange", sends))
      : { sent: 0 };
    await step.do("release", () => releaseTurn(ctx, key, chainOf(event)));
    return sent;
  },
});

/** An order as order.get answers, the parts read here. */
interface OrderShape {
  state: string;
  paid?: number;
}

export const classCancelled = defineAutomation({
  label: "Class cancelled by the {term:business}",
  description:
    "When the {term:business} cancels a class (staff, a closure, or a series ended), emails everyone whose " +
    "booking it cancelled: the class, the reason, that nothing was used from their membership or " +
    "pass, and for a paid drop-in that the money goes back to their card once approved. Routine " +
    "email: Class cancellations.",
  trigger: {
    type: "fieldChanged",
    object: CLASS,
    field: "state",
    from: "scheduled",
    to: "cancelled",
    includeBulk: true,
  },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Read the bookings the cancel cancelled, and the next class like it",
      reads: [BOOKING, CLASS, CLASS_TYPE],
      calls: ["order.get"],
    },
    { name: "send", label: "Email each {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const classId = event.record?.id;
    if (!classId) return { skipped: "no class" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const cls = await classFacts(ctx, classId);
      if (cls?.state !== "cancelled") return [];
      const bookings = (await bookingsOf(ctx, classId, ["cancelled_by_us"])).filter(
        (booking) => !isGuests(booking),
      );
      const next = bookings.length ? await nextLike(ctx, cls) : null;
      // Whether each drop-in's money was taken (its order paid), read once per order.
      const paid = new Map<string, boolean>();
      for (const booking of bookings) {
        const order = text(booking.values.dropInOrder);
        if (order && !paid.has(order)) {
          const found = await ctx.ops
            .call<OrderShape>("order.get", { id: order })
            .catch(() => null);
          paid.set(order, (found?.paid ?? 0) > 0);
        }
      }
      return bookings.map((booking) => {
        const order = text(booking.values.dropInOrder);
        // Cancelled late before the class was, with part of the price, or all of it, back as credit.
        const credit = Number(booking.values.missCredit ?? 0);
        const back =
          credit <= 0 ? "refund" : credit < Number(booking.values.dropInPrice) ? "rest" : "credit";
        const money = order ? (paid.get(order) ? back : "unpaid") : "membership";
        return {
          record: booking.id,
          message: "cancelled",
          values: { money, ...(next ? { next } : {}) },
        };
      });
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "cancellation", sends));
  },
});

/**
 * When the next class like a cancelled one is, at the same location, that {term:customers} may book;
 * null when none is.
 */
async function nextLike(
  ctx: ExtensionContext,
  cls: Pick<ClassFacts, "classType" | "location" | "startsAt">,
): Promise<string | null> {
  if (!cls.classType) return null;
  const now = new Date().toISOString();
  const after = cls.startsAt && cls.startsAt > now ? cls.startsAt : now;
  const kind = await ctx.ops
    .call<RecordShape>("record.get", { object: CLASS_TYPE, id: cls.classType })
    .catch(() => null);
  if (!kind || kind.values.staffOnly === true) return null;
  const { items } = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
    object: CLASS,
    filter: {
      and: [
        { field: "classType", op: "eq", value: cls.classType },
        { field: "state", op: "eq", value: "scheduled" },
        { field: "startsAt", op: "gt", value: after },
        ...(cls.location ? [{ field: "location", op: "eq", value: cls.location }] : []),
      ],
    },
    sort: { field: "startsAt", direction: "asc" },
    limit: 1,
  });
  return text(items[0]?.values.startsAt);
}

// --- A late cancel or a no-show ------------------------------------------------------------------

export const missSettled = defineAutomation({
  label: "Late cancel or no-show",
  description:
    "Once a class has started (a no-show, half an hour after it ends), emails whoever cancelled " +
    "late or did not come what it cost: a fee, one of their free ones, or, where too many stop " +
    "people booking ahead, the class it used. Nothing for one that doesn't count, and nothing " +
    "when the {term:business} has set none of these. Routine email: Late cancels and no-shows.",
  trigger: {
    type: "fieldChanged",
    object: BOOKING,
    field: "missOutcome",
    to: { in: ["fee", "free", "used"] },
    includeBulk: true,
  },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Read what it came to",
      reads: [BOOKING, MAKEUP],
      calls: ["extensionSettings.list"],
    },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const booking = await ctx.ops
        .call<RecordShape>("record.get", { object: BOOKING, id })
        .catch(() => null);
      // As it stands now: let off, or put right, since the run began is not told.
      const miss = booking && missOf(booking.values);
      if (!miss || !["fee", "free", "used"].includes(miss.outcome)) return [];
      if (miss.outcome === "used" && !(await tooManyStops(ctx))) return [];
      const late = miss.kind === "late";
      // Cancelled for a make-up class (ADR 2422): they keep that, and the class is not back as well.
      const { items } = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
        object: MAKEUP,
        filter: { field: "missed", op: "eq", value: id },
        limit: 1,
      });
      const makeUp = items.length > 0;
      const free = miss.outcome === "free";
      return [
        {
          record: id,
          message: "settled",
          values: {
            late,
            noShow: !late,
            free: free && !makeUp,
            freeOnly: free && makeUp,
            used: miss.outcome === "used" && !makeUp,
            makeUp,
          },
        },
      ];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "missed", sends));
  },
});

/** Whether the business stops people booking ahead after too many. */
async function tooManyStops(ctx: ExtensionContext): Promise<boolean> {
  return typeof (await settings(ctx)).missedMost === "number";
}

// --- The reminder -------------------------------------------------------------------------------

export const classReminder = defineAutomation({
  label: "Class reminder",
  description:
    "Before each scheduled class (3 hours by default: the class type's reminder, else the " +
    "organisation's), emails everyone booked into it a reminder of the time and room, and a " +
    "visitor who paid for a place that staff have not yet confirmed. Routine email: Class " +
    "reminders.",
  trigger: {
    type: "dateRelative",
    object: CLASS,
    field: "startsAt",
    minutesBefore: { field: "classType.reminderMinutes", setting: "reminderMinutes" },
  },
  conditions: { field: "state", op: "eq", value: "scheduled" },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Read who is booked, and when a place nobody checks in to is given away",
      reads: [BOOKING, CLASS],
      calls: ["state.ahead"],
    },
    { name: "send", label: "Email each {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const classId = event.record?.id;
    if (!classId) return { skipped: "no class" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const cls = await classFacts(ctx, classId);
      // Cancelled (or done) since the run began: no reminder.
      if (cls?.state !== "scheduled") return [];
      // Run late for a class already started: no reminder.
      if (cls.startsAt && Date.parse(cls.startsAt) <= Date.now()) return [];
      // Booked; and a visitor's paid place held for staff to settle (the host sends nothing
      // about a hold nobody paid for).
      const bookings = (await bookingsOf(ctx, classId, ["booked", "pending"])).filter(
        (b) => text(b.values.state) === "booked" || !text(b.values.person),
      );
      const given = await givenAwayAt(
        ctx,
        bookings.filter((b) => text(b.values.state) === "booked").map((b) => b.id),
      );
      return bookings.map((b) => {
        const message = isGuests(b) ? "guest" : "reminder";
        const by = given.get(b.id);
        return by
          ? { record: b.id, message, values: { by, early: true } }
          : { record: b.id, message };
      });
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "reminder", sends));
  },
});

// --- A place given away (stage 173, ADR 2331) ---------------------------------------------------

export const placeGivenAway = defineAutomation({
  label: "Place given away",
  description:
    "When somebody has not checked in by the time the {term:business} gives places away, tells " +
    "them and their parents or guardians that theirs has gone, and whether it counts as a " +
    "no-show. Routine email: Places given away.",
  trigger: {
    type: "fieldChanged",
    object: BOOKING,
    field: "state",
    from: "booked",
    to: { in: [GIVEN_AWAY, NO_SHOW_GIVEN] },
    includeBulk: true,
  },
  // At once: they may be on their way.
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check the place is still given away", reads: [BOOKING] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const booking = await ctx.ops
        .call<RecordShape>("record.get", { object: BOOKING, id })
        .catch(() => null);
      const state = text(booking?.values.state);
      // Let back in at the desk since: nothing to tell.
      if (!booking || (state !== GIVEN_AWAY && state !== NO_SHOW_GIVEN)) return [];
      // Whoever brings a guest, and the guest, hear it from the host (stage 181).
      if (isGuests(booking)) return [];
      return [{ record: id, message: "given", values: { counts: state === NO_SHOW_GIVEN } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "placeGiven", sends));
  },
});

// --- Staff: a class with too few people (stage 173, ADR 2332) ------------------------------------

export const smallClassAsked = defineAutomation({
  label: "Too few people on a class",
  description:
    "At the time the {term:business} looks at how many are booked, when a class has fewer than it " +
    "needs and staff are asked, tells the admins in the app, so someone calls it off or keeps it. " +
    "Nothing where such a class is cancelled by itself.",
  trigger: {
    type: "dateRelative",
    object: CLASS,
    field: "startsAt",
    minutesBefore: { field: "classType.smallClassMinutes", setting: "smallClassMinutes" },
  },
  conditions: { field: "state", op: "eq", value: "scheduled" },
  steps: [
    { name: "check", label: "Count who is booked", reads: [CLASS], calls: ["state.ahead"] },
    {
      name: "notify",
      label: "Tell the admins",
      notifies: [
        {
          to: "admins",
          message: "Too few people booked: {record}",
          body: "Call it off or keep it, on Today.",
        },
      ],
    },
  ],
  async run(event, step, ctx) {
    const classId = event.record?.id;
    if (!classId) return { skipped: "no class" };
    const booked = await step.do("check", async () => {
      const cls = await classFacts(ctx, classId);
      if (!cls?.startsAt || Date.parse(cls.startsAt) <= Date.now()) return null;
      const [small] = await smallOf(ctx, [classId]);
      return small && !small.byItself && small.has < small.needs ? small.has : null;
    });
    if (booked === null) return { notified: false };
    await step.do("notify", () =>
      ctx.notify("admins", {
        title: "Too few people booked: {record}",
        body: `${booked} booked. Call it off or keep it, on Today.`,
        link: "record",
      }),
    );
    return { notified: true, booked };
  },
});

// --- A drop-in's payment and refund --------------------------------------------------------------

export const dropInOrder = defineAutomation({
  label: "Drop-in paid or refunded",
  description:
    "When a visitor pays for a class that staff still have to confirm (their address matches " +
    "several people on file), emails them at the order's address that their place is held; when " +
    "the refund of a paid drop-in has been made, emails the person who paid that their money is " +
    "back. Routine email: Drop-in payments and refunds.",
  trigger: {
    type: "fieldChanged",
    object: "order",
    field: "state",
    to: { in: ["paid", "refunded"] },
  },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Find the drop-in the order paid for",
      reads: [BOOKING],
      calls: ["order.get"],
    },
    { name: "send", label: "Email the person who paid" },
  ],
  async run(event, step, ctx) {
    const orderId = event.record?.id;
    if (!orderId) return { skipped: "no order" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const found = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
        object: BOOKING,
        filter: { field: "dropInOrder", op: "eq", value: orderId },
        limit: 10,
      });
      // An order of something else: not ours to tell.
      const booking = found.items[0];
      if (!booking) return [];
      const order = await ctx.ops.call<OrderShape>("order.get", { id: orderId });
      // About the order (D3): the host sends it to the address that paid.
      if (order.state === "refunded") return [{ record: orderId, message: "refunded" }];
      // Paid, and still held with no Person: staff settle whose it is (ADR 0560). A booking
      // that became booked with its Person is told by bookingConfirmed instead.
      if (text(booking.values.state) !== "pending" || text(booking.values.person)) return [];
      return [{ record: orderId, message: "held" }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "dropIn", sends));
  },
});

// --- Staff: classes with no attendance taken ----------------------------------------------------

export const noAttendanceTaken = defineAutomation({
  label: "No attendance taken",
  description:
    "An hour after a class ends, when people were booked but nobody on it was ticked as come or " +
    "marked as not come, tells the admins in the app, so someone takes the list (no-shows are " +
    "only written for a class whose list was taken).",
  trigger: { type: "dateRelative", object: CLASS, field: "endsAt", minutesAfter: 60 },
  conditions: { field: "state", op: "eq", value: "scheduled" },
  steps: [
    { name: "check", label: "Count who was booked and who was marked", reads: [BOOKING] },
    {
      name: "notify",
      label: "Tell the admins",
      notifies: [
        {
          to: "admins",
          message: "No attendance taken: {record}",
          body: "Nobody on this class was ticked as come or marked as not come.",
        },
      ],
    },
  ],
  async run(event, step, ctx) {
    const classId = event.record?.id;
    if (!classId) return { skipped: "no class" };
    const counts = await step.do("check", async () => {
      // A place given away was looked at: nobody forgot the list.
      const marked = await bookingsOf(ctx, classId, [
        "attended",
        "no_show",
        GIVEN_AWAY,
        NO_SHOW_GIVEN,
      ]);
      if (marked.length) return { booked: 0, marked: marked.length };
      const booked = await bookingsOf(ctx, classId, ["booked"]);
      return { booked: booked.length, marked: 0 };
    });
    if (counts.marked || !counts.booked) return { notified: false, ...counts };
    await step.do("notify", () =>
      ctx.notify("admins", {
        title: "No attendance taken: {record}",
        body: `${counts.booked} booked, nobody ticked as come or marked as not come.`,
        link: "record",
      }),
    );
    return { notified: true, ...counts };
  },
});

// --- Staff: words for a coach's page to check (stage 186) ---------------------------------------

export const coachWordsWaiting = defineAutomation({
  label: "{Term:staffmember} wrote words to check",
  description:
    "When a {term:staffmember} writes what their page says about them and the {term:business} checks " +
    "those first, tells the admins in the app, so somebody reads them. {Term:customers} read the " +
    "page as it was until then.",
  trigger: { type: "fieldChanged", object: STAFF_MEMBER, field: "bioWaiting" },
  conditions: { field: "bioWaiting", op: "is_not_null" },
  steps: [
    {
      name: "notify",
      label: "Tell the admins",
      notifies: [
        {
          to: "admins",
          message: "Check what {record} wrote for their page",
          body: "Nobody outside reads it until somebody has checked it.",
        },
      ],
    },
  ],
  async run(event, step, ctx) {
    if (!event.record?.id) return { skipped: "no profile" };
    await step.do("notify", () =>
      ctx.notify("admins", {
        title: "Check what {record} wrote for their page",
        body: "Nobody outside reads it until somebody has checked it.",
        link: "record",
      }),
    );
    return { notified: true };
  },
});

// --- Feedback after a class (stage 29 step 5, decision 4) ---------------------------------------

export const feedbackAfterClass = defineAutomation({
  label: "Feedback after a class",
  description:
    "A few hours after a {term:customer} is ticked as come (the feedback setting, 3 hours by default), " +
    "when a feedback form is chosen, emails them (or a child's parents or guardians) a link to " +
    "it that works once and for a week. The host makes the link, sends it at most once a month " +
    "to a {term:customer}, and never to someone who stopped these emails. Routine email: Feedback after " +
    "a class.",
  trigger: {
    type: "dateRelative",
    object: BOOKING,
    field: "markedAt",
    minutesAfter: { setting: "feedbackMinutes" },
  },
  conditions: { field: "state", op: "eq", value: "attended" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check a feedback form is chosen and they came", reads: [BOOKING] },
    { name: "send", label: "Email the {term:customer} (or their guardians) the form's link" },
  ],
  async run(event, step, ctx) {
    const bookingId = event.record?.id;
    if (!bookingId) return { skipped: "no booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      // No form chosen: nobody is asked. Which form, and whether the member may be asked, is the
      // host's to read again when it makes the link.
      if (!text((await settings(ctx)).feedbackForm)) return [];
      const booking = await ctx.ops
        .call<RecordShape>("record.get", { object: BOOKING, id: bookingId })
        .catch(() => null);
      // Unticked since: not asked.
      if (text(booking?.values.state) !== "attended") return [];
      return [{ record: bookingId, message: "ask" }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "feedback", sends));
  },
});

/**
 * Whether a change to a one to one or a room booking is it becoming booked: made booked, or held
 * and now paid for. One made held and paid for before its creation's run reads it is told by its
 * payment's run, so each gets one message.
 */
export function becameBooked(
  change: { action: string; diff: Record<string, { before: unknown; after: unknown }> } | undefined,
  values: Record<string, unknown>,
): boolean {
  if (!change || change.action === "created") {
    return !text(values.paidOrder) || Boolean(text(values.movedFrom));
  }
  return change.diff.state?.before === "pending" && change.diff.state.after === "booked";
}

// --- One to ones (stage 152) --------------------------------------------------------------------

const APPOINTMENT = "bookings.appointment";
const SERVICE = "bookings.service";

/** A one to one still to come in one of `states`, and whether it is by video; null otherwise. */
async function oneToOne(
  ctx: ExtensionContext,
  id: string,
  states: string[],
): Promise<{ values: Record<string, unknown>; video: boolean } | null> {
  const found = await ctx.ops
    .call<RecordShape>("record.get", { object: APPOINTMENT, id })
    .catch(() => null);
  const values = found?.values;
  if (!values || !states.includes(text(values.state) ?? "")) return null;
  // One put in after the fact, or a run that came late: nobody is told of what has been.
  if (Date.parse(text(values.startsAt) ?? "") <= Date.now()) return null;
  const service = await ctx.ops
    .call<RecordShape>("record.get", { object: SERVICE, id: text(values.service) })
    .catch(() => null);
  return { values, video: service?.values.video === true };
}

/** Whether a weekly one to one left just two sessions on the pass that paid for it. */
async function leavesTwo(ctx: ExtensionContext, values: Record<string, unknown>): Promise<boolean> {
  const holder = text(values.holder);
  if (!text(values.weekly) || !holder) return false;
  const { items } = await ctx.ops.call<{ items: { id: string; left: number | null }[] }>(
    "allowance.options",
    {
      object: APPOINTMENT,
      personId: text(values.person),
      values: {
        service: values.service,
        lengthOption: values.lengthOption,
        startsAt: values.startsAt,
        timezone: values.timezone,
        ...(values.location ? { location: values.location } : {}),
      },
    },
  );
  return items.find((o) => o.id === holder)?.left === 2;
}

export const oneToOneBooked = defineAutomation({
  label: "One to one booked or moved",
  description:
    "When a one to one is booked or moved (by the {term:customer}, a parent or staff), emails the " +
    "{term:customer} and their parents or guardians what, when, where and who with, with an " +
    "add-to-calendar file. Routine email: One to one confirmations.",
  // Updated too: one paid for in the app is booked when its payment is verified (stage 171).
  trigger: { type: "record", object: APPOINTMENT, on: ["created", "updated"] },
  conditions: { field: "state", op: "eq", value: "booked" },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Check it is still booked",
      reads: [APPOINTMENT, SERVICE],
    },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id || !becameBooked(event.change, event.record?.data ?? {})) {
      return { skipped: "not a new one to one" };
    }
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const found = await oneToOne(ctx, id, ["booked"]);
      if (!found) return [];
      const moved = Boolean(text(found.values.movedFrom));
      const twoLeft = await leavesTwo(ctx, found.values);
      // One booked by a time kept every week was told when it was kept; only a week that leaves
      // two on the pass says so.
      if (text(found.values.weekly) && !moved && !twoLeft) return [];
      const message = moved ? "moved" : "booked";
      return [{ record: id, message, values: { video: found.video, twoLeft } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneConfirmation", sends));
  },
});

export const oneToOneChanged = defineAutomation({
  label: "One to one changed by the {term:business}",
  description:
    "When staff change who gives a booked one to one, emails the {term:customer} and their parents " +
    "or guardians what it is now. Routine email: One to one changes.",
  trigger: { type: "fieldChanged", object: APPOINTMENT, field: "staffMember", includeBulk: true },
  conditions: { field: "state", op: "eq", value: "booked" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check it is still booked", reads: [APPOINTMENT, SERVICE] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no one to one" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const found = await oneToOne(ctx, id, ["booked"]);
      if (!found) return [];
      // Standing in for one who is away (stage 174, ADR 2346), or changed by staff as before.
      const message = text(found.values.cover) === "stand_in" ? "standIn" : "changed";
      return [{ record: id, message, values: { video: found.video } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneChange", sends));
  },
});

export const oneToOneAsked = defineAutomation({
  label: "One to one with nobody to take it",
  description:
    "When the {term:staffmember} of a booked one to one is away and staff ask the {term:customer} " +
    "to pick another time, emails them and their parents or guardians. Routine email: One to " +
    "one changes.",
  trigger: { type: "fieldChanged", object: APPOINTMENT, field: "cover", to: "asked" },
  conditions: { field: "state", op: "eq", value: "booked" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check it is still booked", reads: [APPOINTMENT, SERVICE] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no one to one" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const found = await oneToOne(ctx, id, ["booked"]);
      if (!found || text(found.values.cover) !== "asked") return [];
      return [{ record: id, message: "asked", values: { video: found.video } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneChange", sends));
  },
});

/** Paid by card in the app (stage 171): the refund is the host's to ask for, not the desk's. */
const paidByCard = (v: Record<string, unknown>) => Boolean(text(v.paidOrder) && text(v.paidAt));

export const oneToOneCancelled = defineAutomation({
  label: "One to one cancelled by the {term:business}",
  description:
    "When the {term:business} cancels a one to one, emails the {term:customer} and their parents or " +
    "guardians, and says what they get back. One the {term:customer} cancelled themselves sends " +
    "nothing. Routine email: One to one cancellations.",
  trigger: {
    type: "fieldChanged",
    object: APPOINTMENT,
    field: "state",
    from: "booked",
    to: "cancelled_by_us",
    includeBulk: true,
  },
  connections: [MAIL],
  steps: [
    {
      name: "compose",
      label: "Read what was cancelled",
      reads: [APPOINTMENT, SERVICE, FREE_SESSION],
    },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no one to one" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const found = await oneToOne(ctx, id, ["cancelled_by_us"]);
      if (!found) return [];
      const v = found.values;
      const paid = v.paidOtherwise === true || Boolean(text(v.paidAt));
      const money = paidByCard(v)
        ? "refund"
        : paid
          ? "paid"
          : v.owes === true
            ? "unpaid"
            : "returned";
      const free = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
        object: FREE_SESSION,
        filter: {
          and: [
            { field: "cancelled", op: "eq", value: id },
            { field: "state", op: "neq", value: "taken_off" },
          ],
        },
        limit: 1,
      });
      const values = { video: false, money, free: free.items.length > 0 };
      return [{ record: id, message: "cancelled", values }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneCancellation", sends));
  },
});

export const oneToOneReminder = defineAutomation({
  label: "One to one reminder",
  description:
    "Before each booked one to one (24 hours by default), emails the {term:customer} and their " +
    "parents or guardians a reminder. Routine email: One to one reminders.",
  trigger: {
    type: "dateRelative",
    object: APPOINTMENT,
    field: "startsAt",
    minutesBefore: { setting: "appointmentReminderMinutes" },
  },
  conditions: { field: "state", op: "eq", value: "booked" },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check it is still booked", reads: [APPOINTMENT, SERVICE] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no one to one" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const found = await oneToOne(ctx, id, ["booked"]);
      return found ? [{ record: id, message: "reminder", values: { video: found.video } }] : [];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneReminder", sends));
  },
});

// --- Rooms (stage 158) ----------------------------------------------------------------------------

const ROOM_BOOKING = "bookings.roombooking";

/** A room booking still to come in `state`; null otherwise. */
async function roomBookingIn(
  ctx: ExtensionContext,
  id: string,
  state: string,
): Promise<Record<string, unknown> | null> {
  const found = await ctx.ops
    .call<RecordShape>("record.get", { object: ROOM_BOOKING, id })
    .catch(() => null);
  const values = found?.values;
  if (!values || text(values.state) !== state) return null;
  // One put in after the fact, or a run that came late: nobody is told of what has been.
  return Date.parse(text(values.startsAt) ?? "") > Date.now() ? values : null;
}

export const roomBooked = defineAutomation({
  label: "Room booked or moved",
  description:
    "When a room is booked or moved (by the {term:customer}, a parent or staff), emails the " +
    "{term:customer} and their parents or guardians which and when, with an add-to-calendar " +
    "file. Routine email: Room booking confirmations.",
  // Updated too: one paid for in the app is booked when its payment is verified (stage 171).
  trigger: { type: "record", object: ROOM_BOOKING, on: ["created", "updated"] },
  conditions: { field: "state", op: "eq", value: "booked" },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Check it is still booked", reads: [ROOM_BOOKING] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id || !becameBooked(event.change, event.record?.data ?? {})) {
      return { skipped: "not a new room booking" };
    }
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const values = await roomBookingIn(ctx, id, "booked");
      if (!values) return [];
      return [{ record: id, message: text(values.movedFrom) ? "moved" : "booked" }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "roomConfirmation", sends));
  },
});

export const roomCancelled = defineAutomation({
  label: "Room booking cancelled by the {term:business}",
  description:
    "When the {term:business} cancels a room someone booked, emails the {term:customer} and " +
    "their parents or guardians, and says what they get back. One the {term:customer} " +
    "cancelled themselves sends nothing. Routine email: Room booking cancellations.",
  trigger: {
    type: "fieldChanged",
    object: ROOM_BOOKING,
    field: "state",
    from: "booked",
    to: "cancelled_by_us",
    includeBulk: true,
  },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Read what was cancelled", reads: [ROOM_BOOKING] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no room booking" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const v = await roomBookingIn(ctx, id, "cancelled_by_us");
      if (!v) return [];
      const money = paidByCard(v)
        ? "refund"
        : text(v.paidAt)
          ? "paid"
          : text(v.holder)
            ? "returned"
            : "unpaid";
      return [{ record: id, message: "cancelled", values: { money } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "roomCancellation", sends));
  },
});

// --- Make-up classes (stage 182) ------------------------------------------------------------------

const DAY = 86_400_000;
/** The most make-ups one morning's run reads for each day: more than any gym has end in one. */
const MAKE_UP_PAGE = 100;
const MAKE_UP_PAGES = 20;

/** The unused make-ups whose last moment is in [from, to). */
async function unusedMakeUps(ctx: ExtensionContext, from: string, to: string): Promise<string[]> {
  const unused: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAKE_UP_PAGES; page += 1) {
    const list: { items: RecordShape[]; nextCursor?: string | null } = await ctx.ops.call(
      "record.list",
      {
        object: MAKEUP,
        filter: {
          and: [
            { field: "state", op: "eq", value: "ready" },
            { field: "until", op: "gte", value: from },
            { field: "until", op: "lt", value: to },
          ],
        },
        sort: { field: "until", direction: "asc" },
        limit: MAKE_UP_PAGE,
        ...(cursor ? { cursor } : {}),
      },
    );
    if (list.items.length) {
      const counted = await ctx.ops.call<{
        items: { id: string; period?: { left?: number | null } | null }[];
      }>("allowance.list", { object: MAKEUP, ids: list.items.map((one) => one.id) });
      const used = new Set(counted.items.filter((c) => c.period?.left === 0).map((c) => c.id));
      unused.push(...list.items.map((one) => one.id).filter((id) => !used.has(id)));
    }
    cursor = list.nextCursor ?? null;
    if (!cursor) break;
  }
  return unused;
}

export const makeUpEnding = defineAutomation({
  label: "Tell people their make-up class is running out",
  description:
    "Every morning, emails each {term:customer} (and their parents or guardians) who has a make-up " +
    "class they haven't used: one that ends in 3 days, with a link to book, and one that ended " +
    "yesterday, to say it is gone. Routine email: Make-up classes running out.",
  trigger: { type: "schedule", cron: "0 9 * * *" },
  connections: [MAIL],
  steps: [
    {
      name: "decide",
      label: "Find the unused make-ups that end in 3 days, or ended yesterday",
      reads: [MAKEUP],
      calls: ["settings.timezone", "allowance.list"],
    },
    { name: "send", label: "Email each {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const found = await step.do("decide", async () => {
      const { timezone } = await ctx.ops.call<{ timezone: string }>("settings.timezone", {});
      const today = event.period?.slice(0, 10) ?? todayIn(timezone);
      const midnight = (days: number) =>
        momentAt(
          new Date(Date.parse(`${today}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10),
          0,
          0,
          timezone,
        );
      return {
        ending: await unusedMakeUps(ctx, midnight(3), midnight(4)),
        ended: await unusedMakeUps(ctx, midnight(-1), midnight(0)),
      };
    });
    if (!found.ending.length && !found.ended.length) return { sent: 0 };
    const about = (ids: string[], message: string): Send[] =>
      ids.map((record) => ({ record, message }));
    const sends = [...about(found.ending, "ending"), ...about(found.ended, "ended")];
    return step.do("send", () => sendAll(ctx, "makeUpEnding", sends));
  },
});

export const bookingsAutomations = {
  roomBooked,
  roomCancelled,
  oneToOneBooked,
  oneToOneChanged,
  oneToOneAsked,
  oneToOneCancelled,
  oneToOneReminder,
  bookingConfirmed,
  waitlistAsked,
  placeRefused,
  waitlistPassedOver,
  weeklyBooking,
  weeklyClassMoved,
  placeFree,
  placeAlert,
  classChanged,
  coachChanged,
  classCancelled,
  missSettled,
  classReminder,
  placeGivenAway,
  smallClassAsked,
  dropInOrder,
  noAttendanceTaken,
  coachWordsWaiting,
  feedbackAfterClass,
  makeUpEnding,
};
