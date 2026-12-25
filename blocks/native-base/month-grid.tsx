import { CALENDAR_WEEKDAYS } from "@composable-os/client";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

/** A day of the month, or an empty place where the day is another month's. */
export interface MonthDay {
  /** Its date, given back when it is pressed. */
  key: string;
  /** "4". */
  number: string;
  /** What a screen reader says: "Thursday 4 February, 2 bookings". */
  said: string;
  /** Marks under the number: the member's own, and a child's. */
  mine?: boolean;
  child?: boolean;
  today?: boolean;
  past?: boolean;
  picked?: boolean;
}

/**
 * A month to press a day of: its name with an arrow each way, the weekdays from Monday, a mark
 * under each day with something on, today ringed and the picked day filled. It holds no state and
 * reads no clock. Every day is at least 44 wide on the narrowest phone (320), where the card runs
 * nearer the edges of the screen to give it.
 */
export function MonthGrid({
  title,
  weeks,
  onDay,
  previous,
  next,
  legend,
}: {
  /** "February". */
  title: string;
  weeks: readonly (readonly (MonthDay | null)[])[];
  onDay: (key: string) => void;
  previous: { label: string; onPress: () => void };
  next: { label: string; onPress: () => void };
  /** What the two marks mean: "You", and the children's names. Not drawn without a child. */
  legend?: { mine: string; child: string } | null;
}) {
  const narrow = useWindowDimensions().width < 360;
  return (
    <View style={[styles.card, narrow && styles.narrow]}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {title}
        </Text>
        <Arrow icon={ChevronLeft} {...previous} />
        <Arrow icon={ChevronRight} {...next} />
      </View>
      <View
        style={styles.week}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {CALENDAR_WEEKDAYS.map((day) => (
          <Text key={day.name} style={styles.weekday}>
            {day.letter}
          </Text>
        ))}
      </View>
      {weeks.map((week, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a month's weeks are positional.
        <View key={i} style={styles.week}>
          {week.map((day, at) =>
            day ? (
              <Day key={day.key} day={day} onPress={() => onDay(day.key)} />
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: an empty place has no date.
              <View key={`empty-${at}`} style={styles.day} />
            ),
          )}
        </View>
      ))}
      {legend ? (
        <View style={styles.legend}>
          <Meaning label={legend.mine} />
          <Meaning label={legend.child} child />
        </View>
      ) : null}
    </View>
  );
}

function Arrow({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={styles.arrow}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <Icon icon={icon} tone="muted" />
    </Pressable>
  );
}

function Day({ day, onPress }: { day: MonthDay; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.day, day.today && styles.today, day.picked && styles.picked]}
      accessibilityRole="button"
      accessibilityLabel={day.said}
      accessibilityState={{ selected: Boolean(day.picked) }}
      onPress={onPress}
    >
      <Text
        style={[
          styles.number,
          day.past && styles.pastNumber,
          day.today && styles.todayNumber,
          day.picked && styles.pickedNumber,
        ]}
      >
        {day.number}
      </Text>
      <View style={styles.marks}>
        {day.mine ? <View style={[styles.mark, day.picked && styles.pickedMark]} /> : null}
        {day.child ? (
          <View style={[styles.mark, styles.childMark, day.picked && styles.pickedMark]} />
        ) : null}
      </View>
    </Pressable>
  );
}

function Meaning({ label, child = false }: { label: string; child?: boolean }) {
  return (
    <View style={styles.meaning}>
      <View style={[styles.mark, styles.legendMark, child && styles.childMark]} />
      <Text style={styles.meaningLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.color.surface,
    borderRadius: 12,
    padding: theme.space.sm,
  },
  narrow: { paddingHorizontal: 0, marginHorizontal: -10 },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: theme.space.sm },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.color.text,
  },
  arrow: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  week: { flexDirection: "row" },
  weekday: {
    flex: 1,
    textAlign: "center",
    paddingVertical: theme.space.xs,
    fontFamily: theme.font.family,
    fontSize: 12,
    lineHeight: 15,
    color: theme.color.muted,
  },
  day: {
    flex: 1,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "transparent",
  },
  today: { borderColor: theme.color.muted },
  picked: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  number: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  pastNumber: { color: theme.color.muted },
  todayNumber: { fontWeight: "600" },
  pickedNumber: { color: theme.color.onPrimary, fontWeight: "600" },
  marks: { flexDirection: "row", gap: 3, height: 6 },
  mark: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.color.primaryText },
  childMark: { backgroundColor: theme.color.child },
  pickedMark: { backgroundColor: theme.color.onPrimary },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.space.md,
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
  },
  legendMark: { width: 8, height: 8, borderRadius: 4 },
  meaning: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
  meaningLabel: {
    flexShrink: 1,
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
});
