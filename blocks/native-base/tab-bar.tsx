import { Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import type { LucideIcon } from "./icon.tsx";
import { theme } from "./theme.ts";

export interface Tab<K extends string> {
  key: K;
  label: string;
  /** Drawn above the label: `import { Truck } from "lucide-react-native"`. */
  icon?: LucideIcon;
}

/**
 * A bar of tabs along the bottom of the app, drawn on the app's chrome in the chrome's own
 * colours (theme.ts: the background's until a brand gives the bar its own, so a brand's line for
 * the open tab is always read on the ground it was chosen for). Each tab is at least 48 high (Apple asks 44pt,
 * Android 48dp), with its icon above its label when it has one. The space the phone keeps under
 * the bar (the home indicator, Android's navigation bar) is left clear: give `inset` from the
 * app's safe-area insets (`useSafeAreaInsets().bottom`), or React Native's SafeAreaView keeps it
 * clear on iOS.
 */
export function TabBar<K extends string>({
  tabs,
  current,
  onChange,
  inset,
}: {
  tabs: readonly Tab<K>[];
  current: K;
  onChange: (key: K) => void;
  /** The height the phone keeps under the bar, when the app knows it. */
  inset?: number;
}) {
  const bar = (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {tabs.map((tab) => (
        <TabBarTab
          key={tab.key}
          label={tab.label}
          icon={tab.icon}
          current={tab.key === current}
          onPress={() => onChange(tab.key)}
        />
      ))}
    </View>
  );
  return inset === undefined ? (
    <SafeAreaView style={styles.bar}>{bar}</SafeAreaView>
  ) : (
    <View style={[styles.bar, { paddingBottom: inset }]}>{bar}</View>
  );
}

/** One tab of the bar (Native / Tab): its label, its icon above it when it has one. */
export function TabBarTab({
  label,
  icon: Glyph,
  current,
  onPress,
}: {
  label: string;
  icon?: LucideIcon | undefined;
  /** The tab whose screen is shown. */
  current?: boolean;
  onPress: () => void;
}) {
  const selected = Boolean(current);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={selected}
      style={[styles.tab, selected ? styles.tabCurrent : null]}
      onPress={onPress}
    >
      {Glyph ? (
        // Beside its label it says nothing more, so a screen reader skips it. Drawn here, not
        // with Icon: its colours are the chrome's, which no other icon takes.
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Glyph
            size={24}
            strokeWidth={2}
            color={selected ? theme.color.chromeCurrent : theme.color.chromeMuted}
          />
        </View>
      ) : null}
      {/* Five labels across a small phone: with the phone's text at its largest they ran over each
          other, so they grow a little and never past their tab. A screen reader has the label. */}
      <Text
        style={[styles.label, selected ? styles.current : null]}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    // The bar spans its place, whatever the view that holds it aligns to.
    alignSelf: "stretch",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.color.chromeBorder,
    backgroundColor: theme.color.chrome,
  },
  tabs: { flexDirection: "row" },
  tab: {
    flex: 1,
    minHeight: theme.target,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: theme.space.sm + theme.space.xs,
    paddingHorizontal: theme.space.xs,
    borderTopWidth: 3,
    borderTopColor: "transparent",
  },
  /** The tab shown: a line over it in the chrome's own colour, which a brand's bar may change. */
  tabCurrent: { borderTopColor: theme.color.chromeCurrent },
  label: {
    fontSize: theme.font.small,
    color: theme.color.chromeMuted,
    fontFamily: theme.font.family,
  },
  current: { color: theme.color.chromeCurrent, fontFamily: theme.font.family, fontWeight: "600" },
});
