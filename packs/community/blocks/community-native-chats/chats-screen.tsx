// Chats in the app (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#chats): the
// groups someone is in, then the business and whoever looks after them. Pressing one opens it over
// the list. Which there are is the host's answer: a child has none, and a group's chat goes from
// the list when they leave it or it is turned off.
import {
  type ChatOutbox,
  type ChatsHooks,
  type MyChat,
  type PhotosHooks,
  type PhotoUpload,
  type ShownPhoto,
  say,
} from "@composable-os/client";
import {
  type CommunityHooks,
  firstName,
  type GroupChatHooks,
  type GroupChatRow,
  refusalOf,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { ChatRow } from "../native-chat/chat-row.tsx";
import { type PrivateChatHooks, PrivateChatScreen } from "../native-chat/private-chat.tsx";
import type { PhotoDevice } from "../native-photos/add-photo.tsx";
import { GroupChatScreen } from "./group-chat.tsx";

/** What the screens call: `createGroupChatHooks` and `createCommunityHooks` together. */
export type GroupScreenHooks = Pick<
  GroupChatHooks,
  | "useGroupChats"
  | "useGroupChat"
  | "useUnsend"
  | "useLikeMessage"
  | "useReadGroupChat"
  | "useChatAlerts"
> &
  Pick<CommunityHooks, "useReport" | "useBlock" | "useLeave" | "useRulesRead">;

/** What adding and seeing photos takes. Without it the chats are words alone. */
export interface ChatPhotos {
  hooks: Pick<PhotosHooks, "usePhotos" | "useDeletePhoto"> &
    Partial<Pick<PhotosHooks, "useTakePhotoDown">>;
  device: PhotoDevice;
  upload: PhotoUpload;
  onSave?: ((photo: ShownPhoto) => Promise<boolean>) | undefined;
}

export interface ChatsProps {
  chats: GroupScreenHooks;
  own: PrivateChatHooks & Pick<ChatsHooks, "useMyChats">;
  /** `createChatOutbox`, with `private` and `group`: one for the signed-in person. */
  outbox: ChatOutbox;
  photos?: ChatPhotos | undefined;
  /** The business's time zone; the phone's when none. */
  zone?: string | null | undefined;
  locale?: string | undefined;
}

type Open = { group: string } | { chatId: string } | { with: string };

/** The chat an alert names: `group:<id>` or `chat:<id>`; nothing for the list. */
export function chatAt(at: string | undefined): Open | null {
  const [kind, id] = at?.split(/:(.*)/s) ?? [];
  if (!id) return null;
  return kind === "group" ? { group: id } : kind === "chat" ? { chatId: id } : null;
}

/** The last thing said, as the list shows it. */
function lastLine(chat: GroupChatRow): string | null {
  if (chat.parents) return t("community.chat.parents");
  const { last } = chat;
  if (!last) return chat.lead ? t("community.app.runs", { name: chat.lead }) : null;
  const name = last.yours ? t("community.chat.you") : firstName(last.name);
  if (last.gone) return t("community.chat.gone", { name });
  return t("community.chat.said", { name, words: last.words ?? t("community.chat.photo") });
}
const privateLine = (chat: MyChat, before: string): string =>
  chat.last
    ? chat.last.yours
      ? t("community.chat.said", { name: t("community.chat.you"), words: chat.last.words })
      : chat.last.words
    : before;

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

export function ChatsScreen({
  at,
  back,
  onBack,
  chats,
  own,
  outbox,
  photos,
  zone,
  locale,
}: ChatsProps & {
  /** What to open first, from an alert: `chatAt`. */
  at?: string | undefined;
  /** The screen before this one: "Home". */
  back: string;
  onBack: () => void;
}) {
  const [open, setOpen] = useState<Open | null>(() => chatAt(at));
  const [left, setLeft] = useState<string | null>(null);
  const groups = chats.useGroupChats();
  const mine = own.useMyChats();
  const reread = () => {
    void groups.refetch?.();
    void mine.refetch?.();
  };
  const close = () => {
    setOpen(null);
    reread();
  };
  const where = { zone: zone ?? null, ...(locale ? { locale } : {}) };
  if (open && "group" in open) {
    return (
      <GroupChatScreen
        key={open.group}
        chats={chats}
        outbox={outbox}
        photos={photos}
        id={open.group}
        back={t("community.chat.title")}
        onBack={close}
        onLeft={(name) => {
          setLeft(t("community.chat.left", { name }));
          close();
        }}
        {...where}
      />
    );
  }
  if (open) {
    return (
      <PrivateChatScreen
        hooks={own}
        outbox={outbox}
        of={open}
        back={t("community.chat.title")}
        onBack={close}
        {...where}
      />
    );
  }
  const go = (next: Open) => {
    setLeft(null);
    setOpen(next);
  };
  const inGroups = groups.data?.chats ?? [];
  const business = mine.data?.business ?? null;
  const people = mine.data?.people ?? [];
  const pending = groups.isPending || mine.isPending;
  const failed = (groups.error && !groups.data) || (mine.error && !mine.data);
  const child = mine.data?.refusal === "age";
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={t("community.chat.title")} />
          {failed ? (
            <>
              <Banner
                tone="attention"
                message={say(refusalOf(groups.error ?? mine.error).message)}
              />
              <Button quiet label={t("community.app.tryAgain")} onPress={reread} />
            </>
          ) : null}
          {child ? (
            <NoticeCard title={t("community.chat.age")} line={t("community.chat.ageLine")} />
          ) : pending && !inGroups.length && !business ? (
            <PageSkeleton shape="list" label={t("community.chat.title")} />
          ) : !failed && !inGroups.length && !business && !people.length ? (
            <EmptyState
              title={t("community.chat.none")}
              line={t("community.chat.noneLine")}
              action={null}
            />
          ) : null}
          {inGroups.length ? (
            <>
              <Heading>{t("community.chat.groups")}</Heading>
              <List>
                {inGroups.map((chat) => (
                  <ChatRow
                    key={chat.id}
                    name={chat.name}
                    line={lastLine(chat)}
                    unread={chat.unread}
                    onPress={() => go({ group: chat.id })}
                  />
                ))}
              </List>
            </>
          ) : null}
          {business || people.length ? (
            <>
              <Heading>{t("community.chat.business")}</Heading>
              <List>
                {business ? (
                  <ChatRow
                    business
                    name={business.name}
                    line={privateLine(business, t("community.chat.messageBusiness"))}
                    unread={business.unread}
                    onPress={() => go({ with: "business" })}
                  />
                ) : null}
                {people.map((chat) => (
                  <ChatRow
                    key={chat.userId}
                    name={chat.name}
                    line={
                      chat.canWrite
                        ? privateLine(chat, t("community.chat.yourStaff"))
                        : t("community.chat.was")
                    }
                    unread={chat.unread}
                    onPress={() => go({ with: chat.userId })}
                  />
                ))}
              </List>
            </>
          ) : null}
        </Screen>
      </View>
      {left ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Notice message={left} hasAction={false} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.background },
  page: { flex: 1, minHeight: 0 },
  heading: {
    marginTop: theme.space.sm,
    fontSize: theme.font.sectionHead,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    fontFamily: theme.font.headingFamily,
  },
  toast: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm, paddingBottom: 12 },
});
