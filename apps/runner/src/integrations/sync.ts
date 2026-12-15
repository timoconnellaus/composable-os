// Sync adapters (ADR 0052, ADR 0112): read one mailbox or calendar through its gatekeeper session
// and normalise what it holds into sync.ingest items. The fake provider has a mailbox and a
// calendar; Google and Microsoft have calendars only since stage 73 step 8 (Gmail and Outlook mail
// went with their Workers, ADR 1310 decision 29). One pass reads one chunk (a page of
// changes, or one time window), so the integration host can run backfill and catch-up as a chain
// of short alarms. Every content read goes through the session's ApprovalQueue; a read the
// gatekeeper flags containsRestrictedData is dropped here and never reaches sync.ingest, D1, the
// search index or R2.
import {
  extractSignature,
  failedRecipients,
  isBounce,
  normaliseEmail,
  normaliseMessageId,
  type SyncItem,
  sha256Hex,
  snippetOf,
  threadKeyFor,
} from "@composable-os/core";
import type { ObservationTracker } from "./queue.ts";

export type SyncKind = "mail" | "calendar";

export interface PullResult {
  items: SyncItem[];
  /** Full bodies by external key ('email:<Message-ID>'), stored in R2 under full sharing. */
  bodies: Map<string, string>;
  /** Where the next pass starts. */
  cursor: string | null;
  /** True when the adapter has more to read right away (backfill continues). */
  more: boolean;
  /** Reads dropped because the gatekeeper flagged them restricted. */
  restricted: number;
}

export interface PullContext {
  /** Nothing older than this is read (the backfill window, default 90 days). */
  since: string;
  now: string;
  tracker: ObservationTracker;
  limit: number;
}

export interface SyncAdapter {
  kind: SyncKind;
  pull(session: unknown, cursor: string | null, ctx: PullContext): Promise<PullResult>;
  /** Subscribes the session's push hook (new mail) so a change triggers a pass. */
  subscribe?(session: unknown, hook: unknown): Promise<void>;
  /**
   * Every provider id in [from, to), without reading content, for delete reconciliation
   * (ADR 0112): what the CRM synced in that window and the provider no longer lists was deleted.
   * `complete` is false when the listing was cut short (then nothing is deleted).
   */
  listIds?(session: unknown, from: Date, to: Date): Promise<{ ids: string[]; complete: boolean }>;
}

// biome-ignore lint/suspicious/noExplicitAny: gatekeeper sessions are RPC stubs typed by each vendor's .d.ts, which cos-runner does not import.
type Session = any;

interface RawMail {
  providerId: string;
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  from: { email: string; name?: string } | null;
  to: { email: string; name?: string }[];
  cc: { email: string; name?: string }[];
  subject: string;
  text: string;
  sentAt: string;
  headers: Record<string, string | undefined>;
}

function addresses(list: unknown): { email: string; name?: string }[] {
  if (!Array.isArray(list)) return [];
  const out: { email: string; name?: string }[] = [];
  for (const entry of list) {
    const e = entry as { email?: string; address?: string; name?: string };
    const email = normaliseEmail(e.email ?? e.address);
    if (email) out.push(e.name ? { email, name: String(e.name).slice(0, 200) } : { email });
  }
  return out.slice(0, 200);
}

type MailItem = Extract<SyncItem, { kind: "email"; op: "upsert" }>;

/** A pass's result before it has read anything. */
function emptyPull(cursor: string | null, more: boolean): PullResult {
  return { items: [], bodies: new Map(), cursor, more, restricted: 0 };
}

/** One raw message as a sync.ingest item (and its full body). */
function normaliseMail(raw: RawMail): { item: MailItem; body: string } {
  const messageId = raw.messageId ?? `provider.${raw.providerId}`;
  const from = raw.from ? (addresses([raw.from])[0] ?? null) : null;
  const bounce = isBounce(from?.email ?? null, raw.subject)
    ? { failedRecipients: failedRecipients(raw.headers, raw.text) }
    : null;
  const item: MailItem = {
    kind: "email",
    op: "upsert",
    providerId: raw.providerId,
    messageId,
    threadKey: threadKeyFor(messageId, raw.references, raw.inReplyTo),
    subject: raw.subject.slice(0, 1000),
    snippet: snippetOf(raw.text),
    hasBody: raw.text.trim().length > 0,
    from,
    to: addresses(raw.to),
    cc: addresses(raw.cc),
    sentAt: raw.sentAt,
    ...(bounce?.failedRecipients.length ? { bounce } : {}),
    signature: extractSignature(raw.text)?.slice(0, 1200) ?? null,
  };
  return { item, body: raw.text };
}

// --- The fake provider (tests and development) -------------------------------------------------

/** A page of the fake provider's change feed. */
interface ChangePage {
  items: { id: string; op: "upsert" | "delete" }[];
  next: string | null;
}

