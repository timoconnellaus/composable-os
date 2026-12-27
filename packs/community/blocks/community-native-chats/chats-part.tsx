// Chats as an app's Home takes them (`memberTabs`' `chats`): the button across from the title and
// the screen it opens, or an alert opens at one chat.
import type { ReactNode } from "react";
import { ChatsButton } from "./chats-button.tsx";
import { type ChatsProps, ChatsScreen } from "./chats-screen.tsx";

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
  };
}
