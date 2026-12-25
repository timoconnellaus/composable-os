import { RECEIPT_DAILY_CAP, ROUTINE_ABOUT_ORDER } from "@composable-os/sdk";
import { sameEmailPeople } from "../customers/accounts.ts";
import { mailboxKey } from "../customers/limits.ts";
import { getObject } from "../fields/index.ts";
import { linkAnswerOf } from "../intake/links.ts";
import { guardianAnswersFor } from "../visibility/guardians.ts";
import { opensToGuardians } from "../visibility/index.ts";
import { type Db, type Records, text, type Values } from "./records.ts";

export interface Recipient {
  address: string;
  rule: "person" | "guardian" | "order";
  personId: string | null;
  /** The record's own person (or the paying visitor), not a guardian. */
  self: boolean;
  /** Why an email to this address is not routine (an unpaid order's typed address). */
  held?: string;
  /** An address the host cannot send to: the row is kept, failed, for staff to see. */
  invalid?: true;
}

const ADDRESS = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/i;

/** Who a record's routine email goes to: the host's rule, never the caller's. */
export async function recipientsOf(
  db: Db,
  records: Records,
  object: string,
  record: Values,
): Promise<{ recipients: Recipient[]; memberName: string | null; personId: string | null }> {
  const out: Recipient[] = [];
  const seen = new Set<string>();
  const add = (address: string | null | undefined, r: Omit<Recipient, "address">) => {
    const a = text(address)?.trim().toLowerCase();
    if (!a || seen.has(a)) return;
    seen.add(a);
    // An address the host cannot be sure of (a trailing dot, an international domain) is never
    // dropped in silence: the email waits for staff, who see why (the fourth review).
    if (!ADDRESS.test(a) || a.length > 254) {
      out.push({
        address: a.slice(0, 254),
        ...r,
        held: "the address is not one the host sends to on its own (check it is right)",
        invalid: true,
      });
      return;
    }
    out.push({ address: a, ...r });
  };
  const paidOrder = async (orderId: string | null) => {
    if (!orderId) return;
    const order = await records.get(ROUTINE_ABOUT_ORDER, orderId);
    if (!order) return;
    const recipient = await routineOrderRecipient(db, order);
    if (recipient)
      add(recipient.address, { rule: "order", personId: null, self: true, ...recipient });
  };
  if (object === ROUTINE_ABOUT_ORDER) {
    await paidOrder(text(record.id));
    return { recipients: out, memberName: null, personId: text(record.personId) };
  }
  const definition = getObject(object);
  const personField = definition?.customer?.field;
  const personId = personField ? text(record[personField]) : null;
  if (!personId) {
    // A visitor's paid drop-in, held with no Person (ADR 0560): the order's own address.
    const moves = definition?.sellable?.moves;
    if (moves?.guest && moves.order) await paidOrder(text(record[moves.order]));
    return { recipients: out, memberName: null, personId: null };
  }
  const person = await livePerson(db, personId);
  if (!person) return { recipients: out, memberName: null, personId };
  add(person.email, { rule: "person", personId, self: true });
  // The family link (ADR 0540): each live guardian, where they may read this record (ADR 2072).
  if (definition && (await opensToGuardians(db, definition, text(record.id) ?? ""))) {
    const links = await db
      .selectFrom("core_person_link")
      .select("guardian_id")
      .where("dependant_id", "=", personId)
      .where("ended_at", "is", null)
      .orderBy("created_at")
      .limit(10)
      .execute();
    for (const link of links) {
      const guardian = await livePerson(db, link.guardian_id);
      if (guardian)
        add(guardian.email, { rule: "guardian", personId: link.guardian_id, self: false });
    }
  }
  return { recipients: out, memberName: person.name, personId };
}

/**
 * Who a receipt goes to (ADR 0724): whoever sent the submission, once. Signed in, their own
 * verified sign-in address; by a personal link, the link's Person's primary address (where the
 * host sent the link); a visitor, the address they typed, when it is one of the submission's
 * Person's by the same-email rule. Nobody for an anonymous submission (no Person), one entered by
 * staff, one kept as spam, or a Person erased, merged away or in the Trash.
 */
