import { ChevronRight } from "lucide-react-native";
import {
  ImageBackground,
  type ImageSourcePropType,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface HeroLookProps {
  image?: "none" | "picture";
  rootPress?: Omit<PressableProps, "style" | "children">;
  kicker: string;
  title: string;
  line: string;
  picture?: ImageSourcePropType;
}

function HeroLook({ image = "none", rootPress, kicker, title, line, picture }: HeroLookProps) {
  return (
    <Pressable {...rootPress}>
      <ImageBackground style={[styles.root, image === "none" && styles.root2]} source={picture}>
        <View style={styles.words}>
          <Text style={[styles.kicker, image === "picture" && styles.kicker2]}>{kicker}</Text>
          {/* Twice the size of the words round it already: it grows less, so one long word still fits. */}
          <Text
            style={[styles.title, image === "picture" && styles.title2]}
            maxFontSizeMultiplier={1.3}
          >
            {title}
          </Text>
          <Text style={[styles.line, image === "picture" && styles.line2]}>{line}</Text>
        </View>
        {image === "picture" ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <ChevronRight size={24} strokeWidth={2} color={theme.color.onImage} />
          </View>
        ) : (
          <Icon icon={ChevronRight} tone="onPrimary" />
        )}
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: 12,
    padding: theme.space.md,
    alignItems: "center",
    borderRadius: 12,
    overflow: "hidden",
  },
  root2: { backgroundColor: theme.color.primary },
  words: {
    flexDirection: "column",
    gap: theme.space.xs,
    alignItems: "flex-start",
    flex: 1,
    minWidth: 0,
  },
  kicker: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.color.onPrimary,
  },
  kicker2: { color: theme.color.onImage },
  title: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    textTransform: theme.font.headingCase,
    color: theme.color.onPrimary,
  },
  title2: { color: theme.color.onImage },
  line: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    color: theme.color.onPrimary,
  },
  line2: { color: theme.color.onImage },
});

/**
 * The next thing on a phone's home: a kicker, a title and a line, on the brand's colour or a
 * picture. The whole card is the press, which opens what it names.
 */
export function Hero({
  onPress,
  ...look
}: Omit<HeroLookProps, "rootPress"> & {
  onPress?: () => void;
}) {
  return (
    <HeroLook
      {...look}
      rootPress={{
        accessibilityRole: "button",
        "aria-disabled": !onPress,
        disabled: !onPress,
        onPress,
      }}
    />
  );
}

export type HeroProps = Parameters<typeof Hero>[0];
