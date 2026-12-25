// A room in the list: its photo, name, whether it is theirs alone, and when it is next free. Written
// by hand to match the owner's drawing (.kim/mockups/gym/plans/member.html, "book" then Rooms).
import type { BookableRoom } from "@composable-os/pack-bookings/client";
import { nextFreeLabel, roomFits } from "@composable-os/pack-bookings/client";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../native-base/theme.ts";

export function RoomCard({
  room,
  zone,
  mediaUrl,
  onPress,
}: {
  room: BookableRoom;
  zone: string | null;
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
      {room.photo && mediaUrl ? (
        <Image
          source={{ uri: mediaUrl(room.photo.media, 960) }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          alt=""
        />
      ) : null}
      <View style={styles.words}>
        <View style={styles.name}>
          <Text style={styles.title}>{room.name}</Text>
          <Text style={styles.line}>{roomFits(room)}</Text>
        </View>
        <Text style={[styles.next, room.next ? null : styles.none]}>
          {nextFreeLabel(room.next, zone)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius * 1.5,
    overflow: "hidden",
    backgroundColor: theme.color.surface,
  },
  photo: { width: "100%", height: 104 },
  words: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: theme.space.md,
    rowGap: theme.space.xs,
    paddingHorizontal: theme.space.md,
    paddingVertical: 14,
  },
  name: { flexShrink: 1, gap: 2 },
  title: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
  },
  line: { fontFamily: theme.font.family, fontSize: theme.font.small + 1, color: theme.color.muted },
  next: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.primaryText,
  },
  none: { fontWeight: "400", color: theme.color.muted },
});
