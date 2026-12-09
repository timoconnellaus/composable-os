import { Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { Icon, type LucideIcon } from "./icon.tsx";
import { theme } from "./theme.ts";

export interface Tab<K extends string> {
  key: K;
  label: string;
  /** Drawn above the label: `import { Truck } from "lucide-react-native"`. */
  icon?: LucideIcon;
}

/**
 * A bar of tabs along the bottom of the app. Each tab is at least 48 high (Apple asks 44pt,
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
  icon,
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
      accessibilityState={{ selected }}
      style={[styles.tab, selected ? styles.tabCurrent : null]}
      onPress={onPress}
    >
      {icon ? <Icon icon={icon} size={24} tone={selected ? "primary" : "muted"} /> : null}
      <Text style={[styles.label, selected ? styles.current : null]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    // The bar spans its place, whatever the view that holds it aligns to.
    alignSelf: "stretch",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.color.border,
    backgroundColor: theme.color.background,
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
  label: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  current: { color: theme.color.chromeCurrent, fontFamily: theme.font.family, fontWeight: "600" },
});
