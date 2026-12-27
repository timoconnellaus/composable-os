import { type CoreDatabase, flag } from "@composable-os/db";
import {
  calendarsOf,
  essentialOf,
  formLinkSlotsOf,
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
  parseTemplate,
  RECEIPT_DAILY_CAP,
  ROUTINE_ABOUT_ORDER,
  ROUTINE_MEMBER_SLOT,
  type RoutineMailKindManifest,
  type RoutineMessageManifest,
  type RoutineSlotManifest,
  renderTemplate,
  TEXT_MAX_SEGMENTS,
  TEXT_SENDER_MAX,
  textSegments,
  unroutineText,
  waitlistTimes,
  wrapText,
} from "@composable-os/sdk";
import type { Insertable, Kysely } from "kysely";
import { holderOf } from "../allowance/records.ts";
import { bringSlot } from "../bring/mail.ts";
import { type ContactDecision, contactDecision } from "../contact/decide.ts";
import { type ChoicesInForce, choicesInForce } from "../contact/register.ts";
import { stopLink } from "../contact/stop.ts";
import { addressHash, suppressed } from "../contact/suppression.ts";
import { mailboxKey } from "../customers/limits.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import { staffPrincipal } from "../principals.ts";
import { inProductWords } from "../product.ts";
import { viewColumnOf } from "../records/columns.ts";
import { isTimezone } from "../settings.ts";
import { guardianAnswersFor } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";
import { channelSwitches } from "./kinds.ts";
import {
  type FormLinkPlan,
  LINK_NEEDS_ROUTINE,
  PERSONAL_LINK_PLACEHOLDER,
  planLink,
} from "./links.ts";
import { addressField, CREATED, PRIMARY_ADDRESS, type Standing, valueHash } from "./marks.ts";
import type { PreparedRoutineMail } from "./prepare.ts";
import type { ChannelReach, Reached } from "./reach.ts";
import {
  paidAddress,
  type Recipient,
  receiptRecipientsOf,
  receiptsToday,
  recipientsOf,
  settleReceiptLimit,
  verifiedAddress,
} from "./recipients.ts";
import {
  type Db,
  type Fill,
  fieldSlot,
  markKey,
  packValue,
  type Records,
  staffName,
  text,
  type Values,
  walk,
  zoneOf,
} from "./records.ts";
import { type RoutineMailSettings, siteLink, siteOriginOf } from "./settings.ts";
import { STOP_WORDS, stopScopeOf } from "./stop.ts";

/** The amounts the host works out for a late cancel or a no-show (`cancelRuleFields`). */
const MISS_AMOUNTS: ReadonlySet<string> = new Set(["missFee", "missCredit"]);

/** What the calendar file read, among the slots: checked for an email that carries one. */
const CALENDAR = "$calendar";

/** Why a host kind's email was kept, failed: retried when its occasion is asked for again. */
const NO_EMAIL_CHANNEL = "No email channel is set in Settings → Notification delivery";

/** What a kind's `until` read: no message shows it, so none rests on it. */
const UNTIL = "$until";

/** A value an email showed: object, record, field and the value's hash. */
interface Shown {
  o: string;
  r: string;
  f: string;
  h: string;
}

/** Seconds since 2020: a calendar SEQUENCE that grows with each change (ADR 0572). */
const sequenceNow = () => Math.floor(Date.now() / 1000) - 1_577_836_800;

/** What `prepareRows` needs: the kind, the record, who asked and why the whole send is held. */
export interface Prepare {
  now: string;
  record: string;
  values: Record<string, string | number | boolean> | undefined;
  kindId: string;
  extensionId: string;
  spec: RoutineMailKindManifest;
  messageName: string;
  message: RoutineMessageManifest;
  object: string;
  records: Records;
  recordValues: Values;
  held: string[];
  by: { actor: string; userId: string | null; approved: boolean } | null;
  triggerType: string;
  /** The start of every row's idempotency key: the run's chain, or the host's occasion. */
  keyPrefix: string;
  automationId: string | null;
  runId: string | null;
  connectionId: string | null;
  settings: RoutineMailSettings;
  on: boolean;
  packOn: boolean;
  packSettings: Record<string, unknown>;
  reach: ChannelReach;
}

/** The words a recipient is sent on one channel, from their version (theirs or a guardian's). */
type Version = RoutineMessageManifest | NonNullable<RoutineMessageManifest["guardian"]>;

