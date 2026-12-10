import type { ReactNode } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

/**
 * A screen: a title and its content, scrolling, inside the safe area. A tap on a button lands
 * while the keyboard is open (it does not only close the keyboard), so a form or a set's tick
 * takes one tap.
 */
export function Screen({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <View style={styles.body}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.background },
  // The body grows to the screen's height when what it holds is shorter, so a layer the design
  // fills the rest with (a photo) fills it; longer, it scrolls.
  content: { padding: theme.space.md, flexGrow: 1 },
  // The brand's heading face, weight and case (the design's title is bound to them).
  title: {
    fontSize: theme.font.title,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    color: theme.color.text,
    fontFamily: theme.font.headingFamily,
    marginBottom: theme.space.md,
  },
  body: { gap: theme.space.md, flexGrow: 1 },
});
