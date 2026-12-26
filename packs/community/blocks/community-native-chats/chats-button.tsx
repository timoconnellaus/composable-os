// The way to Chats from a tab's title (stage 159; the mock-up
// .kim/mockups/gym/community/member-app.html#home): a speech bubble with how many messages are new.
import type { ChatsHooks } from "@composable-os/client";
import type { GroupChatHooks } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { MessageCircle } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { theme } from "../native-base/theme.ts";
import { NewCount } from "../native-chat/chat-row.tsx";

export function ChatsButton({
  chats,
  own,
  onPress,
}: {
  /** `createGroupChatHooks`. */
  chats: Pick<GroupChatHooks, "useGroupChats">;
  /** `createChatsHooks`: the chats with the business and its people. */
  own: Pick<ChatsHooks, "useMyChats">;
  onPress: () => void;
}) {
  const groups = chats.useGroupChats();
  const mine = own.useMyChats();
  // Nothing to open: a child, or a business with no chats of any kind.
  const some =
    Boolean(groups.data?.chats.length) ||
    Boolean(mine.data && (mine.data.business || mine.data.people.length));
  if (!some) return null;
  const count =
    (groups.data?.chats ?? []).reduce((sum, chat) => sum + chat.unread, 0) +
    (mine.data?.business?.unread ?? 0) +
    (mine.data?.people ?? []).reduce((sum, chat) => sum + chat.unread, 0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? t("community.chat.openNew", { count }) : t("community.chat.open")}
      onPress={onPress}
      style={styles.press}
    >
      <Icon icon={MessageCircle} />
      {count ? (
        <View style={styles.count}>
          <NewCount count={count} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  count: { position: "absolute", top: 3, right: 1 },
});
