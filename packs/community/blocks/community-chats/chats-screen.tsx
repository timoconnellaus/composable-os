// Chats, for the business's own people (stage 159): every group's chat, read and answered under a
// first name marked Staff, and the reader's own private chats with the people they look after. The
// host says which there are and who may write; an open one is read again every few seconds. A
// message kept its own name, so pressing Send twice says it once.
import { chatKey, formatClock, formatDay, type ScreenLinks } from "@composable-os/client";
import {
  type CommunityHooks,
  firstName,
  GROUP_MESSAGE_MAX,
  refusalOf,
  type StaffGroupChat,
  whenSaid,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import type { ConversationText } from "../ui-conversation/conversation.tsx";
import { type ChatRow, ChatsView, type OpenChat } from "./chats-view.tsx";

export type StaffChatHooks = Pick<
  CommunityHooks,
  "useStaffGroupChats" | "useStaffGroupChat" | "useStaffSay" | "useStaffChatPhotos"
> &
  Partial<
    Pick<CommunityHooks, "useStaffChats" | "useChat" | "useSendChat" | "useReadChat" | "useToCheck">
  >;

type Message = StaffGroupChat["messages"][number];
type Own = Required<Pick<StaffChatHooks, "useChat" | "useSendChat" | "useReadChat">>;

/** One in an address: `group-<id>`, or `person-<id>` for a private chat. */
function chatOf(key: string | null | undefined): { kind: "group" | "person"; id: string } | null {
  const [, kind, id] = /^(group|person)-(.+)$/.exec(key ?? "") ?? [];
  return id ? { kind: kind as "group" | "person", id } : null;
}

const dayOf = (at: string | null) => (at ? formatDay(at, { weekday: "short", year: false }) : "");
const timeOf = (at: string | null) => (at ? formatClock(at) : "");

/** What the box holds, and the name of the message it becomes: a new one once it is sent. */
function useWriting(send: (key: string, words: string) => Promise<unknown>, sent: () => void) {
  const [words, setWords] = useState("");
  const [refused, setRefused] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const key = useRef(chatKey());
  return {
    words,
    refused,
    sending,
    onWords(next: string) {
      // Other words are another message: the host answers a name it has seen with the first one.
      if (refused) key.current = chatKey();
      setRefused(null);
      setWords(next.slice(0, GROUP_MESSAGE_MAX));
    },
    async onSend() {
      if (sending || !words.trim()) return;
      setSending(true);
      try {
        await send(key.current, words.trim());
        key.current = chatKey();
        setWords("");
        setRefused(null);
        sent();
      } catch (error) {
        setRefused(refusalOf(error).message);
      } finally {
        setSending(false);
      }
    },
  };
}

/** Pages read so far, each after the first asked for by its cursor. */
function useEarlier() {
  const [cursors, setCursors] = useState<readonly string[]>([]);
  return { cursors, more: (cursor: string) => setCursors((all) => [...all, cursor]) };
}

function groupTexts(
  messages: readonly Message[],
  photos: ReadonlyMap<string, string> | undefined,
  onCheck: ((message: Message) => void) | undefined,
): ConversationText[] {
  return messages.map((m) => {
    const name = m.staff ? t("community.chats.staff", { name: m.name }) : m.name;
    const url = m.photo ? photos?.get(m.photo) : undefined;
    return {
      id: m.id,
      from: m.staff ? "us" : "them",
      text: m.words ?? "",
      day: dayOf(m.at),
      time: timeOf(m.at),
      ...(m.staff ? { sentBy: { kind: "person" as const, name } } : { name }),
      ...(m.gone ? { instead: t("community.chat.gone", { name: firstName(m.name) }) } : {}),
      ...(m.answers
        ? {
            answers: { name: m.answers.name, text: m.answers.words ?? t("community.chat.photo") },
          }
        : {}),
      ...(m.photo
        ? {
            picture: url ? (
              <img
                src={url}
                alt={t("community.chats.photo", { name: m.name })}
                className="mb-1 max-h-72 w-full rounded-md object-contain"
              />
            ) : (
              <span className="block text-xs">{t("community.chat.photo")}</span>
            ),
          }
        : {}),
      ...(m.likes.count
        ? {
            note:
              m.likes.count === 1
                ? t("community.chats.oneLike")
                : t("community.chats.likes", { count: m.likes.count }),
          }
        : {}),
      ...(onCheck && !m.gone
        ? {
            action: (
              <Button
                variant="link"
                size="inline"
                className="px-1 text-xs phone:min-h-11"
                aria-label={t("community.chats.checkLabel", { name: firstName(m.name) })}
                onClick={() => onCheck(m)}
              >
                {t("community.chats.check")}
              </Button>
            ),
          }
        : {}),
    };
  });
}

type Frame = Omit<Parameters<typeof ChatsView>[0], "chat">;

/** One page older than the last: mounted by its cursor, it hands what it read to the one above. */
function useGroupPages(community: StaffChatHooks, id: string) {
  const { cursors, more } = useEarlier();
  const newest = community.useStaffGroupChat(id);
  const older = community.useStaffGroupChat(cursors.length ? id : null, cursors.at(-1));
  const [kept, setKept] = useState<ReadonlyMap<string, StaffGroupChat>>(new Map());
  const cursor = cursors.at(-1);
  useEffect(() => {
    if (cursor && older.data)
      setKept((all) => new Map(all).set(cursor, older.data as StaffGroupChat));
  }, [cursor, older.data]);
  const pages = cursors.map((one) => kept.get(one)).filter((page) => page !== undefined);
  const seen = new Set<string>();
  // Newest first, as the host gives them; a message on two pages is drawn once.
  const messages = [newest.data, ...pages]
    .flatMap((page) => page?.messages ?? [])
    .filter((m) => !seen.has(m.id) && seen.add(m.id))
    .reverse();
  const waiting = pages.length < cursors.length;
  const next = waiting ? null : (pages.at(-1) ?? newest.data)?.nextCursor;
  // The button stays while a page is fetched, and a page that failed is asked for again by it.
  const onEarlier = waiting ? () => void older.refetch?.() : next ? () => more(next) : undefined;
  return { newest, messages, fetchingEarlier: waiting && !older.error, onEarlier };
}

function GroupOpen({
  community,
  links,
  id,
  frame,
}: {
  community: StaffChatHooks;
  links?: ScreenLinks | undefined;
  id: string;
  frame: Frame;
}) {
  const { newest, messages, fetchingEarlier, onEarlier } = useGroupPages(community, id);
  const say = community.useStaffSay();
  const writing = useWriting(
    (key, words) => say.mutateAsync({ chatId: id, key, words }),
    () => void newest.refetch?.(),
  );
  const photos = community.useStaffChatPhotos(
    messages.flatMap((m) => (m.photo && !m.gone ? [m.photo] : [])).slice(-50),
  );
  // Removing a message is for whoever checks reports: a coach who may not isn't offered it.
  const checks = Boolean(community.useToCheck?.().data);
  const chat = newest.data?.chat;
  const problem = newest.error && !newest.data ? refusalOf(newest.error).message : null;
  const count =
    chat?.people == null
      ? null
      : chat.people === 1
        ? t("community.chat.onePerson")
        : t("community.chat.people", { count: chat.people });
  const open: OpenChat = {
    name: chat?.name ?? "",
    detail: [
      chat?.parents ? t("community.chats.parentsLine") : count,
      chat && !chat.peopleWrite ? t("community.chats.staffOnly") : null,
    ]
      .filter(Boolean)
      .join(" · "),
    texts: groupTexts(
      messages,
      photos.data,
      links && checks ? (m) => links.go(links.screen("check", `message-${m.id}`)) : undefined,
    ),
    loading: newest.isPending,
    onEarlier,
    fetchingEarlier,
    words: writing.words,
    onWords: writing.onWords,
    onSend: () => void writing.onSend(),
    sending: writing.sending,
    closed: frame.off ? t("community.chats.closed") : null,
    refused: writing.refused ?? problem,
    open: links
      ? {
          label: t("community.chats.group"),
          onPress: () => links.go(links.record("community.group", id)),
        }
      : undefined,
  };
  return <ChatsView {...frame} chat={open} />;
}

function OwnOpen({
  hooks,
  links,
  chatId,
  personId,
  name,
  frame,
}: {
  hooks: Own;
  links?: ScreenLinks | undefined;
  chatId: string | null;
  personId: string;
  name: string;
  frame: Frame;
}) {
  const read = hooks.useChat(chatId);
  const send = hooks.useSendChat();
  const { mutateAsync: markRead } = hooks.useReadChat();
  const writing = useWriting(
    (key, words) => send.mutateAsync({ to: personId, key, words }),
    () => void read.refetch?.(),
  );
  const messages = [...(read.data?.messages ?? [])].reverse();
  const newest = messages.findLast((m) => !m.yours)?.id;
  useEffect(() => {
    if (chatId && newest) void markRead({ chatId }).catch(() => undefined);
  }, [chatId, newest, markRead]);
  const first = firstName(name);
  return (
    <ChatsView
      {...frame}
      chat={{
        name,
        detail: t("community.chats.privateLine"),
        texts: messages.map((m) => ({
          id: m.id,
          from: m.yours ? "us" : "them",
          text: m.words,
          day: dayOf(m.at),
          time: timeOf(m.at),
          ...(m.yours ? {} : { name: first }),
        })),
        loading: chatId !== null && read.isPending,
        words: writing.words,
        onWords: writing.onWords,
        onSend: () => void writing.onSend(),
        sending: writing.sending,
        closed: read.data && !read.data.canWrite ? t("community.chats.closed") : null,
        refused:
          writing.refused ?? (read.error && !read.data ? refusalOf(read.error).message : null),
        open: links
          ? {
              label: t("community.chats.person", { name: first }),
              onPress: () => links.go(links.record("person", personId)),
            }
          : undefined,
      }}
    />
  );
}

/** Without the operation the client has no private chats: none are listed. */
const NONE: NonNullable<StaffChatHooks["useStaffChats"]> = () => ({
  data: { chats: [] },
  isPending: false,
  error: null,
});

export function GroupChats({
  community,
  links,
  recordId,
}: {
  community: StaffChatHooks;
  links?: ScreenLinks;
  /** The one the address opens: "group-…", or "person-…" for a private chat. */
  recordId?: string;
}) {
  const groups = community.useStaffGroupChats();
  const useOwn = community.useStaffChats ?? NONE;
  const own = useOwn();
  const [chosen, setChosen] = useState<string | null>(() =>
    chatOf(recordId) ? (recordId ?? null) : null,
  );
  const open = chatOf(chosen);
  const known = own.data?.chats.find(
    (chat) => open?.kind === "person" && chat.personId === open.id,
  );
  // Someone they look after and have said nothing to yet: the host says so for that person alone.
  const named = useOwn(open?.kind === "person" ? open.id : undefined);
  const mine = known ?? named.data?.chats.find((chat) => chat.personId === open?.id);

  const rows: ChatRow[] | null = groups.data
    ? groups.data.chats.map((chat) => ({
        key: `group-${chat.id}`,
        name: chat.name,
        line: chat.last
          ? chat.last.gone
            ? t("community.chat.gone", { name: firstName(chat.last.name) })
            : t("community.chat.said", {
                name: firstName(chat.last.name),
                words: chat.last.words ?? t("community.chat.photo"),
              })
          : t("community.chats.quiet"),
        when: chat.last ? whenSaid(chat.last.at) : "",
      }))
    : null;
  const frame: Frame = {
    groups: rows,
    own: (own.data?.chats ?? []).map((chat) => ({
      key: `person-${chat.personId}`,
      name: chat.name,
      line: chat.last
        ? chat.last.yours
          ? t("community.chat.said", { name: t("community.chat.you"), words: chat.last.words })
          : chat.last.words
        : t("community.chats.quiet"),
      when: chat.last ? whenSaid(chat.last.at) : "",
      unread: chat.unread,
    })),
    off: groups.data?.on === false,
    refused: groups.error && !groups.data ? refusalOf(groups.error).message : null,
    chosen,
    onChoose: setChosen,
  };
  if (open?.kind === "group") {
    return (
      <GroupOpen key={open.id} community={community} links={links} id={open.id} frame={frame} />
    );
  }
  const { useChat, useSendChat, useReadChat } = community;
  if (mine && useChat && useSendChat && useReadChat) {
    return (
      <OwnOpen
        key={mine.personId}
        hooks={{ useChat, useSendChat, useReadChat }}
        links={links}
        chatId={mine.chatId}
        personId={mine.personId}
        name={mine.name}
        frame={frame}
      />
    );
  }
  return <ChatsView {...frame} chat={null} />;
}
