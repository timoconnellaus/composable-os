import { type ReactNode, useContext } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { TabHead } from "./tab-head.ts";
import { theme } from "./theme.ts";

/**
 * A screen: a title and its content, scrolling, inside the safe area. A tap on a button lands
 * while the keyboard is open (it does not only close the keyboard), so a form or a set's tick
 * takes one tap. At the top of a tab the title has what the app shell puts around it (TabHead).
 */
export function Screen({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenTop {...(title ? { title } : {})}>{children}</ScreenTop>
      </ScrollView>
    </SafeAreaView>
  );
}

/** What a screen starts with, for one that scrolls itself (`ScreenList`): its title and content. */
export function ScreenTop({ title, children }: { title?: string; children: ReactNode }) {
  const head = useContext(TabHead);
  return (
    <>
      {title ? (
        head.right ? (
          <View style={styles.top}>
            <Text
              style={[styles.title, styles.beside]}
              maxFontSizeMultiplier={TITLE_GROWS}
              accessibilityRole="header"
            >
              {title}
            </Text>
            {head.right}
          </View>
        ) : (
          <Text style={styles.title} maxFontSizeMultiplier={TITLE_GROWS} accessibilityRole="header">
            {title}
          </Text>
        )
      ) : null}
      {title && head.under ? <View style={styles.under}>{head.under}</View> : null}
      <View style={styles.body}>{children}</View>
    </>
  );
}

/** A title is large already: it grows less than the words, so a long one still fits a small phone. */
const TITLE_GROWS = 1.4;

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
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    minHeight: 44,
    marginBottom: theme.space.md,
  },
  beside: { flex: 1, minWidth: 0, marginBottom: 0 },
  under: { marginBottom: theme.space.md },
  body: { gap: theme.space.md, flexGrow: 1 },
});
