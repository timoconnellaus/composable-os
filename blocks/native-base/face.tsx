import { initials, type PhotoSource } from "@composable-os/client";
import { useEffect, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Text } from "./text.tsx";
import { theme } from "./theme.ts";

/**
 * The circle beside a name: the person's picture, else their initials, in the brand's colour for
 * the business. A screen reader hears the name beside it, so not this. A picture that does not
 * load gives way to the initials, and is asked for again once (`onLapsed`).
 */
export function Face({
  name,
  source,
  business = false,
  onLapsed,
}: {
  name: string;
  source?: PhotoSource | undefined;
  business?: boolean;
  onLapsed?: (() => void) | undefined;
}) {
  const uri = source?.uri;
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new address is a new try.
  useEffect(() => setFailed(false), [uri]);
  return (
    <View
      style={[styles.face, business ? styles.business : null]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      {source && !failed ? (
        <Image
          source={source}
          resizeMode="cover"
          style={styles.picture}
          onLoad={() => setAsked(false)}
          onError={() => {
            setFailed(true);
            if (asked) return;
            setAsked(true);
            onLapsed?.();
          }}
        />
      ) : (
        <Text style={[styles.letters, business ? styles.businessLetters : null]}>
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    overflow: "hidden",
    backgroundColor: theme.color.background,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  business: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  letters: { fontSize: 13, fontWeight: "600" },
  businessLetters: { color: theme.color.onPrimary },
  picture: { width: "100%", height: "100%" },
});