export async function receiptRecipientsOf(
  db: Db,
  object: string,
  record: Values,
): Promise<{ recipients: Recipient[]; memberName: string | null; personId: string | null }> {
  const nobody = { recipients: [], memberName: null, personId: null };
  const definition = getObject(object);
  const intake = definition?.intake?.role === "submission" ? definition.intake : null;
  if (!definition || !intake) return nobody;
  const personId = text(record[intake.person]);
  if (!personId) return nobody;
  if (definition.states && record[definition.states.field] === intake.spam) return nobody;
  const certainty = text(record[intake.certainty]);
  const person = await livePerson(db, personId);
  if (!person) return nobody;
  let address: string | null = null;
  if (certainty === "account") {
    const customer = await db
      .selectFrom("core_customer")
      .select("email")
      .where("person_id", "=", personId)
      .where("email_verified", "=", 1)
      .executeTakeFirst();
    address = text(customer?.email);
  } else if (certainty === "link") {
    // To whoever answered by the link (ADR 0724): the Person the token's email went to (the
    // member, or a guardian), or the signed-in customer who answered their item (their own sign-in
    // address). Never to a child's own address: a child's link went to their guardians.
    const answer = await linkAnswerOf(db, text(record.id) ?? "");
    const by = answer?.used_by ?? null;
    if (!by) return { ...nobody, personId };
    if (by === personId && (await guardianAnswersFor(db, personId))) return { ...nobody, personId };
    if (answer?.used_with === "account") {
      const customer = await db
        .selectFrom("core_customer")
        .select("email")
        .where("person_id", "=", by)
        .where("email_verified", "=", 1)
        .executeTakeFirst();
      address = text(customer?.email);
    } else {
      address = by === personId ? person.email : ((await livePerson(db, by))?.email ?? null);
    }
    const a = address?.trim().toLowerCase();
    if (!a) return { ...nobody, personId };
    const recipient: Recipient = { address: a, rule: "person", personId: by, self: true };
    if (!ADDRESS.test(a) || a.length > 254) {
      recipient.held = "the address is not one the host sends to on its own (check it is right)";
      recipient.invalid = true;
    }
    return { recipients: [recipient], memberName: null, personId };
  } else if (certainty === "address") {
    for (const typed of typedAddresses(record[intake.answers]).slice(0, 3)) {
      if ((await sameEmailPeople(db, typed)).includes(personId)) {
        address = typed;
        break;
      }
    }
  }
  const a = address?.trim().toLowerCase();
  if (!a) return { ...nobody, personId };
  const recipient: Recipient = { address: a, rule: "person", personId, self: true };
  if (!ADDRESS.test(a) || a.length > 254) {
    recipient.held = "the address is not one the host sends to on its own (check it is right)";
    recipient.invalid = true;
  }
  return { recipients: [recipient], memberName: null, personId };
}

/** The email answers of an answers document, as typed. */
function typedAddresses(document: unknown): string[] {
  let parsed = document;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  const answers = (parsed as { answers?: unknown } | null)?.answers;
  if (!Array.isArray(answers)) return [];
  return answers.flatMap((a) =>
    a && typeof a === "object" && (a as { kind?: unknown }).kind === "email"
      ? typeof (a as { value?: unknown }).value === "string"
        ? [((a as { value: string }).value as string).trim()]
        : []
      : [],
  );
}

/** Whether `address`'s mailbox had this receipt kind's limit in the last day (ADR 0724). */
export async function receiptsToday(db: Db, kind: string, address: string, now: string) {
  const since = new Date(Date.parse(now) - 86_400_000).toISOString();
  const row = await db
    .selectFrom("core_routine_mail")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("kind", "=", kind)
    .where("channel", "=", "email")
    .where("recipient_key", "=", mailboxKey(address))
    .where("created_at", ">", since)
    .where("status", "not in", ["off", "over_limit", "stopped", "failed"])
    .executeTakeFirst();
  return Number(row?.n ?? 0) >= RECEIPT_DAILY_CAP;
}

