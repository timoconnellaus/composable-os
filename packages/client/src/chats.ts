// A person's chats in an app (stage 159, ADRs 2193 and 2194): the headless entry the phone parts
// share. Their one chat with the business and those with whoever looks after them, read again every
// few seconds while one is open, and messages kept on the phone until the host has them.
//
// It holds no rules: who may write to whom, that a child has no chat and what is kept are the
// host's. The words of a chat are the person's: never put them in a log or an alert.
import { ApiError, NetworkError } from "./errors.ts";
import { type ClientHolding, type PackClient, packHooks, type UseMutation } from "./hooks.ts";
import { createOutbox, type Outbox, type OutboxStorage } from "./outbox.ts";

/** How often an open chat, and the list of them, is read again. */
export const CHAT_POLL_MS = 4_000;
export const CHATS_POLL_MS = 20_000;
/** The longest message; the host says so too. */
export const CHAT_MAX_CHARS = 4000;

export interface ChatLast {
  words: string;
  at: string;
  yours: boolean;
}
/** One of the person's chats: `chatId` is null before anything was said. */
export interface MyChat {
  chatId: string | null;
  name: string;
  /** False where the business turned it off, or that person no longer looks after them. */
  canWrite: boolean;
  unread: number;
  last: ChatLast | null;
}
export interface MyChats {
  /** `age`: chats are for adults. */
  refusal: "age" | null;
  business: MyChat | null;
  people: (MyChat & { userId: string })[];
}
export interface PrivateMessage {
  id: string;
  words: string;
  at: string;
  yours: boolean;
  name: string;
  /** The app's own name for one of yours. */
  key: string | null;
}
/** An admin opened this chat to read it, and why. */
export interface ChatOpening {
  name: string;
  reason: string;
  at: string;
  until: string;
}
export interface PrivateChat {
  kind: "business" | "private";
  name: string;
  /** For staff: the person. */
  personId: string | null;
  canWrite: boolean;
  /** Newest first. */
  messages: PrivateMessage[];
  openings: ChatOpening[];
  nextCursor: string | null;
}
/** One of a member of staff's private chats. */
export interface StaffChat {
  chatId: string | null;
  personId: string;
  name: string;
  unread: number;
  last: ChatLast | null;
}

/** The operations this entry calls, as the generated client types them. */
export type ChatsOperations = {
  "chat.mine": { kind: "query"; input: Record<string, never>; output: MyChats };
  "chat.list": { kind: "query"; input: { personId?: string }; output: { chats: StaffChat[] } };
  "chat.get": { kind: "query"; input: { chatId: string; cursor?: string }; output: PrivateChat };
  "chat.send": {
    kind: "mutation";
    input: { to: string; key: string; words: string };
    output: { id: string; chatId: string };
  };
  "chat.markRead": { kind: "mutation"; input: { chatId: string }; output: { read: boolean } };
  "chat.report": {
    kind: "mutation";
    input: { chatId: string; messageId: string; include?: number; note?: string };
    output: { reportId: string };
  };
};
export type ChatsClient = PackClient<ChatsOperations>;

/** The app's `useQuery`, as far as a chat uses it: read again on a clock while it is shown. */
export type ChatsUseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  enabled?: boolean;
  refetchInterval?: number | false;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** Which operations each hook calls. */
export const CHATS_HOOKS_CALL = {
  useMyChats: ["chat.mine"],
  useStaffChats: ["chat.list"],
  useChat: ["chat.get"],
  useSendChat: ["chat.send"],
  useReadChat: ["chat.markRead"],
  useReportChat: ["chat.report"],
} as const;

/** `createChatsHooks({ useQuery, useMutation }, api)`: the hooks the client can back. */
export function createChatsHooks<C extends ClientHolding>(
  react: { useQuery: ChatsUseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, CHATS_HOOKS_CALL, (api: ChatsClient) => allChatsHooks(react, api));
}

function allChatsHooks(
  { useQuery, useMutation }: { useQuery: ChatsUseQuery; useMutation: UseMutation },
  api: ChatsClient,
) {
  return {
    useMyChats: () => useQuery({ ...api.query("chat.mine", {}), refetchInterval: CHATS_POLL_MS }),
    /** A member of staff's own private chats; with a person, that one's alone. */
    useStaffChats: (personId?: string) =>
      useQuery({
        ...api.query("chat.list", personId ? { personId } : {}),
        refetchInterval: CHATS_POLL_MS,
      }),
    /** A page of a chat; the newest (`cursor` left out) is read again while it is open. */
    useChat: (chatId: string | null, cursor?: string) =>
      useQuery({
        ...api.query("chat.get", { chatId: chatId ?? "", ...(cursor ? { cursor } : {}) }),
        enabled: chatId !== null,
        refetchInterval: cursor ? false : CHAT_POLL_MS,
      }),
    useSendChat: () => useMutation(api.mutation("chat.send")),
    useReadChat: () => useMutation(api.mutation("chat.markRead")),
    useReportChat: () => useMutation(api.mutation("chat.report")),
  };
}
export type ChatsHooks = ReturnType<typeof allChatsHooks>;

