import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface Tab<K extends string> {
  key: K;
  /** A short name, one word where possible: it is drawn small under the icon, on one line. */
  label: string;
  /**
   * The tab's icon, drawn in the colour given (the brand's for the current tab, muted for the
   * rest). The app passes its own icon set's component, so the base layer needs none.
   */
  icon?: (props: { color: string; size: number }) => ReactNode;
  /** A count to draw on the icon (unread messages, say); none at 0. */
  badge?: number;
}

/**
 * A bar of tabs along the bottom of the app: an icon over a short label, as on iOS and Android
 * (an icon alone is guesswork, a label alone is hard to scan). Labels keep to one line.
 */
export function TabBar<K extends string>({
  tabs,
  current,
  onChange,
  bottomInset = 0,
}: {
  tabs: readonly Tab<K>[];
  current: K;
  onChange: (key: K) => void;
  /** The space under the bar the phone keeps for itself (its home indicator), from the safe area. */
  bottomInset?: number;
}) {
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: bottomInset }]}>
      {tabs.map((tab) => {
        const selected = tab.key === current;
        const color = selected ? theme.color.primary : theme.color.muted;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge}` : tab.label}
            accessibilityState={{ selected }}
            style={styles.tab}
            onPress={() => onChange(tab.key)}
          >
            {tab.icon ? (
              <View>
                {tab.icon({ color, size: 24 })}
                {tab.badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{tab.badge > 99 ? "99+" : tab.badge}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            <Text
              numberOfLines={1}
              style={[styles.label, { color }, selected ? styles.current : null]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.color.border,
    backgroundColor: theme.color.background,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: theme.space.xs,
    paddingVertical: theme.space.xs + 2,
  },
  label: { fontSize: 11, maxWidth: "100%" },
  current: { fontWeight: "600" },
  badge: {
    position: "absolute",
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.danger,
  },
  badgeText: { color: theme.color.onDanger, fontSize: 11, fontWeight: "700" },
});
