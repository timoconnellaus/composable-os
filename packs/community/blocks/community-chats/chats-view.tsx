// The business's side of the chats (stage 159): the groups' chats and the reader's own private
// ones on the left, the one that is open on the right. On a phone, one or the other. A message is
// drawn by the shared conversation, so a chat here looks as a person's texts do. It holds no data:
// chats-screen.tsx gives it.
import { initials } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Chat,
  Conversation,
  ConversationHead,
  type ConversationText,
} from "../ui-conversation/conversation.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { LoadMore } from "../ui-load-more/load-more.tsx";
import { MessageWriter } from "../ui-message-writer/message-writer.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ChatRow {
  key: string;
  name: string;
  /** The last thing said, or who the chat is for. */
  line: string;
  when: string;
  /** How many are new to the reader: their private chats count them. */
  unread?: number;
}

export interface OpenChat {
  name: string;
  detail: string;
  texts: ConversationText[];
  loading: boolean;
  onEarlier?: (() => void) | undefined;
  fetchingEarlier?: boolean | undefined;
  words: string;
  onWords: (words: string) => void;
  onSend: () => void;
  sending: boolean;
  /** Why nobody writes here now. */
  closed: string | null;
  refused: string | null;
  open?: { label: string; onPress: () => void } | undefined;
}

export interface ChatsViewProps {
  /** Null while they load. */
  groups: ChatRow[] | null;
  own: ChatRow[];
  off: boolean;
  refused: string | null;
  chosen: string | null;
  onChoose: (key: string | null) => void;
  chat: OpenChat | null;
}

function Rows({
  title,
  rows,
  chosen,
  onChoose,
}: {
  title: string;
  rows: ChatRow[];
  chosen: string | null;
  onChoose: (key: string) => void;
}) {
  return (
    <section aria-label={title}>
      <h2 className="px-3 pt-3 pb-1 font-medium text-muted-foreground text-xs">{title}</h2>
      <ul>
        {rows.map((row) => (
          <li key={row.key} className="border-b">
            <Button
              variant="ghost"
              className={cn(
                "h-auto min-h-13 w-full justify-start gap-2.5 rounded-none px-3 py-2.5 text-left font-normal",
                row.key === chosen && "bg-accent",
              )}
              aria-current={row.key === chosen ? "true" : undefined}
              onClick={() => onChoose(row.key)}
            >
              <Avatar className="size-8" aria-hidden>
                <AvatarFallback className="text-xs">{initials(row.name)}</AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium text-sm">{row.name}</span>
                <span className="truncate text-muted-foreground text-xs">{row.line}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 text-muted-foreground text-xs">
                {row.when}
                {row.unread ? <Badge>{row.unread}</Badge> : null}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Opened({ chat, onBack }: { chat: OpenChat; onBack: () => void }) {
  return (
    <Chat>
      <ConversationHead
        name={chat.name}
        detail={chat.detail}
        leading={
          <Button
            variant="ghost"
            size="icon"
            className="phone:size-11 md:hidden"
            aria-label={t("community.chats.back")}
            onClick={onBack}
          >
            <ArrowLeftIcon />
          </Button>
        }
        actions={
          chat.open ? (
            <Button variant="outline" size="sm" className="phone:h-11" onClick={chat.open.onPress}>
              {chat.open.label}
            </Button>
          ) : null
        }
      />
      {chat.loading ? (
        <div className="flex-1 p-4">
          <PageSkeleton inPage shape="list" label={chat.name} />
        </div>
      ) : (
        <Conversation
          label={chat.name}
          empty={t("community.chats.quiet")}
          texts={chat.texts}
          before={
            chat.onEarlier ? (
              <LoadMore
                variant="ghost"
                className="self-center phone:h-11"
                fetching={chat.fetchingEarlier ?? false}
                onClick={chat.onEarlier}
              >
                {t("community.chat.earlier")}
              </LoadMore>
            ) : null
          }
        />
      )}
      <MessageWriter
        value={chat.words}
        onValueChange={chat.onWords}
        label={t("community.chats.write", { name: chat.name })}
        placeholder={t("community.chats.write", { name: chat.name })}
        words={{ send: t("community.chats.send") }}
        onSend={chat.onSend}
        sending={chat.sending}
        {...(chat.closed ? { blocked: { words: chat.closed } } : {})}
      />
      {chat.refused ? <FieldError className="px-4 pb-3">{chat.refused}</FieldError> : null}
    </Chat>
  );
}

export function ChatsView(props: ChatsViewProps) {
  const { groups, own, chat } = props;
  const list: ReactNode =
    groups === null ? (
      props.refused ? null : (
        <div className="px-3">
          <PageSkeleton shape="list" label={t("community.chats.title")} />
        </div>
      )
    ) : groups.length || own.length ? (
      <>
        {groups.length ? (
          <Rows
            title={t("community.chats.groups")}
            rows={groups}
            chosen={props.chosen}
            onChoose={props.onChoose}
          />
        ) : null}
        {own.length ? (
          <Rows
            title={t("community.chats.own")}
            rows={own}
            chosen={props.chosen}
            onChoose={props.onChoose}
          />
        ) : null}
      </>
    ) : (
      <div className="p-3">
        <EmptyState
          className="border-0"
          title={t("community.chats.none")}
          description={t("community.chats.noneLine")}
        />
      </div>
    );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title={t("community.chats.title")} description={t("community.chats.line")} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-4 sm:px-6">
        {props.refused ? <FieldError>{props.refused}</FieldError> : null}
        {props.off && groups?.length ? (
          <Alert role="note">
            <AlertDescription>{t("community.chats.off")}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex h-[70dvh] min-h-90 overflow-hidden rounded-md border bg-card">
          <div
            className={cn(
              "min-h-0 w-full overflow-y-auto md:w-80 md:shrink-0 md:border-r",
              props.chosen && "hidden md:block",
            )}
          >
            {list}
          </div>
          <div className={cn("min-h-0 min-w-0 flex-1", !props.chosen && "hidden md:block")}>
            {chat ? (
              <Opened chat={chat} onBack={() => props.onChoose(null)} />
            ) : (
              <p className="grid h-full place-content-center p-6 text-muted-foreground text-sm">
                {t("community.chats.choose")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
