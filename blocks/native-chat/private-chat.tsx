// One person's chat with the business, or with whoever looks after them (stage 159, ADRs 2193 and
// 2194; the mock-ups .kim/mockups/gym/community/member-app.html#gym and #coach). Read again every few
// seconds while it is open. Who may write, and that a private chat closes when that person no
// longer looks after them, are the host's answers. A message in a private chat can be sent to the
// business, with the ten before it if they choose; the other side isn't told.
import {
  CHAT_MAX_CHARS,
  type ChatOpening,
  type ChatOutbox,
  type ChatsHooks,
  formatDay,
  type PrivateMessage,
  say,
} from "@composable-os/client";
import { Flag } from "lucide-react-native";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Text } from "../native-base/text.tsx";
import { ChatPage, ClosedBar, WriteBar } from "./chat-page.tsx";
import { MessageSheet } from "./message-sheet.tsx";
import { ChatLine, Messages, type ShownMessage, whenOf } from "./messages.tsx";
import { useKeptMessages } from "./use-kept.ts";

export type PrivateChatHooks = Pick<
  ChatsHooks,
  "useMyChats" | "useChat" | "useReadChat" | "useReportChat"
>;

/** The messages and, in their place among them, each time an admin opened the chat to read it. */
function shownOf(
  messages: readonly PrivateMessage[],
  openings: readonly ChatOpening[],
  zone: string | null | undefined,
): ShownMessage[] {
  const day = (iso: string) => formatDay(iso, { year: false, ...(zone ? { zone } : {}) });
  return [
    ...messages.map((m) => ({ id: m.id, words: m.words, at: m.at, yours: m.yours, name: m.name })),
    ...openings.map((one) => ({
      id: `opened-${one.at}`,
      words: say(`${one.name} opened this chat to read it, until ${day(one.until)}: ${one.reason}`),
      at: one.at,
      yours: false,
      name: one.name,
      line: true,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

/** Only what the other one said can be reported. */
const theirs = (message: ShownMessage) => !message.yours;

/** A page of what was said before, over the newest, and the way to the one before that. */
function Earlier({
  hooks,
  chatId,
  cursor,
  draw,
}: {
  hooks: Pick<PrivateChatHooks, "useChat">;
  chatId: string;
  cursor: string;
  draw: (messages: readonly PrivateMessage[]) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const read = hooks.useChat(open ? chatId : null, cursor);
  // A new message moves where a page starts: what was read stays until the next answer.
  const before = useRef(read.data);
  if (read.data) before.current = read.data;
  const page = read.data ?? before.current;
  if (!open || !page) {
    return (
      <Button
        quiet
        label={read.error ? say("Try again") : say("Show earlier messages")}
        busy={open && read.isPending}
        onPress={() => (read.error ? void read.refetch?.() : setOpen(true))}
      />
    );
  }
  return (
    <>
      {page.nextCursor ? (
        <Earlier hooks={hooks} chatId={chatId} cursor={page.nextCursor} draw={draw} />
      ) : null}
      {draw(page.messages)}
    </>
  );
}

export function PrivateChatScreen({
  hooks,
  outbox,
  of,
  back,
  onBack,
  zone,
  locale,
}: {
  hooks: PrivateChatHooks;
  outbox: ChatOutbox;
  /** The chat by its id (from an alert), or who it is with: `business`, or a staff account. */
  of: { chatId: string } | { with: string };
  /** The screen before this one. */
  back: string;
  onBack: () => void;
  /** The business's time zone; the phone's when none. */
  zone?: string | null;
  locale?: string;
}) {
  const mine = hooks.useMyChats();
  const business = mine.data?.business ?? null;
  const found =
    "chatId" in of
      ? business?.chatId === of.chatId
        ? business
        : mine.data?.people.find((one) => one.chatId === of.chatId)
      : of.with === "business"
        ? business
        : mine.data?.people.find((one) => one.userId === of.with);
  const to = !found ? null : "userId" in found ? (found.userId as string) : "business";
  const chatId = found?.chatId ?? ("chatId" in of ? of.chatId : null);
  const chat = hooks.useChat(chatId);
  const { mutateAsync: markRead } = hooks.useReadChat();
  const report = hooks.useReportChat();

  const [words, setWords] = useState("");
  const [on, setOn] = useState<ShownMessage | null>(null);
  const [reporting, setReporting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const messages = chat.data?.messages ?? [];
  const has = useMemo(
    () => new Set((chat.data?.messages ?? []).flatMap((m) => (m.key ? [m.key] : []))),
    [chat.data],
  );
  const { kept, send, dismiss, again } = useKeptMessages({
    outbox,
    kind: "private",
    chat: to ?? "",
    has,
    read: chat.data ?? mine.data,
    onSent: () => {
      void mine.refetch?.();
      void chat.refetch?.();
    },
  });

  // How many were new as it was opened: the line stays over the first of them while it is open.
  const unread = useRef<number | null>(null);
  if (unread.current === null && found) unread.current = found.unread;
  const [newFrom, setNewFrom] = useState<string | null | undefined>(undefined);
  const newest = messages.find((m) => !m.yours)?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new message from the other side.
  useEffect(() => {
    if (!chat.data || !chatId) return;
    if (newFrom === undefined) {
      const said = messages.filter((m) => !m.yours);
      const count = Math.min(unread.current ?? 0, said.length);
      setNewFrom(count ? (said[count - 1]?.id ?? null) : null);
    }
    if (newest)
      void markRead({ chatId }).then(
        () => mine.refetch?.(),
        () => undefined,
      );
  }, [chatId, newest]);

  const title = chat.data?.name ?? found?.name ?? "";
  const isPrivate = to !== null && to !== "business";
  const canWrite = chat.data?.canWrite ?? found?.canWrite ?? false;
  const closeSheet = () => {
    setOn(null);
    setReporting(false);
    setProblem(null);
  };
  const sendReport = async (include: number) => {
    if (!on || !chatId) return;
    try {
      const { readers } = await report.mutateAsync({ chatId, messageId: on.id, include });
      closeSheet();
      setSaid(
        readers
          ? say(`Sent to the {term:business}. ${title} isn't told.`)
          : say(
              `Your report is kept. But ${title} is the only person who reads reports here, so nobody else has seen it.`,
            ),
      );
    } catch {
      setProblem(say("It wasn't sent. Try again."));
    }
  };
  // One from before this page is left out while there are older messages to show first.
  const oldest = chat.data?.nextCursor ? (messages.at(-1)?.at ?? "") : "";
  const openings = (chat.data?.openings ?? []).filter((one) => one.at >= oldest);
  const lost = (mine.error && !mine.data) || (chat.error && !chat.data);
  const draw = (page: readonly PrivateMessage[]) => (
    <Messages
      messages={shownOf([...page], [], zone)}
      zone={zone}
      locale={locale}
      {...(isPrivate ? { onPress: setOn, mayPress: theirs } : {})}
    />
  );
  return (
    <>
      <ChatPage
        title={title}
        line={isPrivate ? say("Private chat") : found ? say("Anyone on the team can answer") : null}
        back={back}
        onBack={onBack}
        foot={
          to === null ? null : canWrite ? (
            <WriteBar
              label={say(`Message ${title}`)}
              value={words}
              onChangeText={setWords}
              maxLength={CHAT_MAX_CHARS}
              ready={words.trim().length > 0}
              problem={problem && !on ? problem : null}
              onSend={() => {
                const going = words.trim();
                setProblem(null);
                setSaid(null);
                setWords("");
                send({ words: going }).catch(() => {
                  setWords(going);
                  setProblem(say("This phone couldn't keep it. Try again."));
                });
              }}
            />
          ) : (
            <ClosedBar
              words={
                isPrivate
                  ? say("This chat is closed. Message the {term:business} instead.")
                  : say("Messages are off right now. Call or email the {term:business} instead.")
              }
            />
          )
        }
      >
        {lost ? (
          <View>
            <Banner tone="attention" message={say("We couldn't load this chat.")} />
            <Button
              quiet
              label={say("Try again")}
              onPress={() => {
                void mine.refetch?.();
                void chat.refetch?.();
              }}
            />
          </View>
        ) : mine.isPending || (chatId !== null && chat.isPending) ? (
          <PageSkeleton shape="list" label={title} />
        ) : mine.data && !found ? (
          <Text tone="muted">{say("This chat isn't there any more.")}</Text>
        ) : (
          <>
            {chatId && chat.data?.nextCursor ? (
              <Earlier hooks={hooks} chatId={chatId} cursor={chat.data.nextCursor} draw={draw} />
            ) : null}
            {isPrivate && !chat.data?.nextCursor ? (
              <ChatLine>
                {say(
                  "This is between you two. If an admin opens it to read it, you're told who and why.",
                )}
              </ChatLine>
            ) : null}
            {!messages.length && !kept.length ? (
              <ChatLine>
                {isPrivate
                  ? say(`Say hello to ${title}.`)
                  : say("Ask us anything. Someone on the team answers here.")}
              </ChatLine>
            ) : null}
            <Messages
              messages={shownOf(messages, openings, zone)}
              newFrom={newFrom ?? null}
              kept={kept}
              zone={zone}
              locale={locale}
              {...(isPrivate ? { onPress: setOn, mayPress: theirs } : {})}
              onDismiss={dismiss}
              onAgain={again}
            />
            {said ? <ChatLine>{said}</ChatLine> : null}
          </>
        )}
      </ChatPage>
      <MessageSheet
        message={on}
        when={whenOf(on?.at ?? null, { zone, locale })}
        problem={problem}
        onClose={closeSheet}
        options={
          reporting
            ? [
                {
                  key: "one",
                  label: say("Send this message"),
                  onPress: () => void sendReport(0),
                },
                {
                  key: "ten",
                  label: say("Send it with the 10 before it"),
                  onPress: () => void sendReport(10),
                },
              ]
            : [
                {
                  key: "report",
                  label: say("Report to the {term:business}"),
                  line: say("An admin reads what you send, and no more of the chat."),
                  icon: Flag,
                  onPress: () => setReporting(true),
                },
              ]
        }
      />
    </>
  );
}