/** The rows of one send: an email per recipient, then a push and a text where they may go. */
export async function prepareRows(db: Db, p: Prepare): Promise<PreparedRoutineMail> {
  const { now, records, spec, message, object, settings, on, packOn, held, by } = p;
  const record = p.recordValues;
  const none = (): PreparedRoutineMail => ({
    kind: p.kindId,
    off: !on,
    toSend: [],
    done: [],
    phone: [],
    none: true,
  });
  // A receipt (ADR 0724) goes to whoever sent the submission; every other kind to the record's
  // own Person and their live guardians, or a paid order's address.
  const receipt = spec.receipt === true;
  const found = receipt
    ? await receiptRecipientsOf(db, object, record)
    : await recipientsOf(db, records, object, record);
  const { memberName, personId: aboutPersonId } = found;
  let recipients = found.recipients;
  // A personal link (ADR 0723) is for the record's own Person: never an order's address, and
  // never a child's own address when they have a live guardian (the guardian answers for them).
  const [linkSlot] = formLinkSlotsOf(spec);
  if (linkSlot) {
    recipients = recipients.filter((r) => r.rule !== "order" && r.personId);
    if (aboutPersonId && (await guardianAnswersFor(db, aboutPersonId))) {
      recipients = recipients.filter((r) => !r.self);
    }
  }
  if (!recipients.length) return none();
  // The link itself is made once for the send, when the first email that may go asks for it
  // (each email gets its own token below): one stopped or suppressed makes none. A Person asked
  // about this record already, or within the slot's `once` days, is not sent it again.
  let plan: Awaited<ReturnType<typeof planLink>> | null = null;

  // The slots the host fills, once for the record; the pack's values per audience.
  const fill: Fill = { values: {}, problems: [] };
  const site = siteOriginOf(settings.siteOrigin);
  for (const [name, slot] of Object.entries(spec.slots)) {
    // What each slot reads is noted under its name: an email is checked (and an approval clears)
    // for what its own words show, never another recipient's (the third review).
    records.context = name;
    if ("field" in slot) await fieldSlot(records, object, record, name, slot, fill);
    else if ("link" in slot) {
      let link = siteLink(p.packSettings[slot.link], site);
      if (link && slot.withId) {
        const url = new URL(link);
        url.searchParams.set(slot.withId, p.record);
        link = url.toString();
      }
      fill.values[name] = link;
    } else if ("each" in slot) {
      fill.values[name] = await eachSlot(db, records, p.extensionId, name, slot, p.record, fill);
    } else if ("staff" in slot) {
      fill.values[name] = await staffName(db, records, object, record, name, slot, fill);
    } else if ("bring" in slot) {
      const on = slot.setting === undefined || p.packSettings[slot.setting] !== false;
      if (on) await bringSlot(db, records, object, record, name, slot, fill);
      else fill.values[name] = null;
    } else if ("setting" in slot) {
      // A person's own words (`personApproves`), as the business's name is: no record's value.
      const words = text(p.packSettings[slot.setting])?.trim() || null;
      fill.values[name] = words;
      const why = words ? unroutineText(words, slot.max ?? 120) : null;
      if (!words) fill.problems.push({ slot: name, why: `${name} is empty` });
      else if (why) fill.problems.push({ slot: name, why: `${name} holds ${why}` });
    } else if ("business" in slot) {
      // The business's name (ADR 0724): the one a human admin gave in Settings → Messages
      // (routineMail.settings.update, human only), never the general settings others may change.
      const business = settings.senderName?.trim() || null;
      fill.values[name] = business;
      const why = business ? unroutineText(business, TEXT_SENDER_MAX) : null;
      if (!business) {
        fill.problems.push({
          slot: name,
          why: "the business's name is not set (Settings → Messages)",
        });
      } else if (why) fill.problems.push({ slot: name, why: `${name} holds ${why}` });
    }
  }
  const zoneFor = async (slot: RoutineSlotManifest) =>
    "at" in slot && slot.zone ? zoneOf(await walk(records, object, record, slot.zone)) : null;
  // A kind's slots are for all its messages: a choice this one's words never use is not asked for
  // ("a place is free" has no reason, "we could not move you in" has one).
  const said = new Set(
    [message, message.guardian].flatMap((m) =>
      m
        ? [m.subject, m.text, m.textMessage, m.push?.title, m.push?.body].flatMap((words) =>
            words ? [...parseTemplate(words).slots] : [],
          )
        : [],
    ),
  );
  const packValues = async (guardian: boolean) => {
    const out: Record<string, string | null> = {};
    for (const [name, slot] of Object.entries(spec.slots)) {
      if (
        "field" in slot ||
        "link" in slot ||
        "each" in slot ||
        "formLink" in slot ||
        "bring" in slot ||
        "business" in slot ||
        "staff" in slot ||
        "setting" in slot
      )
        continue;
      if ("choice" in slot && p.values?.[name] === undefined && !said.has(name)) continue;
      records.context = name;
      out[name] = packValue(name, slot, p.values?.[name], await zoneFor(slot), guardian);
    }
    return out;
  };
  const selfValues = { ...fill.values, ...(await packValues(false)) };
  const member: Record<string, string | null> = { [ROUTINE_MEMBER_SLOT]: memberName };
  const memberProblem = memberName
    ? unroutineText(memberName, 80)
    : inProductWords("the {term:customer} has no name");
  const guardianValues = { ...fill.values, ...(await packValues(true)), ...member };

  records.context = CALENDAR;
  const calendar = await calendarFor(records, object, record, message, selfValues, fill);

  // Text and push (ADR 0670): only on a kind turned on, in a pack turned on, on the channels a
  // human admin switched on for it. Their moment (`until`) is read like any value, but shows in
  // no words, so it rests on nothing.
  const switches = channelSwitches(p.kindId, spec, settings);
  const phoneOn = on && packOn && (switches.text || switches.push);
  let untilAt: number | null = null;
  if (phoneOn && spec.until) {
    records.context = UNTIL;
    const at = Date.parse(String((await walk(records, object, record, spec.until)) ?? ""));
    untilAt = Number.isFinite(at) ? at : null;
  }
  records.context = "";

  // Default deny (ADR 0590, the second review): every value the email shows and every address it
  // goes to needs a host-kept mark that a person stands behind it, for the value it has now. No
  // mark, a mark for another value, the host's or an AI's, or any failure to read: held.
  // Each check, by mark key: what it showed (its hash) and why it is not routine, if it is not.
  const checked = new Map<string, { shown: Shown; problem: string | null }>();
  // The keys every email of the send rests on (the record, its link, its state), and each
  // recipient's own address; slots' keys are in records.bySlot.
  const base = new Set<string>();
  const ofRecipient = new Map<string, Set<string>>();
  let unreadable: string | null = null;
  const markOf = (o: string, r: string, f: string) =>
    db
      .selectFrom("core_value_mark")
      .select(["value_hash", "standing"])
      .where("object_type", "=", o)
      .where("record_id", "=", r)
      .where("field", "=", f)
      .executeTakeFirst();
  // A key checked twice (a state shown in the words as well as checked as the record's state)
  // is held to the stricter of the two lists (the fourth review).
  const allowedOf = new Map<string, readonly Standing[]>();
  const check = async (
    o: string,
    r: string,
    f: string,
    value: unknown,
    allowed: readonly Standing[],
    label: string,
  ): Promise<string> => {
    const key = markKey(o, r, f);
    const before = allowedOf.get(key);
    const strict = before ? before.filter((s) => allowed.includes(s)) : allowed;
    allowedOf.set(key, strict);
    const h = await valueHash(value);
    const mark = await markOf(o, r, f);
    const ok = mark && mark.value_hash === h && strict.includes(mark.standing);
    checked.set(key, {
      shown: { o, r, f, h },
      problem: ok
        ? null
        : `${label} (${mark ? (mark.value_hash === h ? mark.standing : "changed since") : "no one"})`,
    });
    return key;
  };
  try {
    const definition = object === ROUTINE_ABOUT_ORDER ? undefined : getObject(object);
    // The record exists by a person's, the customer's or the host's own rule, never an AI's.
    base.add(
      await check(
        object,
        p.record,
        CREATED,
        "",
        ["person", "customer", "public", "default", "host"],
        `the ${spec.about} itself`,
      ),
    );
    // Its link to its Person, and its state, the same.
    const personField = definition?.customer?.field;
    if (personField) {
      base.add(
        await check(
          object,
          p.record,
          personField,
          record[personField],
          ["person", "customer", "default", "host"],
          `whose ${spec.about} it is`,
        ),
      );
    }
    // A receipt's submission was made by the door for whoever sent it (the public included): its
    // link to its Person and its state are the door's own, anything but an AI's (ADR 0724).
    const sender: readonly Standing[] = receipt
      ? ["person", "customer", "public", "default", "host"]
      : ["person", "customer", "default", "host"];
    const intakePerson =
      receipt && definition?.intake?.role === "submission" ? definition.intake.person : null;
    if (intakePerson) {
      base.add(
        await check(
          object,
          p.record,
          intakePerson,
          record[intakePerson],
          sender,
          `whose ${spec.about} it is`,
        ),
      );
    }
    const stateField = definition?.states?.field;
    if (stateField) {
      base.add(
        await check(
          object,
          p.record,
          stateField,
          record[stateField],
          sender,
          `the ${spec.about}'s state`,
        ),
      );
    }
    // Every field that fed a slot or the calendar: a person's own write, or a default. Every
    // relation followed on the way (which room, which class): anything but an AI's, as the link
    // to the Person is.
    for (const source of records.sources.values()) {
      const row = await records.get(source.object, source.id);
      for (const [field, kind] of source.fields) {
        // A line record's creation (an `each` slot's ticket): anything but an AI's.
        if (field === CREATED) {
          await check(
            source.object,
            source.id,
            CREATED,
            "",
            ["person", "customer", "public", "default", "host"],
            `${source.object} ${source.id} itself`,
          );
          continue;
        }
        const shownValue = row?.[field];
        // Nothing shown (an optional slot left empty): nothing to stand behind.
        if (shownValue === null || shownValue === undefined || shownValue === "") continue;
        if (source.object === object && source.id === p.record && field === personField) continue;
        // Which form a receipt's submission answers is the door's (the sender's) link; what the
        // receipt shows of the form is still a person's or a default.
        const own = source.object === object && source.id === p.record;
        await check(
          source.object,
          source.id,
          field,
          shownValue,
          kind === "link"
            ? own
              ? sender
              : ["person", "customer", "default", "host"]
            : // The last day of a pass or a make-up: the host's own sum (ADR 2420), of days only a
              // person sets. An AI's stays an AI's.
              own && definition && holderOf(definition)?.until === field
              ? ["person", "customer", "default", "host"]
              : // The host's own sums, of numbers only a person sets (the contract checks of
                // `waitlist` and `cancelRule`), written by nobody else: until when a place is kept
                // and a cancel is free (ADR 2250), and what a late cancel cost (ADR 2242).
                own &&
                  (waitlistTimes(definition?.claims).includes(field) ||
                    (definition?.cancelRule && MISS_AMOUNTS.has(field)))
                ? ["person", "default", "host"]
                : ["person", "default"],
          `${source.object} ${source.id}'s ${field}`,
        );
      }
    }
    // Each address it goes to: its own mark on its Person, always (the third review).
    for (const recipient of recipients) {
      const keys = new Set<string>();
      ofRecipient.set(recipient.address, keys);
      if (recipient.rule === "order") {
        // A paid order's own address (the one that paid), or a customer's verified address.
        const orderId =
          object === ROUTINE_ABOUT_ORDER
            ? p.record
            : text(record[definition?.sellable?.moves?.order ?? ""]);
        const order = orderId ? await records.get(ROUTINE_ABOUT_ORDER, orderId) : null;
        if (!order) {
          const key = markKey("order", orderId ?? "", CREATED);
          checked.set(key, {
            shown: { o: "order", r: orderId ?? "", f: CREATED, h: "" },
            problem: "the order",
          });
          keys.add(key);
          continue;
        }
        keys.add(
          await check(
            "order",
            String(order.id),
            CREATED,
            "",
            ["person", "customer", "public", "host"],
            "the order",
          ),
        );
        continue;
      }
      if (!recipient.personId) continue;
      keys.add(await addressCheck(recipient.personId, recipient.address));
      // A receipt goes to the address the sender gave or signed in with, which one is primary
      // aside; every other email to the Person's primary address, which no AI chose.
      if (!receipt) keys.add(await primaryCheck(recipient.personId, recipient.address));
    }
    // The member's name: a person's write, or the member's own (signed in, or typed at checkout
    // when paying from the address the email goes to: a visitor's name, to themselves).
    if (aboutPersonId && memberName !== null) {
      const own = recipients.every((r) => r.personId === aboutPersonId);
      const paid = own && (await paidFrom(aboutPersonId, recipients));
      records.context = ROUTINE_MEMBER_SLOT;
      records.note("person", aboutPersonId, "displayName");
      records.context = "";
      await check(
        "person",
        aboutPersonId,
        "displayName",
        memberName,
        paid ? ["person", "customer", "public", "default"] : ["person", "customer", "default"],
        inProductWords("the {term:customer}'s name"),
      );
    }
  } catch (error) {
    unreadable = `who stands behind it could not be read (${error instanceof Error ? error.message : String(error)})`;
  }

  /**
   * An address on a Person (the third review): its own mark (`emails:<address>`), whoever wrote
   * the list since. A person's or a default is routine; the account's own sign-in address may be
   * the customer's; one the host added (a ticket holder's, from the order that paid) only when it
   * is their verified sign-in address or paid one of their orders. An AI's never, whoever signs in
   * or pays with it later.
   */
  async function addressCheck(personId: string, address: string): Promise<string> {
    const f = addressField(address);
    const key = markKey("person", personId, f);
    if (checked.has(key)) return key;
    const h = await valueHash(address);
    const mark = await markOf("person", personId, f);
    let problem: string | null = null;
    if (!mark || mark.value_hash !== h) problem = `${address} (no one)`;
    else if (mark.standing === "person" || mark.standing === "default") problem = null;
    // A receipt (ADR 0724, amending ADR 0590) may go to an address only the sender stands behind
    // (one a visitor typed): it shows nothing they typed, and the address is the one they gave.
    else if (receipt && mark.standing !== "ai") problem = null;
    else if (mark.standing === "customer") {
      problem = (await verifiedAddress(db, personId, address)) ? null : `${address} (customer)`;
    } else if (mark.standing === "host" || mark.standing === "public") {
      problem =
        (await verifiedAddress(db, personId, address)) || (await paidAddress(db, personId, address))
          ? null
          : `${address} (${mark.standing})`;
    } else problem = `${address} (${mark.standing})`;
    checked.set(key, { shown: { o: "person", r: personId, f, h }, problem });
    return key;
  }

  /** Which of a Person's addresses is primary (the one the host writes to): never an AI's choice. */
  async function primaryCheck(personId: string, address: string): Promise<string> {
    const key = markKey("person", personId, PRIMARY_ADDRESS);
    if (checked.has(key)) return key;
    const h = await valueHash(address);
    const mark = await markOf("person", personId, PRIMARY_ADDRESS);
    const problem =
      !mark || mark.value_hash !== h
        ? `which of their addresses is ${address}'s primary one (no one)`
        : mark.standing === "ai"
          ? `which of their addresses is primary (ai)`
          : null;
    checked.set(key, { shown: { o: "person", r: personId, f: PRIMARY_ADDRESS, h }, problem });
    return key;
  }

  /** Whether one of the Person's own addresses the email goes to paid one of their orders. */
  async function paidFrom(personId: string, to: readonly Recipient[]): Promise<boolean> {
    for (const r of to) if (await paidAddress(db, personId, r.address)) return true;
    return false;
  }

  /**
   * What one message's words rest on and why it is held: the record, the slots its words name
   * (and the calendar's reads when it carries one), and the keys `extra` adds (an email's own
   * address). Only these are checked for it, and only these an approval of it clears.
   */
  const judge = (
    templates: string[],
    guardian: boolean,
    extra: Iterable<string>,
    withCalendar: boolean,
  ) => {
    const used = new Set<string>();
    for (const t of templates) for (const slot of parseTemplate(t).slots) used.add(slot);
    if (withCalendar) used.add(CALENDAR);
    const rests = new Set<string>([...base, ...extra]);
    for (const k of records.bySlot.get("") ?? []) rests.add(k);
    for (const [slot, read] of records.bySlot)
      if (used.has(slot)) for (const k of read) rests.add(k);
    const shown: Shown[] = [];
    const unmarked: string[] = [];
    for (const k of rests) {
      const c = checked.get(k);
      if (!c) continue;
      shown.push(c.shown);
      if (c.problem) unmarked.push(c.problem);
    }
    if (unreadable) unmarked.push(unreadable);
    const reasons = [...held, ...fill.problems.filter((f) => used.has(f.slot)).map((f) => f.why)];
    if (unmarked.length) reasons.push(`no person stands behind ${unmarked.join(", ")}`);
    if (guardian && memberProblem && used.has(ROUTINE_MEMBER_SLOT)) {
      reasons.push(`${inProductWords("the {term:customer}'s name")} holds ${memberProblem}`);
    }
    return { reasons, shown };
  };

  // Consent to be contacted (ADR 0675): the register for every recipient, read once, and asked
  // per recipient and channel below. A refusal is final: the row is `stopped`, never held.
  const purpose = spec.purpose ?? "account";
  const essential = essentialOf(spec);
  const people = recipients.flatMap((r) => (r.personId ? [r.personId] : []));
  const choices: ChoicesInForce =
    on && people.length ? await choicesInForce(db, people) : new Map();
  // A stoppable email (an optional kind, a follow-up) carries its one-tap stop: off for the kind,
  // or for follow-ups on email. Only on the business's site; without one it has no link.
  const stopScope = stopScopeOf(p.kindId, spec);

  let rows: Insertable<CoreDatabase["core_routine_mail"]>[] = [];
  let keys: string[] = [];
  const common = (recipient: Recipient) => ({
    kind: p.kindId,
    message: p.messageName,
    extension_id: p.extensionId,
    record_object: object,
    record_id: p.record,
    recipient_rule: recipient.rule,
    recipient_person_id: recipient.personId,
    about_person_id: aboutPersonId,
    automation_id: p.automationId,
    run_id: p.runId,
    trigger_type: p.triggerType,
    triggered_by: by ? JSON.stringify(by) : null,
    related: JSON.stringify([...records.read].slice(0, 20)),
    pending_action_id: null,
    created_at: now,
    updated_at: now,
  });
  for (const recipient of recipients) {
    const guardian = !recipient.self && message.guardian !== undefined;
    const template = guardian ? message.guardian : message;
    if (!template) continue;
    const values = guardian ? guardianValues : selfValues;
    const subject = renderTemplate(parseTemplate(template.subject), values).slice(0, 300);
    // May it go to them by email at all (their choices, the suppression list)?
    const consent: ContactDecision | null = !on
      ? null
      : recipient.personId
        ? await contactDecision(
            db,
            {
              person: recipient.personId,
              channel: "email",
              purpose,
              kind: p.kindId,
              essential,
              at: now,
              address: recipient.address,
            },
            { choices, settings },
          )
        : (await suppressed(db, "email", await addressHash(db, recipient.address)))
          ? { send: false, reason: "suppressed", detail: "the address asked not to be sent to" }
          : null;
    const stopped = consent !== null && !consent.send;
    // A receipt: at most three a day to one mailbox (decision 3); the fourth is not sent at all.
    const overReceipts =
      receipt && on && !stopped && (await receiptsToday(db, p.kindId, recipient.address, now));
    // The personal link (ADR 0723): planned here, made only when this email is sent
    // (`claimRoutineMail`), with a token of its own that is never written to the row. Without a
    // link the email is not sent: it is what the email is for.
    let linkProblem: string | null = null;
    let linkPlan: FormLinkPlan | null = null;
    if (linkSlot && on && !stopped && !overReceipts && !recipient.invalid) {
      plan ??= aboutPersonId
        ? await planLink(db, p, linkSlot, aboutPersonId)
        : { failed: "no personal link could be made" };
      if ("skip" in plan) return none();
      if ("failed" in plan) linkProblem = plan.failed;
      else linkPlan = plan.plan;
    }
    const shownValues =
      linkPlan && linkSlot ? { ...values, [linkSlot[0]]: PERSONAL_LINK_PLACEHOLDER } : values;
    let body = renderTemplate(parseTemplate(template.text), shownValues);
    const { reasons, shown } = judge(
      [template.subject, template.text],
      guardian,
      ofRecipient.get(recipient.address) ?? [],
      calendar.length > 0,
    );
    if (subject.length > 200 || !subject.trim()) reasons.push("the subject is too long or empty");
    if (body.length > 29_000) reasons.push("the email is too long");
    if (recipient.held) reasons.push(recipient.held);
    // A host kind's email with no email channel set cannot go: kept, failed, for staff to see.
    const noConnection = on && !p.connectionId;
    // A personal link goes only in an email the host sends on its own: never in one a person
    // approves (its words, the link among them, would sit in the approval and the action's
    // stored input). Such an email is kept failed, with why, and no words.
    if (linkPlan && !linkProblem) {
      if (noConnection) linkProblem = NO_EMAIL_CHANNEL;
      else if (!packOn) linkProblem = LINK_NEEDS_ROUTINE;
      else if (reasons.length) {
        linkProblem =
          `it would wait for a person (${reasons.join("; ")}), and an email with a personal link never does`.slice(
            0,
            1000,
          );
      }
    }
    // Not sent at all, and nothing kept of its words: a fourth receipt today, or a personal
    // link that cannot go.
    const notSent = Boolean(overReceipts) || linkProblem !== null;
    const live = on && !stopped && !notSent;
    const link =
      live && stopScope && recipient.personId
        ? await stopLink(db, site, {
            person: recipient.personId,
            channel: "email",
            scope: stopScope,
          })
        : null;
    if (link) body = `${body}\n\n${STOP_WORDS} ${link}`;
    // The daily caps are counted when the row is claimed (claimRoutineMail), not here.
    // A host kind's occasion is keyed on who it goes to, not the address: an order's address
    // changed since sends the same occasion nothing again (the review of PR #339). A pack's key is
    // ADR 0590's, unchanged.
    const key =
      p.automationId === null
        ? `${p.keyPrefix}:${p.kindId}:${p.messageName}:${p.record}:${recipient.rule}:${recipient.personId ?? (recipient.rule === "order" ? "order" : recipient.address)}`
        : `${p.keyPrefix}:${p.kindId}:${p.messageName}:${p.record}:${recipient.address}`;
    keys.push(key);
    rows.push({
      ...common(recipient),
      id: newId("routineMail"),
      channel: "email",
      recipient: recipient.address,
      recipient_key: mailboxKey(recipient.address),
      idempotency_key: key,
      routine: live && packOn && !reasons.length ? 1 : 0,
      ordinary: live && !packOn ? 1 : 0,
      held_reason: !live
        ? null
        : !packOn
          ? "routine email is not turned on for this pack: decided by the approval policy"
          : reasons.length
            ? reasons.join("; ").slice(0, 1000)
            : null,
      // An address the host cannot send to is kept, failed with the reason, in the log staff
      // read (Settings → Messages), never dropped in silence (the fourth review).
      // One the person stopped (or whose address is suppressed) is `stopped`: kept in the log,
      // never sent and never held (ADR 0675).
      status: !on
        ? "off"
        : stopped
          ? "stopped"
          : overReceipts
            ? "over_limit"
            : recipient.invalid || noConnection || linkProblem
              ? "failed"
              : "ready",
      form_link:
        live && linkPlan && recipient.personId
          ? JSON.stringify({ ...linkPlan, sentTo: recipient.personId })
          : null,
      connection_id: live ? p.connectionId : null,
      subject: live ? subject.slice(0, 200) : null,
      body: live ? body : null,
      calendar: live && calendar.length ? JSON.stringify(calendar) : null,
      sources: JSON.stringify(unreadable ? [] : shown),
      error:
        consent && !consent.send
          ? consent.detail
          : overReceipts
            ? `${RECEIPT_DAILY_CAP} receipts went to this address in the last day`
            : linkProblem
              ? linkProblem
              : on && recipient.invalid
                ? (recipient.held ?? null)
                : noConnection
                  ? NO_EMAIL_CHANNEL
                  : null,
    });
  }

  // Text and push, per Person reached (ADR 0670): push first, then a text unless a push reached
  // them and "text only without the app" is on (decision 2). An order's own address is not a
  // Person's phone or app: email only.
  if (phoneOn) {
    // The name a text begins with and the zone quiet hours are read in are a human admin's
    // (routineMail.settings.update), never the general settings others may change.
    const sender = settings.senderName?.trim() ?? "";
    const senderProblem = sender ? unroutineText(sender, TEXT_SENDER_MAX) : null;
    const zone = settings.quietZone && isTimezone(settings.quietZone) ? settings.quietZone : null;
    for (const recipient of recipients) {
      if (recipient.rule === "order" || !recipient.personId) continue;
      const personId = recipient.personId;
      // A guardian is texted or pushed only in words declared for a guardian: a message with no
      // guardian's version goes to them by email only (the review of PR #339).
      if (!recipient.self && message.guardian === undefined) continue;
      const guardian = !recipient.self;
      const version: Version | undefined = guardian ? message.guardian : message;
      if (!version) continue;
      const values = guardian ? guardianValues : selfValues;
      // The push a text of the same message waits for ("text only without the app").
      let pushKey: string | null = null;
      const urgent = message.urgent === true || spec.urgent === true;
      for (const channel of ["push", "text"] as const) {
        if (!switches[channel]) continue;
        // A guardian is texted or pushed only in words declared for a guardian.
        const words =
          channel === "push"
            ? version.push
              ? [version.push.title, version.push.body]
              : null
            : version.textMessage !== undefined
              ? [version.textMessage]
              : null;
        if (!words) continue;
        const { reasons, shown } = judge(words, guardian, [], false);
        let subject: string | null = null;
        let bodyText: string;
        let segments: number | null = null;
        let tooLong: string | null = null;
        // Not set up: no zone for quiet hours, or (a text) no name to begin with.
        const unset = !zone
          ? "set the time zone quiet hours are read in (Settings → Messages)"
          : channel === "text" && !sender
            ? "set the name texts begin with (Settings → Messages)"
            : null;
        if (channel === "push") {
          subject = renderTemplate(parseTemplate(words[0] as string), values);
          bodyText = renderTemplate(parseTemplate(words[1] as string), values);
          if (
            !subject.trim() ||
            subject.length > PUSH_TITLE_MAX ||
            bodyText.length > PUSH_BODY_MAX
          ) {
            tooLong = `a push is a title of at most ${PUSH_TITLE_MAX} characters and a line of at most ${PUSH_BODY_MAX}`;
          }
        } else {
          if (senderProblem) reasons.push(`the business's name holds ${senderProblem}`);
          bodyText = wrapText(sender, renderTemplate(parseTemplate(words[0] as string), values));
          const counted = textSegments(bodyText);
          segments = counted.segments;
          if (counted.segments > TEXT_MAX_SEGMENTS) {
            tooLong = `the text is ${counted.segments} segments once filled: at most ${TEXT_MAX_SEGMENTS}`;
          }
        }
        // The one question (ADR 0675): their choices for the kind and its purpose on this
        // channel, the suppression list, whether they can be reached, its moment, quiet hours.
        const decision: ContactDecision = await contactDecision(
          db,
          {
            person: personId,
            channel,
            purpose,
            kind: p.kindId,
            essential,
            moment: untilAt,
            urgent,
            at: now,
          },
          { choices, settings, reach: p.reach },
        );
        const reached: Reached = decision.send
          ? { to: decision.to, key: decision.key }
          : { reason: decision.detail };
        let status: "ready" | "waiting" | "held" | "expired" | "no_channel" | "stopped" | "failed" =
          "ready";
        let waitUntil: string | null = null;
        let error: string | null = null;
        if (!decision.send) {
          // Their own choice, a stop or a suppressed number is `stopped`; a moment passed is
          // `expired`; no number, no device: `no_channel`. Final, never held for a person.
          status =
            decision.reason === "expired"
              ? "expired"
              : decision.reason === "not_textable" || decision.reason === "no_device"
                ? "no_channel"
                : "stopped";
          error = decision.reason === "expired" ? null : decision.detail;
        } else if (unset || tooLong) {
          status = "failed";
          error = unset ?? tooLong;
        } else {
          waitUntil = decision.waitUntil ?? null;
          // Held for a person (anything an AI wrote, a value not routine): never `ready` or
          // `waiting`, the states a sender or the end of quiet hours acts on (the review of
          // PR #339). A person's decision is the text and push steps' review.
          status = reasons.length ? "held" : waitUntil ? "waiting" : "ready";
        }
        const key = `${p.keyPrefix}:${p.kindId}:${p.messageName}:${p.record}:${channel}:${personId}`;
        if (channel === "push" && (status === "ready" || status === "waiting")) pushKey = key;
        // A text that could go waits to hear whether the push was taken (ADR 2081): decided then
        // (`releaseTextsAfterPush`), its quiet hours too.
        let afterPush: string | null = null;
        if (
          channel === "text" &&
          pushKey &&
          settings.textOnlyWithoutApp &&
          (status === "ready" || status === "waiting" || status === "held")
        ) {
          afterPush = pushKey;
          status = "waiting";
          waitUntil = null;
        }
        // A push nobody stands behind the words of is not sent, so they are not kept: the email
        // waits for a person (pushes.ts).
        const live =
          status === "ready" || status === "waiting" || (status === "held" && channel === "text");
        keys.push(key);
        rows.push({
          ...common(recipient),
          id: newId("routineMail"),
          channel,
          // The number or device only while it waits to go; the caps count its key.
          recipient: live && "to" in reached ? reached.to : "",
          recipient_key: "key" in reached ? reached.key : `${channel}:${personId}`,
          idempotency_key: key,
          routine: reasons.length ? 0 : 1,
          ordinary: 0,
          held_reason: reasons.length ? reasons.join("; ").slice(0, 1000) : null,
          status,
          connection_id: null,
          subject: live ? subject : null,
          body: live ? bodyText : null,
          calendar: null,
          sources: JSON.stringify(unreadable ? [] : shown),
          error,
          segments,
          wait_until: waitUntil,
          until_at: untilAt === null ? null : new Date(untilAt).toISOString(),
          // The push row's key until the rows are written, then its id (below).
          after_push_id: afterPush,
        });
      }
    }
  }

  // Email switched off for this kind (ADR 2082): only for whoever its push or text is on its way
  // to. One they turned off, one that failed and one held for a person all leave them the email.
  if (phoneOn && !switches.email) {
    const told = new Set(
      rows.flatMap((r) =>
        r.channel !== "email" && r.routine && (r.status === "ready" || r.status === "waiting")
          ? [r.recipient_person_id]
          : [],
      ),
    );
    rows = rows.filter(
      (r) => r.channel !== "email" || !r.recipient_person_id || !told.has(r.recipient_person_id),
    );
    keys = rows.map((r) => r.idempotency_key);
  }

  for (const row of rows) {
    if (row.after_push_id) {
      // The row as it is stored: a retry finds the first try's push, not the one made here.
      const push = await db
        .selectFrom("core_routine_mail")
        .select("id")
        .where("idempotency_key", "=", row.after_push_id)
        .executeTakeFirst();
      row.after_push_id = push?.id ?? "";
    }
    await db
      .insertInto("core_routine_mail")
      .values(row)
      .onConflict((oc) => oc.column("idempotency_key").doNothing())
      .execute();
    if (receipt && row.status === "ready" && row.channel === "email" && row.recipient_key) {
      await settleReceiptLimit(db, row.id, row.kind, row.recipient_key, now);
    }
  }
  // A host kind's email that failed only because no email channel was set goes when its occasion
  // is asked for again once one is (the review of PR #339): the occasion is not spent on it.
  if (p.automationId === null && p.connectionId && on) {
    for (let i = 0; i < keys.length; i += 90) {
      await db
        .updateTable("core_routine_mail")
        .set({ status: "ready", connection_id: p.connectionId, error: null, updated_at: now })
        .where("idempotency_key", "in", keys.slice(i, i + 90))
        .where("channel", "=", "email")
        .where("status", "=", "failed")
        .where("error", "=", NO_EMAIL_CHANNEL)
        .execute();
    }
  }
  // Read back in chunks: at most 100 bound values a statement.
  const stored: { id: string; status: string; routine: number; channel: string }[] = [];
  for (let i = 0; i < keys.length; i += 90) {
    stored.push(
      ...(await db
        .selectFrom("core_routine_mail")
        .select(["id", "status", "routine", "channel"])
        .where("idempotency_key", "in", keys.slice(i, i + 90))
        .execute()),
    );
  }
  const toSend: PreparedRoutineMail["toSend"] = [];
  const done: PreparedRoutineMail["done"] = [];
  const phone: PreparedRoutineMail["phone"] = [];
  for (const row of stored) {
    if (row.channel === "text" || row.channel === "push") {
      phone.push({
        id: row.id,
        channel: row.channel,
        status: row.status,
        routine: flag(row.routine),
      });
    } else if (row.status === "ready" || row.status === "sending") {
      toSend.push({ id: row.id, routine: flag(row.routine) });
    } else {
      done.push({ id: row.id, status: row.status, routine: flag(row.routine) });
    }
  }
  return { kind: p.kindId, off: !on, toSend, done, phone, none: false };
}

