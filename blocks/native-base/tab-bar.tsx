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
      {tabs.map((tab) => {
        const selected = tab.key === current;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            style={styles.tab}
            onPress={() => onChange(tab.key)}
          >
            {tab.icon ? (
              <Icon icon={tab.icon} size={24} tone={selected ? "primary" : "muted"} />
            ) : null}
            <Text style={[styles.label, selected ? styles.current : null]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  return inset === undefined ? (
    <SafeAreaView style={styles.bar}>{bar}</SafeAreaView>
  ) : (
    <View style={[styles.bar, { paddingBottom: inset }]}>{bar}</View>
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
    paddingVertical: theme.space.xs + 2,
    paddingHorizontal: theme.space.xs,
  },
  label: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  current: { color: theme.color.primary, fontFamily: theme.font.family, fontWeight: "600" },
});