const fakeMailAdapter: SyncAdapter = {
  kind: "mail",
  // The fake has a change feed, and also lists by window so delete reconciliation is tested.
  async listIds(session: Session, from, to) {
    const ids = (await session.listIdsBetween(from.toISOString(), to.toISOString())) as string[];
    return { ids, complete: true };
  },
  async pull(session: Session, cursor, ctx) {
    const page = (await session.listChanges(cursor, ctx.limit)) as ChangePage;
    const result = emptyPull(page.next, page.items.length >= ctx.limit);
    for (const change of page.items) {
      if (change.op === "delete") {
        result.items.push({ kind: "email", op: "delete", providerId: change.id });
        continue;
      }
      ctx.tracker.reset();
      let message: {
        id: string;
        messageId: string;
        inReplyTo?: string;
        references?: string[];
        from: { email: string; name?: string };
        to: { email: string; name?: string }[];
        cc?: { email: string; name?: string }[];
        subject: string;
        text: string;
        sentAt: string;
        headers?: Record<string, string>;
      };
      try {
        message = await session.getMessage(change.id);
      } catch {
        continue; // gone meanwhile
      }
      if (ctx.tracker.restricted) {
        result.restricted += 1;
        continue;
      }
      if (message.sentAt < ctx.since) continue;
      const { item, body } = normaliseMail({
        providerId: message.id,
        messageId: normaliseMessageId(message.messageId),
        inReplyTo: message.inReplyTo ?? null,
        references: (message.references ?? [])
          .map((r) => normaliseMessageId(r))
          .filter((r): r is string => Boolean(r)),
        from: message.from,
        to: message.to,
        cc: message.cc ?? [],
        subject: message.subject,
        text: message.text,
        sentAt: new Date(message.sentAt).toISOString(),
        headers: Object.fromEntries(
          Object.entries(message.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
        ),
      });
      result.items.push(item);
      result.bodies.set(`email:${item.messageId}`, body);
    }
    return result;
  },
  async subscribe(session: Session, hook) {
    await session.subscribeChanges(hook);
  },
};

const fakeCalendarAdapter: SyncAdapter = {
  kind: "calendar",
  async pull(session: Session, cursor, ctx) {
    const page = (await session.listChanges(cursor, ctx.limit)) as ChangePage;
    const result = emptyPull(page.next, page.items.length >= ctx.limit);
    for (const change of page.items) {
      if (change.op === "delete") {
        result.items.push({ kind: "meeting", op: "delete", providerId: change.id });
        continue;
      }
      ctx.tracker.reset();
      let event: {
        id: string;
        uid: string;
        title: string;
        description?: string;
        startsAt: string;
        endsAt?: string;
        location?: string;
        organizer?: { email: string; name?: string };
        attendees: { email: string; name?: string }[];
        cancelled?: boolean;
      };
      try {
        event = await session.getEvent(change.id);
      } catch {
        continue;
      }
      if (ctx.tracker.restricted) {
        result.restricted += 1;
        continue;
      }
      if ((event.endsAt ?? event.startsAt) < ctx.since) continue;
      result.items.push({
        kind: "meeting",
        op: "upsert",
        providerId: event.id,
        uid: event.uid,
        title: event.title,
        description: snippetOf(event.description),
        startsAt: new Date(event.startsAt).toISOString(),
        endsAt: event.endsAt ? new Date(event.endsAt).toISOString() : null,
        location: event.location ?? null,
        organizer: event.organizer ? (addresses([event.organizer])[0] ?? null) : null,
        attendees: addresses(event.attendees),
        cancelled: event.cancelled === true,
      });
    }
    return result;
  },
  async subscribe(session: Session, hook) {
    await session.subscribeChanges(hook);
  },
};

// --- Google Calendar (packages/gatekeeper-google/src/types.d.ts) -------------------------------

const DAY = 86_400_000;
/** Each backfill pass reads one window of mail or events. */
const WINDOW_DAYS = 7;

interface WindowCursor {
  /** The window still to read starts here (ISO). Backfill walks forward to now. */
  from: string;
}

function windowOf(
  cursor: string | null,
  ctx: PullContext,
): { from: Date; to: Date; next: string; more: boolean } {
  const parsed = cursor ? (JSON.parse(cursor) as WindowCursor) : { from: ctx.since };
  const from = new Date(Math.max(Date.parse(parsed.from), Date.parse(ctx.since)));
  const now = Date.parse(ctx.now);
  const to = new Date(Math.min(from.getTime() + WINDOW_DAYS * DAY, now));
  const more = to.getTime() < now;
  // Catch-up re-reads the last hour so late arrivals are not missed (ingest dedupes).
  const nextFrom = more ? to : new Date(Math.max(to.getTime() - 3_600_000, from.getTime()));
  return { from, to, next: JSON.stringify({ from: nextFrom.toISOString() }), more };
}

/** Most events one pass reads from one window. */
const CALENDAR_PASS_MAX = 500;

/** Reconciliation reads at most this many ids per window (a full listing is fewer). */
const RECONCILE_MAX = 2500;

function calendarTime(
  t: { kind: "date"; date: string } | { kind: "dateTime"; dateTime: string },
): string {
  return t.kind === "date"
    ? new Date(`${t.date}T00:00:00.000Z`).toISOString()
    : new Date(t.dateTime).toISOString();
}

export const googleCalendarAdapter: SyncAdapter = {
  kind: "calendar",
  async pull(session: Session, cursor, ctx) {
    const w = windowOf(cursor, ctx);
    ctx.tracker.reset();
    const events = (await session.listEvents({
      timeMin: w.from,
      timeMax: w.to,
      includeDescriptions: true,
      maxResults: CALENDAR_PASS_MAX,
    })) as {
      id: string;
      private?: true;
      title: string;
      start: { kind: "date"; date: string } | { kind: "dateTime"; dateTime: string };
      end: { kind: "date"; date: string } | { kind: "dateTime"; dateTime: string };
      status: string;
      location?: string;
      description?: string;
      htmlLink?: string;
      attendees?: { email: string; displayName?: string; organizer?: boolean }[];
    }[];
    // One listEvents call is one observation: restricted means none of it is written.
    if (ctx.tracker.restricted) return { ...emptyPull(w.next, w.more), restricted: events.length };
    // An event its owner marked private stays out of the CRM.
    const items: SyncItem[] = events
      .filter((e) => !e.private)
      .map((e) => {
        const attendees = (e.attendees ?? []).map((a) => ({ email: a.email, name: a.displayName }));
        const organizer = e.attendees?.find((a) => a.organizer);
        return {
          kind: "meeting",
          op: "upsert",
          providerId: e.id,
          uid: `google:${e.id}`,
          title: e.title,
          description: snippetOf(e.description),
          startsAt: calendarTime(e.start),
          endsAt: calendarTime(e.end),
          location: e.location ?? null,
          url: e.htmlLink ?? null,
          organizer: organizer ? (addresses([{ email: organizer.email }])[0] ?? null) : null,
          attendees: addresses(attendees),
          cancelled: e.status === "cancelled",
        };
      });
    return { ...emptyPull(w.next, w.more), items };
  },
  async listIds(session: Session, from, to) {
    const events = (await session.listEvents({
      timeMin: from,
      timeMax: to,
      maxResults: RECONCILE_MAX,
    })) as { id: string }[];
    return { ids: events.map((e) => e.id), complete: events.length < RECONCILE_MAX };
  },
};

// --- Outlook calendars (packages/gatekeeper-microsoft/src/types.d.ts) ---------------------------

/** The first 12 bytes of the SHA-256, as hex. */
async function shortHash(text: string): Promise<string> {
  return (await sha256Hex(text)).slice(0, 24);
}

export const outlookCalendarAdapter: SyncAdapter = {
  kind: "calendar",
  async pull(session: Session, cursor, ctx) {
    const w = windowOf(cursor, ctx);
    ctx.tracker.reset();
    const events = (await session.listEvents({
      start: w.from.toISOString(),
      end: w.to.toISOString(),
      maxResults: CALENDAR_PASS_MAX,
    })) as {
      id: string;
      start: string;
      end: string;
      subject?: string;
      preview?: string;
      location?: string;
      webLink?: string;
      private?: true;
      cancelled?: true;
      organizer?: { address: string; name?: string };
      attendees?: { address?: string; email?: string; name?: string }[];
    }[];
    if (ctx.tracker.restricted) return { ...emptyPull(w.next, w.more), restricted: events.length };
    const items: SyncItem[] = [];
    for (const e of events) {
      // An event its owner marked private stays out of the CRM.
      if (e.private) continue;
      const uid = await shortHash(`${e.organizer?.address ?? ""}|${e.start}|${e.subject ?? ""}`);
      items.push({
        kind: "meeting",
        op: "upsert",
        providerId: e.id,
        uid: `outlook.${uid}`,
        title: e.subject ?? null,
        description: snippetOf(e.preview),
        startsAt: new Date(e.start).toISOString(),
        endsAt: new Date(e.end).toISOString(),
        location: e.location ?? null,
        url: e.webLink ?? null,
        organizer: e.organizer ? (addresses([e.organizer])[0] ?? null) : null,
        attendees: addresses(e.attendees ?? []),
        cancelled: e.cancelled === true,
      });
    }
    return { ...emptyPull(w.next, w.more), items };
  },
  async listIds(session: Session, from, to) {
    const events = (await session.listEvents({
      start: from.toISOString(),
      end: to.toISOString(),
      maxResults: RECONCILE_MAX,
    })) as { id: string }[];
    return { ids: events.map((e) => e.id), complete: events.length < RECONCILE_MAX };
  },
};

/** The adapter for a vendor's resource, if sync supports it. */
export function adapterFor(vendor: string, kind: SyncKind): SyncAdapter | null {
  if (vendor === "fake") return kind === "mail" ? fakeMailAdapter : fakeCalendarAdapter;
  if (vendor === "google") return kind === "calendar" ? googleCalendarAdapter : null;
  if (vendor === "microsoft") return kind === "calendar" ? outlookCalendarAdapter : null;
  return null;
}
