// Which outbound actions send to people, and to whom (stage 30, ADR 0678). The host decides it,
// by the gatekeeper's vendor and the action's kind, from the action's description: what the
// approver reads is what the provider will do, so it is where the recipients are. A gatekeeper's
// word ("this is internal", "nobody is told") is taken only where the gatekeeper itself enforces
// it (email-send's `email.internal`: every address at the business's own domains).
//
// - an **outbox** (email-send, the fake outbox): email to `To`, `Cc`, `Bcc`; the gatekeeper asks
//   the host first (`contactCheck`) and can carry a purpose and stop links.
//
// The other shapes the consent check knows (`mailbox`: sent as a mailbox's owner; `invitation`: a
// calendar's attendees told by the provider; `scan`: a connected server's tool call read for
// addresses and numbers) have no gatekeeper that makes them since stage 73: the calendars are
// read only, and Gmail, Outlook mail and the MCP gatekeeper were deleted (ADR 1310 decision 29).
// Sending from a person's own mailbox is connection work after stage 73, and makes `mailbox` again.
//
// Everything else (webhooks, payments, texts through the host's own routine queue) names no one
// the register knows here.

/** A field of an outbound description, as a gatekeeper sends it or as a pending action keeps it. */
export interface DescriptionField {
  label: string;
  value?: string | undefined;
  items?: unknown;
}

export interface DescribedAction {
  title?: string | undefined;
  description?: string | undefined;
  fields?: readonly DescriptionField[] | undefined;
  actionKind?: { tag: string } | null | undefined;
}

export type SendShape = "outbox" | "mailbox" | "invitation" | "scan";

export interface PeopleSend {
  shape: SendShape;
  /** The addresses it goes to, lower-cased. */
  emails: string[];
  /** The numbers it goes to (digits, with a leading +), a scan's only. */
  numbers: string[];
  /** Every recipient is known: false when the provider will tell people the host cannot see. */
  complete: boolean;
  /** An email's `To` recipients and whether it has `Cc` or `Bcc` (a mailbox's one-to-one rule). */
  to: string[];
  copied: boolean;
}

const ADDRESS = /[^\s<>(),;:"'[\]{}\\]+@[^\s<>(),;:"'[\]{}\\]+\.[^\s<>(),;:"'[\]{}\\]+/g;

function fieldText(field: DescriptionField): string {
  return [...(Array.isArray(field.items) ? field.items.map(String) : []), field.value ?? ""].join(
    "\n",
  );
}

function addressesIn(text: string): string[] {
  return [...new Set([...text.matchAll(ADDRESS)].map((m) => m[0].toLowerCase()))];
}

function labelled(d: DescribedAction, labels: readonly string[]): string[] {
  const wanted = new Set(labels.map((l) => l.toLowerCase()));
  return addressesIn(
    (d.fields ?? [])
      .filter((f) => wanted.has(f.label.trim().toLowerCase()))
      .map(fieldText)
      .join("\n"),
  );
}

function field(d: DescribedAction, label: string): DescriptionField | undefined {
  return (d.fields ?? []).find((f) => f.label.trim().toLowerCase() === label.toLowerCase());
}

/**
 * An email's recipients. An outbox lists them under `To` (and `Cc`, `Bcc`):
 * a description with none of those fields is not one of their sends; one whose fields hold no
 * address the host can read is a send it cannot see into (`complete: false`, refused for a
 * machine).
 */
function mail(d: DescribedAction, shape: "outbox"): PeopleSend | null {
  if (!field(d, "To") && !field(d, "Cc") && !field(d, "Bcc")) return null;
  const to = labelled(d, ["to"]);
  const copies = labelled(d, ["cc", "bcc"]);
  const emails = [...new Set([...to, ...copies])];
  return { shape, emails, numbers: [], complete: emails.length > 0, to, copied: copies.length > 0 };
}

/** Kinds that send to nobody, by vendor: mail only to colleagues, and drafts. */
const EXEMPT: Readonly<Record<string, ReadonlySet<string>>> = {
  "email-send": new Set(["email.internal"]),
  fake: new Set(["fake.internal"]),
};

/**
 * Whether an outbound action of `vendor` sends to people, and to whom; null when it reaches no
 * one the register knows.
 */
export function peopleSendOf(vendor: string, d: DescribedAction): PeopleSend | null {
  const tag = d.actionKind?.tag ?? null;
  if (tag && EXEMPT[vendor]?.has(tag)) return null;
  switch (vendor) {
    case "email-send":
      return mail(d, "outbox");
    case "fake":
      return mail(d, "outbox");
    default:
      return null;
  }
}
