// A received message, read from its raw MIME (ours, stage 73 step 6): what upstream's `email()`
// handler made of it with postal-mime (`IncomingEmail`), plus its Message-ID, which the host's
// ingest keys a message by. Attachments are not read: the host keeps the text, not the files.
import PostalMime from "postal-mime";
import type { EmailAddress } from "./types";

export interface ReceivedEmail {
  /** RFC 5322 Message-ID, without angle brackets, lower case; null when the message has none. */
  messageId: string | null;
  from: EmailAddress | null;
  to: EmailAddress[];
  cc: EmailAddress[];
  subject: string;
  /** Sending time (ISO 8601), or null when the message does not say. */
  date: string | null;
  text: string | null;
  html: string | null;
  inReplyTo: string | null;
}

const addresses = (list: { name?: string; address?: string }[] | undefined): EmailAddress[] =>
  (list ?? [])
    .filter((a) => typeof a.address === "string" && a.address !== "")
    .map((a) => ({ name: a.name ?? "", address: String(a.address).toLowerCase() }));

/** A Message-ID as the ingest keys it: no angle brackets, lower case. */
export function normaliseMessageId(value: string | undefined | null): string | null {
  const id = value?.trim().replace(/^<|>$/g, "").trim().toLowerCase();
  return id ? id.slice(0, 998) : null;
}

/** Parses a received message. */
export async function parseReceived(raw: ArrayBuffer | Uint8Array | string): Promise<ReceivedEmail> {
  const parsed = await PostalMime.parse(raw, { attachmentEncoding: "arraybuffer" });
  const from = parsed.from?.address
    ? { name: parsed.from.name ?? "", address: parsed.from.address.toLowerCase() }
    : null;
  const date = parsed.date ? new Date(parsed.date) : null;
  return {
    messageId: normaliseMessageId(parsed.messageId),
    from,
    to: addresses(parsed.to),
    cc: addresses(parsed.cc),
    subject: parsed.subject ?? "",
    date: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    text: parsed.text ?? null,
    html: parsed.html ?? null,
    inReplyTo: normaliseMessageId(parsed.inReplyTo),
  };
}