/** One line per record of the `each` object pointing at the record. */
async function eachSlot(
  db: Db,
  records: Records,
  extensionId: string,
  name: string,
  slot: Extract<RoutineSlotManifest, { each: unknown }>,
  recordId: string,
  fill: Fill,
): Promise<string | null> {
  const each = slot.each;
  const object = `${extensionId}.${each.object}`;
  const definition = getObject(object);
  const via = definition?.fields.find((f) => f.name === each.via);
  const viaColumn = via ? viewColumnOf(via) : null;
  if (!definition || !viaColumn) {
    fill.problems.push({ slot: name, why: `${name} cannot be read` });
    return null;
  }
  // biome-ignore lint/suspicious/noExplicitAny: rec_* views are not in CoreDatabase; names come from the registry.
  const rows = (await (db as Kysely<any>)
    .selectFrom(
      visibleSource({ principal: staffPrincipal({ id: "system", role: "admin" }) }, definition),
    )
    .select("id")
    .where(viaColumn, "=", recordId)
    .orderBy("created_at")
    .limit(each.max)
    .execute()) as { id: string }[];
  const line = parseTemplate(each.line);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const item = await records.get(object, row.id);
    if (!item) continue;
    if (each.where && !each.where.in.includes(String(item[each.where.field] ?? ""))) continue;
    // Which records are the lines is shown too (the fourth review): the field that ties each to
    // the record, the field that picks it, and the line record's own creation, none an AI's. An
    // AI re-pointing another buyer's ticket at this order holds the email.
    records.note(object, item.id, each.via, "link");
    if (each.where) records.note(object, item.id, each.where.field, "link");
    records.note(object, item.id, CREATED, "link");
    if (each.distinct) {
      const d = String((await walk(records, object, item, each.distinct)) ?? "");
      if (seen.has(d)) continue;
      seen.add(d);
    }
    const itemFill: Fill = { values: {}, problems: [] };
    for (const [inner, innerSlot] of Object.entries(each.slots)) {
      await fieldSlot(records, object, item, inner, innerSlot, itemFill);
    }
    fill.problems.push(...itemFill.problems.map((p) => ({ slot: name, why: `${name}: ${p.why}` })));
    out.push(renderTemplate(line, itemFill.values));
  }
  return out.length ? out.join("\n") : null;
}

