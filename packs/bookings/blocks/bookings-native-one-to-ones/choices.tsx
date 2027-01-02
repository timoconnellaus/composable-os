// The two small choices of booking a one to one: who it is for (chips) and how long (tiles with a
// price), and the strip of days over its times. Written by hand to match the owner's drawing
// (.kim/mockups/gym/coaching/, "book-a-coach"; ADR 1770). A day with nothing left is quieter and
// can still be pressed: the screen then says so and offers the next one that has a time.
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "../native-base/theme.ts";

export interface Choice {
  key: string;
  label: string;
  /** Under the label: a price. */
  line?: string;
}

/** One of a few, in a row that wraps. `tiles` are as wide as each other, for lengths. */
export function Choices({
  label,
  choices,
  chosen,
  onChoose,
  tiles = false,
}: {
  /** What is being chosen, as the heading over it says: "How long?". */
  label: string;
  choices: readonly Choice[];
  chosen: string;
  onChoose: (key: string) => void;
  tiles?: boolean;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.heading} accessibilityRole="header">
        {label}
      </Text>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {choices.map((choice) => {
          const on = choice.key === chosen;
          return (
            <Pressable
              key={choice.key}
              accessibilityRole="radio"
              aria-checked={on}
              onPress={() => onChoose(choice.key)}
              style={[styles.choice, tiles ? styles.tile : styles.chip, on ? styles.on : null]}
            >
              <Text style={[styles.label, on ? styles.onLabel : null]}>{choice.label}</Text>
              {choice.line ? (
                <Text style={[styles.line, on ? styles.onLabel : null]}>{choice.line}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface StripDay {
  date: string;
  /** "Thu". */
  weekday: string;
  /** "4". */
  day: string;
  /** "Tomorrow, Thu 4 Feb", for a screen reader. */
  label: string;
  /** Whether it has a time left. */
  free: boolean;
}

export function DayStrip({
  days,
  chosen,
  onChoose,
  noTimes,
}: {
  days: readonly StripDay[];
  chosen: string | null;
  onChoose: (date: string) => void;
  /** Said after a day with nothing left, for a screen reader. */
  noTimes: string;
}) {
  const at = Math.max(
    0,
    days.findIndex((d) => d.date === chosen),
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // The chosen day is in view when the strip is first drawn, with the one before it.
      contentOffset={{ x: Math.max(0, at - 1) * (DAY_WIDTH + theme.space.sm), y: 0 }}
      style={styles.strip}
      contentContainerStyle={styles.days}
      accessibilityRole="radiogroup"
    >
      {days.map((d) => {
        const on = d.date === chosen;
        return (
          <Pressable
            key={d.date}
            accessibilityRole="radio"
            aria-checked={on}
            accessibilityLabel={d.free ? d.label : `${d.label}, ${noTimes}`}
            onPress={() => onChoose(d.date)}
            style={[styles.choice, styles.day, on ? styles.on : d.free ? null : styles.none]}
          >
            <Text
              style={[styles.weekday, on ? styles.onLabel : null]}
              maxFontSizeMultiplier={DAY_GROWS}
            >
              {d.weekday}
            </Text>
            <Text
              maxFontSizeMultiplier={DAY_GROWS}
              style={[
                styles.number,
                on ? styles.onLabel : null,
                d.free || on ? null : styles.quietNumber,
              ]}
            >
              {d.day}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const DAY_WIDTH = 60;
/** A day keeps its width, so its words stop growing here. The whole date is its spoken name. */
const DAY_GROWS = 1.6;

const styles = StyleSheet.create({
  group: { gap: theme.space.sm },
  heading: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  choice: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  chip: { paddingHorizontal: 18, borderRadius: 24, maxWidth: "100%" },
  tile: {
    flexGrow: 1,
    flexBasis: 88,
    paddingHorizontal: theme.space.sm,
    paddingVertical: 10,
    borderRadius: 12,
  },
  on: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  label: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
    textAlign: "center",
  },
  line: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    color: theme.color.muted,
    textAlign: "center",
  },
  onLabel: { color: theme.color.onPrimary },
  // To the screen's edges, so a day half in view says there are more.
  strip: { marginHorizontal: -theme.space.md, flexGrow: 0 },
  days: { gap: theme.space.sm, paddingHorizontal: theme.space.md },
  day: { width: DAY_WIDTH, paddingVertical: 8, borderRadius: 12, gap: 2 },
  none: { backgroundColor: theme.color.background },
  weekday: { fontFamily: theme.font.family, fontSize: 13, color: theme.color.muted },
  number: {
    fontFamily: theme.font.family,
    fontSize: 19,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  quietNumber: { fontWeight: "500", color: theme.color.muted },
});
