// Chats as an app's Home takes them (`memberTabs`' `chats`): the button across from the title and
// the screen it opens, or an alert opens at one chat. `group` is one group's chat by itself, for a
// page of something the group is for (a challenge, stage 184).
import type { ReactNode } from "react";
import { ChatsButton } from "./chats-button.tsx";
import { type ChatsProps, ChatsScreen } from "./chats-screen.tsx";
import { GroupChatScreen } from "./group-chat.tsx";

export function chatsPart(props: ChatsProps) {
  return {
    button: (onPress: () => void): ReactNode => (
      <ChatsButton chats={props.chats} own={props.own} onPress={onPress} />
    ),
    screen: ({
      at,
      back,
      onBack,
    }: {
      at?: string | undefined;
      back: string;
      onBack: () => void;
    }): ReactNode => <ChatsScreen {...props} at={at} back={back} onBack={onBack} />,
    group: ({ id, back, onBack }: { id: string; back: string; onBack: () => void }): ReactNode => (
      <GroupChatScreen
        chats={props.chats}
        outbox={props.outbox}
        photos={props.photos}
        id={id}
        back={back}
        onBack={onBack}
        onLeft={onBack}
        zone={props.zone ?? null}
        {...(props.locale ? { locale: props.locale } : {})}
      />
    ),
  };
}
