import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { theme } from "./theme.ts";

export type { LucideIcon };

/**
 * An icon from lucide, the set the web blocks use (`lucide-react`), in a colour of the theme. A
 * block imports the icon it wants from `lucide-react-native` and draws it with this:
 * `<Icon icon={Search} />`. An icon beside words says nothing more, so it is hidden from screen
 * readers; one that stands alone is given a `label`.
 */
export function Icon({
  icon: Glyph,
  size = 24,
  tone = "text",
  label,
}: {
  icon: LucideIcon;
  size?: number;
  /** `chromeMuted` and `chromeCurrent` are for an icon on the app's chrome (the tab bar). */
  tone?: "text" | "muted" | "primary" | "onPrimary" | "danger" | "chromeMuted" | "chromeCurrent";
  /** What the icon says when nothing beside it does. */
  label?: string;
}) {
  const drawn = (
    <Glyph
      size={size}
      strokeWidth={2}
      color={
        tone === "muted"
          ? theme.color.muted
          : tone === "primary"
            ? theme.color.primary
            : tone === "onPrimary"
              ? theme.color.onPrimary
              : tone === "danger"
                ? theme.color.danger
                : tone === "chromeMuted"
                  ? theme.color.chromeMuted
                  : tone === "chromeCurrent"
                    ? theme.color.chromeCurrent
                    : theme.color.text
      }
    />
  );
  return label ? (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      {drawn}
    </View>
  ) : (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {drawn}
    </View>
  );
}