/** The calendar events a message attaches, every value read by the host. */
async function calendarFor(
  records: Records,
  object: string,
  record: Values,
  message: RoutineMessageManifest,
  values: Record<string, string | null>,
  fill: Fill,
): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (const event of calendarsOf(message)) {
    if (event.if && values[event.if] !== "") continue;
    const uid = event.uid ? text(record[event.uid]) : text(record.id);
    if (!uid) continue;
    const start = Date.parse(String((await walk(records, object, record, event.start)) ?? ""));
    if (!Number.isFinite(start)) continue;
    const endRaw = event.end
      ? Date.parse(String((await walk(records, object, record, event.end)) ?? ""))
      : Number.NaN;
    const end =
      Number.isFinite(endRaw) && endRaw > start && endRaw - start <= 7 * 86_400_000
        ? endRaw
        : start + 3_600_000;
    const title = text(await walk(records, object, record, event.title));
    if (!title) continue;
    const titleWhy = unroutineText(title, 200);
    if (titleWhy)
      fill.problems.push({ slot: CALENDAR, why: `the calendar's title holds ${titleWhy}` });
    const location = event.location
      ? text(await walk(records, object, record, event.location))
      : null;
    const locationWhy = location ? unroutineText(location, 200) : null;
    if (locationWhy) {
      fill.problems.push({ slot: CALENDAR, why: `the calendar's place holds ${locationWhy}` });
    }
    const url = event.link ? values[event.link] : null;
    out.push({
      uid,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      title,
      ...(location ? { location } : {}),
      ...(url ? { url } : {}),
      ...(event.update ? { sequence: sequenceNow() } : {}),
      ...(event.cancelled ? { cancelled: true } : {}),
    });
  }
  return out;
}