// --- Messages kept until they are sent -----------------------------------------------------------

/** A message as it waits on the phone. Its id is its `key` at the host, which keeps it once. */
export interface ChatToSend {
  /** Which chat it is in, as its screen names it. */
  chat: string;
  words: string;
  photo?: string;
  answers?: string;
}
export type ChatOutbox = Outbox<ChatToSend>;

/** Sends one kind of message: a pack's own chats bring theirs. */
export type SendChat = (message: ChatToSend & { key: string }) => Promise<unknown>;

/** Text kept while the app is open, for an app that gives nowhere to keep it. */
export function memoryStorage(): OutboxStorage {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}

/** Sends a private chat's message: what `createChatOutbox` takes as `private`. */
export const sendPrivate =
  (client: ClientHolding & { readonly operations: { readonly "chat.send": unknown } }): SendChat =>
  ({ chat, key, words }) =>
    (client as unknown as ChatsClient).mutation("chat.send").mutationFn({ to: chat, key, words });

/**
 * The phone's own list of messages not sent yet: `send` has one function for each kind of chat
 * (`private` here, `group` from the Community pack). `key` names whose they are, so that someone
 * who signs in on the same phone never sends another person's.
 */
export function createChatOutbox({
  person,
  send,
  storage = memoryStorage(),
}: {
  person: string;
  send: Readonly<Record<string, SendChat>>;
  storage?: OutboxStorage;
}): ChatOutbox {
  return createOutbox<ChatToSend>({
    storage,
    key: `chats:${person}`,
    send: async ({ id, kind, input }) => {
      const how = send[kind];
      if (!how) throw new NetworkError(`No way to send a ${kind} message yet`);
      await how({ ...input, key: id });
    },
  });
}

/** Every platform has these; this package is written for no one of them. */
const { setTimeout, clearTimeout } = globalThis as unknown as {
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (timer: unknown) => void;
};

/** How long a message waits before it is tried again with no chat open. */
export const CHAT_RETRY_MS = 15_000;

/**
 * Sends what waits while the app is open, whichever screen is shown; an open chat also tries with
 * each answer it reads. Returns the way to stop.
 */
export function keepSending(outbox: ChatOutbox, every = CHAT_RETRY_MS): () => void {
  let timer: unknown = null;
  let stopped = false;
  const later = () => {
    if (stopped || timer || !outbox.entries().some((entry) => entry.refusal === null)) return;
    timer = setTimeout(() => {
      timer = null;
      void outbox
        .flush()
        .catch(() => undefined)
        .then(later);
    }, every);
  };
  const stop = outbox.subscribe(later);
  void outbox.ready().then(later, () => undefined);
  return () => {
    stopped = true;
    stop();
    if (timer) clearTimeout(timer);
  };
}

/** Takes every message not sent yet off the phone: whoever signs in next never sends them. */
export async function forgetChats(outbox: ChatOutbox): Promise<void> {
  await outbox.ready();
  await Promise.all(outbox.entries().map((entry) => outbox.dismiss(entry.id)));
}

/** A new message's own name: 21 letters and digits, made on the phone. */
export function chatKey(random: () => number = Math.random): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(21);
  const crypto = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => unknown } })
    .crypto;
  if (crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(random() * 256);
  return [...bytes].map((b) => letters[b % letters.length]).join("");
}

/** What the host turned a message down for, in its own `reason` or `rule`; null for anything else. */
export function chatRefusal(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const read = (value: unknown) => (value ?? {}) as { reason?: unknown; rule?: unknown };
  const details = read(error.details);
  const why = details.reason ?? details.rule;
  return typeof why === "string" ? why : null;
}

// --- What a screen draws -------------------------------------------------------------------------

/** Pieces of a message: words, and the web addresses in it, which open outside the app. */
export type ChatPiece = { words: string; url?: string };

/** Only `http` and `https` addresses become links; anything else stays words. */
export function chatPieces(words: string): ChatPiece[] {
  const out: ChatPiece[] = [];
  let from = 0;
  for (const found of words.matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
    // A full stop, comma or closing bracket after an address is the sentence's.
    const url = found[0].replace(/[.,!?;:)\]}'’”]+$/, "");
    if (!/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(url)) continue;
    if (found.index > from) out.push({ words: words.slice(from, found.index) });
    out.push({ words: url, url });
    from = found.index + url.length;
  }
  if (from < words.length) out.push({ words: words.slice(from) });
  return out;
}
