// One chat in a list of them (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#chats):
// a face, whose it is, the last thing said, and how many are new. The whole row is the press.
import { say } from "@composable-os/client";
import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** The first letters of the first and last words of a name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => [...(word ?? "")][0] ?? "")
    .join("")
    .toLocaleUpperCase();
}

/** The circle beside a name; in the brand's colour for the business. The name beside it is read. */
export function ChatFace({
  name,
  business = false,
  size = 42,
}: {
  name: string;
  business?: boolean;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.face,
        { width: size, height: size, borderRadius: size / 2 },
        business ? styles.faceBusiness : null,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Text
        style={[
          styles.faceWords,
          { fontSize: Math.round(size * 0.36) },
          business ? styles.faceBusinessWords : null,
        ]}
      >
        {initialsOf(name)}
      </Text>
    </View>
  );
}

/** A count in the brand's colour: how many are new. */
export function NewCount({ count }: { count: number }) {
  return (
    <View style={styles.count} aria-hidden>
      <Text style={styles.countWords}>{count > 99 ? "99+" : String(count)}</Text>
    </View>
  );
}

export function ChatRow({
  name,
  line,
  unread,
  business = false,
  onPress,
}: {
  name: string;
  /** The last thing said, or who it is. */
  line?: string | null;
  unread: number;
  business?: boolean;
  onPress: () => void;
}) {
  const label = [name, unread ? say(`${unread} new`) : null, line].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.row}
    >
      <ChatFace name={name} business={business} />
      <View style={styles.words}>
        <Text size="body" weight={unread ? "semibold" : "regular"} numberOfLines={1}>
          {name}
        </Text>
        {line ? (
          <Text tone="muted" numberOfLines={1} style={styles.line}>
            {line}
          </Text>
        ) : null}
      </View>
      {unread ? <NewCount count={unread} /> : <Icon icon={ChevronRight} tone="muted" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 66,
    paddingHorizontal: 14,
    paddingVertical: theme.space.sm,
  },
  words: { flex: 1, minWidth: 0, gap: 3 },
  line: { fontSize: 14, lineHeight: 18 },
  face: { alignItems: "center", justifyContent: "center", backgroundColor: theme.color.border },
  faceBusiness: { backgroundColor: theme.color.primary },
  faceWords: { fontWeight: "700" },
  faceBusinessWords: { color: theme.color.onPrimary },
  count: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: theme.color.primary,
  },
  countWords: { fontSize: 12, fontWeight: "700", color: theme.color.onPrimary },
});
