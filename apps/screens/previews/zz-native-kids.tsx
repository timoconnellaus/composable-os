import { ChatsScreen } from "../../../packs/community/blocks/community-native-chats/chats-screen.tsx";
import { chatsProps } from "./data/chats.ts";

/** A group's chat, opened as its alert opens it. */
export default function Preview() {
  return <ChatsScreen {...chatsProps} at="group:grp_kids" back="Home" onBack={() => {}} />;
}
