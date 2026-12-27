// A member's photo in a list or a post (stage 150, ADR 2102; the mock-up
// .kim/mockups/gym/members-photos/community/member-app.html). It fills the place it is given. Its
// address is the signed-in person's alone and stops working in minutes: one that does not load is
// asked for once more (`onLapsed`), and a photo that is gone leaves its place empty.
import type { ShownPhoto } from "@composable-os/client";
import { ImageOff } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { theme } from "../native-base/theme.ts";

export function MemberPhoto({
  photo,
  label,
  large = false,
  round = false,
  square = false,
  onPress,
  onLapsed,
}: {
  /** The photo as `usePhotos` gave it; none while it loads, or when it cannot be seen. */
  photo: ShownPhoto | undefined;
  /** What it is, to a screen reader: "Photo by Priya Nair". */
  label: string;
  /** The large size, for one drawn wider than half the phone. */
  large?: boolean;
  /** A person's face. */
  round?: boolean;
  /** Square corners, for one that runs to the edges of its card. */
  square?: boolean;
  /** Opens it full screen. */
  onPress?: (() => void) | undefined;
  /** Its address no longer works: `usePhotos`' refetch. */
  onLapsed?: (() => void) | undefined;
}) {
  const source = photo ? (large ? photo.large : photo.small) : undefined;
  const uri = source?.uri;
  const [failed, setFailed] = useState(false);
  // Asked for again once for each address, so a photo that cannot load is not asked for for ever.
  const asked = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new address is a new try.
  useEffect(() => setFailed(false), [uri]);
  const lost = () => {
    setFailed(true);
    if (uri && asked.current === null) {
      asked.current = uri;
      onLapsed?.();
    }
  };
  const drawn =
    source && !failed ? (
      <Image
        source={{ ...source, cache: "reload" }}
        resizeMode="cover"
        style={styles.picture}
        onError={lost}
        onLoad={() => {
          asked.current = null;
        }}
      />
    ) : failed ? (
      <Icon icon={ImageOff} tone="muted" />
    ) : null;
  const place = [styles.place, round ? styles.round : square ? styles.square : null];
  if (onPress && photo) {
    return (
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
        onPress={onPress}
        style={place}
      >
        {drawn}
      </Pressable>
    );
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={place}>
      {drawn}
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    flex: 1,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  round: { borderRadius: 999 },
  square: { borderRadius: 0 },
  picture: { width: "100%", height: "100%" },
});
