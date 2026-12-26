// One group's chat (stage 159; the mock-ups .kim/mockups/gym/community/member-app.html#run and #kids).
// Pressing a message offers a like, a reply, a report and a block, or taking back one's own;
// pressing the title, its alerts and the way out. A children's class says at the top that the chat
// is its parents' and coaches', and who the reader is there for. A message shows at once and waits
// on the phone with no signal; what was written stays when it is refused.
import type { ChatOutbox } from "@composable-os/client";
import {
  type ChatAlertsChoice,
  firstName,
  GROUP_MESSAGE_MAX,
  type GroupMessage,
  OFFERED_REASONS,
  pausedLine,
  refusalOf,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { Ban, Flag, Heart, LogOut, Reply, Trash2 } from "lucide-react-native";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { RulesView } from "../community-native-feed/new-post-view.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { ChatPage, ClosedBar, WriteBar } from "../native-chat/chat-page.tsx";
import { MessageSheet, OptionList, type SheetOption } from "../native-chat/message-sheet.tsx";
import { ChatLine, Messages, type ShownMessage, whenOf } from "../native-chat/messages.tsx";
import { useKeptMessages } from "../native-chat/use-kept.ts";
import { AddPhoto } from "../native-photos/add-photo.tsx";
import { MemberPhoto } from "../native-photos/member-photo.tsx";
import { PhotoViewer } from "../native-photos/photo-viewer.tsx";
import type { ChatPhotos, GroupScreenHooks } from "./chats-screen.tsx";

type Likes = Record<string, { count: number; mine: boolean }>;
/** What stands where a message was, since it was pressed: reported, or its writer blocked. */
type Hidden = Record<string, { at: string | null; says: string }>;

const nameOf = (message: GroupMessage) => (message.staff ? message.name : firstName(message.name));

/** A page of what was said before, over the newest, and the way to the one before that. */
function Earlier({
  chats,
  id,
  cursor,
  draw,
}: {
  chats: Pick<GroupScreenHooks, "useGroupChat">;
  id: string;
  cursor: string;
  draw: (messages: readonly GroupMessage[]) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const read = chats.useGroupChat(open ? id : null, cursor);
  // A new message moves where a page starts: what was read stays until the next answer.
  const before = useRef(read.data);
  if (read.data) before.current = read.data;
  const page = read.data ?? before.current;
  if (!open || !page) {
    return (
      <Button
        quiet
        label={t(read.error ? "community.app.tryAgain" : "community.chat.earlier")}
        busy={open && read.isPending}
        onPress={() => (read.error ? void read.refetch?.() : setOpen(true))}
      />
    );
  }
  return (
    <>
      {page.nextCursor ? (
        <Earlier chats={chats} id={id} cursor={page.nextCursor} draw={draw} />
      ) : null}
      {draw(page.messages)}
    </>
  );
}

/** The pictures of a page of messages, drawn in their bubbles and opened full screen. */
function PageOf({
  messages,
  photos,
  draw,
}: {
  messages: readonly GroupMessage[];
  photos: ChatPhotos | undefined;
  draw: (messages: readonly GroupMessage[], photo: (m: GroupMessage) => ReactNode) => ReactNode;
}) {
  return photos ? (
    <WithPhotos messages={messages} photos={photos} draw={draw} />
  ) : (
    draw(messages, (m) =>
      m.photo ? <Text style={styles.noPhoto}>{t("community.chat.photo")}</Text> : null,
    )
  );
}

function WithPhotos({
  messages,
  photos,
  draw,
}: {
  messages: readonly GroupMessage[];
  photos: ChatPhotos;
  draw: (messages: readonly GroupMessage[], photo: (m: GroupMessage) => ReactNode) => ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const has = messages.filter((m) => m.photo && !m.gone);
  const read = photos.hooks.usePhotos(has.map((m) => m.photo as string));
  return (
    <>
      {draw(messages, (m) =>
        m.photo ? (
          <MemberPhoto
            large
            photo={read.data?.get(m.photo)}
            label={t("community.chat.photoTitle", { name: m.name })}
            onPress={() => setOpen(m.photo)}
            onLapsed={() => void read.refetch?.()}
          />
        ) : null,
      )}
      <PhotoViewer
        photos={has
          .map((m) => ({ id: m.photo as string, by: m.name, words: m.words ?? undefined }))
          .reverse()}
        open={open}
        onOpen={setOpen}
        onClose={() => setOpen(null)}
        hooks={photos.hooks}
        onSave={photos.onSave}
        onTakenDown={() => setOpen(null)}
      />
    </>
  );
}

/** The photo going with the message being written. Taken off again, the host deletes it. */
function PhotoToSend({
  photos,
  onAdded,
  onRemoved,
}: {
  photos: ChatPhotos;
  onAdded: (id: string) => void;
  onRemoved: () => void;
}) {
  const remove = photos.hooks.useDeletePhoto();
  return (
    <AddPhoto
      asks
      use="shared"
      device={photos.device}
      upload={photos.upload}
      onAdded={(added) => onAdded(added.id)}
      onRemoved={(removed) => {
        onRemoved();
        void remove.mutateAsync({ id: removed.id }).catch(() => undefined);
      }}
    />
  );
}

export function GroupChatScreen({
  chats,
  outbox,
  photos,
  id,
  back,
  onBack,
  onLeft,
  zone,
  locale,
}: {
  chats: GroupScreenHooks;
  outbox: ChatOutbox;
  photos?: ChatPhotos | undefined;
  id: string;
  back: string;
  onBack: () => void;
  /** They left the group: the list says so. */
  onLeft: (name: string) => void;
  zone?: string | null;
  locale?: string;
}) {
  const read = chats.useGroupChat(id);
  const { mutateAsync: markRead } = chats.useReadGroupChat();
  const like = chats.useLikeMessage();
  const unsend = chats.useUnsend();
  const alerts = chats.useChatAlerts();
  const report = chats.useReport();
  const block = chats.useBlock();
  const leave = chats.useLeave();
  const rulesRead = chats.useRulesRead();

  const [words, setWords] = useState("");
  const [photo, setPhoto] = useState<{ adding: boolean; id: string | null }>({
    adding: false,
    id: null,
  });
  const [answers, setAnswers] = useState<GroupMessage | null>(null);
  const [on, setOn] = useState<string | null>(null);
  const [why, setWhy] = useState(false);
  const [sheet, setSheet] = useState<"about" | "leave" | null>(null);
  const [rules, setRules] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [likes, setLikes] = useState<Likes>({});
  const [hidden, setHidden] = useState<Hidden>({});
  const [chosen, setChosen] = useState<ChatAlertsChoice | null>(null);

  const data = read.data;
  const about = data?.chat;
  const you = data?.you;
  const messages = data?.messages ?? [];
  const reread = () => void read.refetch?.();
  const has = useMemo(
    () => new Set((data?.messages ?? []).flatMap((m) => (m.key ? [m.key] : []))),
    [data],
  );
  const { kept, send, dismiss, again } = useKeptMessages({
    outbox,
    kind: "group",
    chat: id,
    has,
    read: data,
    onSent: reread,
  });

  const [newFrom, setNewFrom] = useState<string | null | undefined>(undefined);
  const newest = messages.find((m) => !m.yours)?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new message from someone else.
  useEffect(() => {
    if (!data) return;
    if (newFrom === undefined) {
      const said = messages.filter((m) => !m.yours);
      const count = Math.min(data.chat.unread, said.length);
      setNewFrom(count ? (said[count - 1]?.id ?? null) : null);
    }
    if (newest && data.chat.unread) void markRead({ chatId: id }).catch(() => undefined);
  }, [id, newest, Boolean(data)]);

  /** Every message read here, by id: what a press acts on. */
  const known = useRef(new Map<string, GroupMessage>());
  const shownOf = (
    page: readonly GroupMessage[],
    photoOf: (m: GroupMessage) => ReactNode,
  ): ShownMessage[] =>
    page
      .map((m): ShownMessage => {
        known.current.set(m.id, m);
        const name = nameOf(m);
        const instead = hidden[m.id]
          ? hidden[m.id]?.says
          : m.gone
            ? m.yours
              ? t("community.chat.youGone")
              : t("community.chat.gone", { name })
            : m.removed
              ? t("community.chat.removed")
              : null;
        return {
          id: m.id,
          words: m.words,
          at: m.at,
          yours: m.yours,
          name: m.name,
          staff: m.staff,
          instead: instead ?? null,
          answers: m.answers
            ? { name: m.answers.name, words: m.answers.words ?? t("community.chat.photo") }
            : null,
          likes: likes[m.id] ?? m.likes,
          photo: photoOf(m),
        };
      })
      .reverse();
  const draw = (page: readonly GroupMessage[]) => (
    <PageOf
      messages={page}
      photos={photos}
      draw={(these, photoOf) => (
        <Messages
          messages={shownOf(these, photoOf)}
          onPress={mayAct ? (m) => press(m.id) : undefined}
          zone={zone}
          locale={locale}
        />
      )}
    />
  );
  /** The newest page, with what stands where a reported message was: the host leaves it out. */
  const latest = (photoOf: (m: GroupMessage) => ReactNode): ShownMessage[] => {
    const from = messages.at(-1)?.at ?? "";
    const there = new Set(messages.map((m) => m.id));
    const gone = Object.entries(hidden)
      .filter(([key, one]) => !there.has(key) && (one.at ?? "") >= from)
      .map(
        ([key, one]): ShownMessage => ({
          id: key,
          words: null,
          at: one.at,
          yours: false,
          name: "",
          instead: one.says,
        }),
      );
    return [...shownOf(messages, photoOf), ...gone].sort((a, b) =>
      (a.at ?? "").localeCompare(b.at ?? ""),
    );
  };

  const press = (message: string) => {
    setProblem(null);
    setWhy(false);
    setOn(message);
  };
  const closeSheet = () => {
    setProblem(null);
    setWhy(false);
    setOn(null);
    setSheet(null);
  };
  /** Makes a call; what it is refused with is said in the sheet it was pressed in. */
  async function make(call: () => Promise<unknown>, then: () => void): Promise<void> {
    setProblem(null);
    try {
      await call();
      then();
    } catch (error) {
      setProblem(refusalOf(error).message);
    }
  }
  const settle = (message: GroupMessage, says: string) => {
    setHidden((all) => ({ ...all, [message.id]: { at: message.at, says } }));
    closeSheet();
    reread();
  };

  const paused = you?.pausedUntil ?? null;
  const mayWrite = Boolean(you?.on && about?.youWrite && !paused);
  const mayAct = Boolean(you?.on);
  const target = on ? (known.current.get(on) ?? null) : null;
  const optionsFor = (m: GroupMessage): SheetOption[] => {
    if (why) {
      return OFFERED_REASONS.map((reason) => ({
        key: reason.value,
        label: reason.label,
        onPress: () =>
          void make(
            () => report.mutateAsync({ kind: "message", id: m.id, reason: reason.value }),
            () => settle(m, t("community.chat.reported")),
          ),
      }));
    }
    const now = likes[m.id] ?? m.likes;
    const options: SheetOption[] = [];
    if (!m.yours && !paused) {
      options.push({
        key: "like",
        label: t(now.mine ? "community.chat.unlike" : "community.chat.like"),
        icon: Heart,
        onPress: () => {
          const next = { mine: !now.mine, count: Math.max(0, now.count + (now.mine ? -1 : 1)) };
          setLikes((all) => ({ ...all, [m.id]: next }));
          closeSheet();
          like
            .mutateAsync({ messageId: m.id, on: next.mine })
            .catch(() => setLikes((all) => ({ ...all, [m.id]: now })));
        },
      });
    }
    if (mayWrite) {
      options.push({
        key: "reply",
        label: t("community.chat.reply"),
        icon: Reply,
        onPress: () => {
          setAnswers(m);
          closeSheet();
        },
      });
    }
    if (m.yours) {
      options.push({
        key: "delete",
        label: t("community.chat.delete"),
        line: t("community.chat.deleteLine"),
        icon: Trash2,
        danger: true,
        onPress: () =>
          void make(
            () => unsend.mutateAsync({ messageId: m.id }),
            () => settle(m, t("community.chat.youGone")),
          ),
      });
      return options;
    }
    options.push({
      key: "report",
      label: t("community.chat.report"),
      icon: Flag,
      onPress: () => setWhy(true),
    });
    if (!m.staff) {
      const name = firstName(m.name);
      options.push({
        key: "block",
        label: t("community.app.block", { name }),
        line: t("community.chat.blockLine"),
        icon: Ban,
        onPress: () =>
          void make(
            () => block.mutateAsync({ of: "message", id: m.id }),
            () => settle(m, t("community.chat.blocked", { name })),
          ),
      });
    }
    return options;
  };

  if (rules && you?.houseRules) {
    return (
      <RulesView
        rules={you.houseRules.split("\n").filter((rule) => rule.trim())}
        busy={rulesRead.isPending}
        refused={problem}
        onAgree={() =>
          void make(
            () => rulesRead.mutateAsync({}),
            () => {
              setRules(false);
              reread();
            },
          )
        }
        onClose={() => {
          setProblem(null);
          setRules(false);
        }}
      />
    );
  }

  const count =
    about?.people === null || about?.people === undefined
      ? null
      : about.people === 1
        ? t("community.chat.onePerson")
        : t("community.chat.people", { count: about.people });
  const line = !about
    ? null
    : about.forChild
      ? t("community.chat.hereFor", { name: about.forChild })
      : [count, about.lead ? t("community.app.runs", { name: about.lead }) : null]
          .filter(Boolean)
          .join(" · ") || null;
  const alertsNow = chosen ?? about?.alerts ?? "all";
  const submit = () => {
    if (you?.houseRules) {
      // A first message waits for the rules, and its words are kept.
      setRules(true);
      return;
    }
    const going = words.trim();
    const sent = photo.id;
    const to = answers;
    setProblem(null);
    setWords("");
    setAnswers(null);
    setPhoto({ adding: false, id: null });
    send({
      words: going,
      ...(sent ? { photo: sent } : {}),
      ...(to ? { answers: to.id } : {}),
    }).catch(() => {
      setWords(going);
      setAnswers(to);
      setProblem(t("community.chat.notKept"));
    });
  };

  return (
    <>
      <ChatPage
        title={about?.name ?? ""}
        line={line}
        back={back}
        onBack={onBack}
        onAbout={about ? () => setSheet("about") : undefined}
        foot={
          !about ? null : mayWrite ? (
            <WriteBar
              label={t("community.chat.message", { name: about.name })}
              value={words}
              onChangeText={setWords}
              maxLength={GROUP_MESSAGE_MAX}
              ready={(words.trim().length > 0 && !photo.adding) || photo.id !== null}
              problem={on || sheet ? null : problem}
              onSend={submit}
              onPhoto={
                photos && about.photos && !photo.adding && !photo.id
                  ? () => setPhoto({ adding: true, id: null })
                  : undefined
              }
              photo={
                photos && (photo.adding || photo.id) ? (
                  <PhotoToSend
                    photos={photos}
                    onAdded={(added) => setPhoto({ adding: false, id: added })}
                    onRemoved={() => setPhoto({ adding: false, id: null })}
                  />
                ) : null
              }
              answering={
                answers
                  ? {
                      name: answers.yours ? t("community.chat.you") : nameOf(answers),
                      words: answers.words ?? t("community.chat.photo"),
                      onStop: () => setAnswers(null),
                    }
                  : null
              }
            />
          ) : (
            <ClosedBar
              words={
                paused
                  ? `${t("community.chat.paused")}. ${pausedLine(paused, zone)}`
                  : t("community.chat.staffOnly")
              }
            />
          )
        }
      >
        {read.error && !data ? (
          <View style={styles.lost}>
            <Banner
              tone="attention"
              message={
                refusalOf(read.error).kind === "not_found"
                  ? t("community.chat.lost")
                  : refusalOf(read.error).message
              }
            />
            <Button quiet label={t("community.app.tryAgain")} onPress={reread} />
          </View>
        ) : !data ? (
          <Text tone="muted" accessibilityLiveRegion="polite">
            {t("community.chat.loading")}
          </Text>
        ) : (
          <>
            {data.chat.parents || data.chat.forChild ? (
              <ChatLine>{t("community.chat.parentsLine")}</ChatLine>
            ) : null}
            {data.nextCursor ? (
              <Earlier chats={chats} id={id} cursor={data.nextCursor} draw={draw} />
            ) : null}
            {!messages.length && !kept.length ? (
              <ChatLine>{t("community.chat.empty")}</ChatLine>
            ) : null}
            <PageOf
              messages={messages}
              photos={photos}
              draw={(_, photoOf) => (
                <Messages
                  messages={latest(photoOf)}
                  newFrom={newFrom ?? null}
                  kept={kept}
                  onPress={mayAct ? (m) => press(m.id) : undefined}
                  onDismiss={dismiss}
                  onAgain={again}
                  zone={zone}
                  locale={locale}
                />
              )}
            />
          </>
        )}
      </ChatPage>
      <MessageSheet
        message={
          target
            ? {
                id: target.id,
                words: why ? null : target.words,
                at: target.at,
                yours: target.yours,
                name: target.name,
              }
            : null
        }
        when={why ? t("community.app.reportLine") : whenOf(target?.at ?? null, { zone, locale })}
        problem={problem}
        onClose={closeSheet}
        options={target ? optionsFor(target) : []}
      />
      <Sheet
        open={sheet !== null && Boolean(about)}
        title={
          sheet === "leave"
            ? t("community.chat.leaveTitle", { name: about?.name ?? "" })
            : (about?.name ?? "")
        }
        onClose={closeSheet}
      >
        {problem ? <Text tone="danger">{problem}</Text> : null}
        {sheet === "leave" ? (
          <View style={styles.leave}>
            <Text>{t("community.chat.leaveLine")}</Text>
            <Button
              label={t("community.chat.leaveYes")}
              busy={leave.isPending}
              onPress={() =>
                void make(
                  () => leave.mutateAsync({ groupId: id }),
                  () => onLeft(about?.name ?? ""),
                )
              }
            />
            <Button quiet label={t("community.chat.stay")} onPress={() => setSheet("about")} />
          </View>
        ) : (
          <>
            {count ? <Text tone="muted">{count}</Text> : null}
            <Text weight="semibold" style={styles.alerts}>
              {t("community.chat.alerts")}
            </Text>
            <View accessibilityRole="radiogroup">
              <OptionList
                options={(
                  [
                    ["all", "community.chat.alertsAll", undefined],
                    ["replies", "community.chat.alertsReplies", undefined],
                    ["none", "community.chat.alertsNone", "community.chat.alertsNoneLine"],
                  ] as const
                ).map(([value, label, more]) => ({
                  key: value,
                  label: t(label),
                  ...(more ? { line: t(more) } : {}),
                  chosen: alertsNow === value,
                  onPress: () => {
                    const before = alertsNow;
                    setChosen(value);
                    alerts.mutateAsync({ chatId: id, alerts: value }).catch((error: unknown) => {
                      setChosen(before);
                      setProblem(refusalOf(error).message);
                    });
                  },
                }))}
              />
            </View>
            {about?.youMayLeave ? (
              <OptionList
                options={[
                  {
                    key: "leave",
                    label: t("community.chat.leave"),
                    icon: LogOut,
                    onPress: () => setSheet("leave"),
                  },
                ]}
              />
            ) : null}
          </>
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  lost: { gap: theme.space.md },
  noPhoto: { padding: 13 },
  alerts: { paddingTop: theme.space.md, paddingBottom: theme.space.xs },
  leave: { gap: theme.space.md },
});
