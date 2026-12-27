import { PrivateChatScreen } from "../../../blocks/native-chat/private-chat.tsx";
import { chatsProps } from "./data/chats.ts";

/** A member's private chat with their coach. */
export default function Preview() {
  return (
    <PrivateChatScreen
      hooks={chatsProps.own}
      outbox={chatsProps.outbox}
      of={{ chatId: "cnv_tess" }}
      back="Chats"
      onBack={() => {}}
      zone="Europe/London"
      locale="en-GB"
    />
  );
}