/**
 * A receipt's limit counted again once its row is written (ADR 0724, decision 3): the count
 * before it (`receiptsToday`) is a read, and the jobs of a `worker` run at once (stage 68 step 8),
 * so answers sent together could each count fewer than three and all go. This is one write, which
 * holds the client's lock (packages/db postgres.ts): over the limit counting only the receipts
 * written before it, the row becomes `over_limit` before anything can claim it.
 */
export async function settleReceiptLimit(
  db: Db,
  id: string,
  kind: string,
  recipientKey: string,
  now: string,
): Promise<void> {
  const since = new Date(Date.parse(now) - 86_400_000).toISOString();
  await db
    .updateTable("core_routine_mail as r")
    .set({
      status: "over_limit",
      error: `${RECEIPT_DAILY_CAP} receipts went to this address in the last day`,
      subject: null,
      body: null,
      form_link: null,
      connection_id: null,
      calendar: null,
    })
    .where("r.id", "=", id)
    .where("r.status", "=", "ready")
    .where(
      (eb) =>
        eb
          .selectFrom("core_routine_mail as o")
          .select((o) => o.fn.countAll<number>().as("n"))
          .where("o.kind", "=", kind)
          .where("o.channel", "=", "email")
          .where("o.recipient_key", "=", recipientKey)
          .where("o.created_at", ">", since)
          .where("o.status", "not in", ["off", "over_limit", "stopped", "failed"])
          .where("o.id", "!=", id)
          .where((o) =>
            o.or([
              o("o.created_at", "<", o.ref("r.created_at")),
              o.and([o("o.created_at", "=", o.ref("r.created_at")), o("o.id", "<", id)]),
            ]),
          ),
      ">=",
      RECEIPT_DAILY_CAP,
    )
    .execute();
}

/**
 * The address an order's routine email may go to (D2): the order's own address once a payment
 * was applied (ADR 0560); for a signed-in customer's free order, their own verified sign-in
 * address; otherwise the address a visitor typed, which is not routine (held for a person).
 */
export async function routineOrderRecipient(
  db: Db,
  order: { email?: unknown; paid?: unknown; placedAs?: unknown; personId?: unknown },
): Promise<{ address: string; held?: string } | null> {
  const email = text(order.email);
  if (Number(order.paid) > 0) return email ? { address: email } : null;
  if (order.placedAs === "customer" && typeof order.personId === "string") {
    const customer = await db
      .selectFrom("core_customer")
      .select("email")
      .where("person_id", "=", order.personId)
      .where("email_verified", "=", 1)
      .executeTakeFirst();
    if (customer?.email) return { address: customer.email };
  }
  return email
    ? {
        address: email,
        held: "nothing was paid on the order, so its address is one a visitor typed",
      }
    : null;
}

/** Whether `address` is the Person's own verified customer sign-in address (their own). */
export async function verifiedAddress(db: Db, personId: string, address: string): Promise<boolean> {
  const row = await db
    .selectFrom("core_customer")
    .select("email")
    .where("person_id", "=", personId)
    .where("email_verified", "=", 1)
    .executeTakeFirst();
  return Boolean(row?.email && row.email.trim().toLowerCase() === address.trim().toLowerCase());
}

/** Whether `address` paid an order of this Person's (the address a payment was applied for). */
export async function paidAddress(db: Db, personId: string, address: string): Promise<boolean> {
  const row = await db
    .selectFrom("core_order")
    .select("id")
    .where("person_id", "=", personId)
    .where("paid", ">", 0)
    .where((eb) => eb.fn("lower", ["email"]), "=", address.trim().toLowerCase())
    .limit(1)
    .executeTakeFirst();
  return Boolean(row);
}

/** A person not in the Trash and not merged away: their primary address and name. */
async function livePerson(
  db: Db,
  id: string,
): Promise<{ email: string | null; name: string | null } | null> {
  const person = await db
    .selectFrom("core_person")
    .select(["display_name", "deleted_at", "merged_into_id"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (!person || person.deleted_at || person.merged_into_id) return null;
  const email = await db
    .selectFrom("core_person_emails")
    .select("email")
    .where("person_id", "=", id)
    .orderBy("is_primary", "desc")
    .orderBy("position", "asc")
    .limit(1)
    .executeTakeFirst();
  return { email: email?.email ?? null, name: text(person.display_name) };
}
