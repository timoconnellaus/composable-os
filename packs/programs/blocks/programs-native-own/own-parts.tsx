// What a member's own workout screens are made of (stage 143): the weekly goal, a set's typed
// numbers and its round tick, the days to pick from. Written by hand from the agreed mock-up
// (.kim/mockups/gym/own-workouts, "Record your own workout"; ADR 1770). They hold no state.
import type { OwnField } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { Check } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** The week against the member's goal: a bar for each workout, the count, the weeks in a row. */
export function GoalCard({
  thisWeek,
  perWeek,
  weeksInARow,
  onPress,
}: {
  thisWeek: number;
  perWeek: number;
  weeksInARow: number;
  /** Opens the goal, to pick another number. */
  onPress?: (() => void) | undefined;
}) {
  const row =
    weeksInARow === 0
      ? ""
      : weeksInARow === 1
        ? t("gym.own.weekInARow")
        : t("gym.own.workoutsInARow", { count: weeksInARow });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("gym.own.goalSaid", { done: thisWeek, of: perWeek, line: row }).trim()}
      disabled={!onPress}
      onPress={onPress}
      style={styles.goal}
    >
      <View style={styles.goalTop}>
        <Text size="body" weight="semibold" style={styles.grows}>
          {t("gym.training.thisWeek")}
        </Text>
        {row ? (
          <Text size="small" tone="muted">
            {row}
          </Text>
        ) : null}
      </View>
      <View style={styles.bars}>
        {Array.from({ length: perWeek }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place.
          <View key={i} style={[styles.bar, i < thisWeek ? styles.barDone : null]} />
        ))}
      </View>
      <Text size="small" tone="muted">
        {t("gym.own.goalOf", { done: thisWeek, of: perWeek })}
      </Text>
    </Pressable>
  );
}

const KEYBOARD = {
  load: "decimal-pad",
  reps: "number-pad",
  metres: "number-pad",
  seconds: "numbers-and-punctuation",
} as const;

/** What a set's number is, over its column: "kg", "Reps". */
export const fieldWord = (field: OwnField) =>
  field === "load"
    ? t("gym.own.kg")
    : field === "reps"
      ? t("gym.own.reps")
      : field === "metres"
        ? t("gym.own.metres")
        : t("gym.own.time");

export interface OwnSetRowProps {
  n: number;
  /** The exercise, for what a screen reader says of each number. */
  exerciseName: string;
  /** "65 kg × 5"; "New" for one never done. */
  last: string;
  fields: { field: OwnField; text: string }[];
  done: boolean;
  onEdit: (field: OwnField, text: string) => void;
  /** Left out while one is being set up: there is nothing to tick yet. */
  onTick?: (() => void) | undefined;
}

/** One set: its number, last time, what is typed, and a round tick. */
export function OwnSetRow({ n, exerciseName, last, fields, done, onEdit, onTick }: OwnSetRowProps) {
  return (
    <View style={styles.set}>
      <Text weight="semibold" tone="muted" style={styles.n}>
        {String(n)}
      </Text>
      <Text size="small" tone="muted" style={styles.last}>
        {last}
      </Text>
      {fields.map(({ field, text }) => (
        <TextInput
          key={field}
          accessibilityLabel={t("gym.own.noNumber", {
            n,
            field: fieldWord(field),
            name: exerciseName,
          })}
          keyboardType={KEYBOARD[field]}
          placeholder={field === "seconds" ? "0:00" : "0"}
          placeholderTextColor={theme.color.muted}
          // A press on a number is to change it, so what is typed takes its place.
          selectTextOnFocus
          maxLength={field === "seconds" ? 7 : 6}
          style={[styles.number, field === "seconds" ? styles.wide : null]}
          value={text}
          onChangeText={(value) => onEdit(field, value)}
        />
      ))}
      {onTick ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t("gym.own.tickSet", { n, name: exerciseName })}
          aria-checked={done}
          hitSlop={(theme.target - TICK) / 2}
          onPress={onTick}
          style={[styles.tick, done ? styles.ticked : null]}
        >
          {done ? <Icon icon={Check} size={20} tone="onPrimary" /> : null}
        </Pressable>
      ) : null}
    </View>
  );
}

/** The words over the columns of a set's row. */
export function OwnSetHead({ fields, ticks }: { fields: readonly OwnField[]; ticks: boolean }) {
  return (
    <View style={styles.set} aria-hidden>
      <Text size="small" tone="muted" style={styles.n}>
        {t("gym.own.set")}
      </Text>
      <Text size="small" tone="muted" style={styles.last}>
        {t("gym.own.last")}
      </Text>
      {fields.map((field) => (
        <Text
          key={field}
          size="small"
          tone="muted"
          style={[styles.head, field === "seconds" ? styles.wide : null]}
        >
          {fieldWord(field)}
        </Text>
      ))}
      {ticks ? <View style={styles.tickRoom} /> : null}
    </View>
  );
}

/** One of a few, picked by a press: a day. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={on}
      onPress={onPress}
      style={[styles.chip, on ? styles.chipOn : null]}
    >
      <Text weight="semibold" style={on ? styles.chipWordOn : null}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Chips({ children, label }: { children: ReactNode; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {children}
    </View>
  );
}

/** An exercise of a finished workout: its best set, and a mark by a new best. */
export function DoneRow({
  name,
  line,
  best,
  divider,
}: {
  name: string;
  line: string;
  best: boolean;
  divider: boolean;
}) {
  return (
    <View style={[styles.doneRow, divider ? styles.divided : null]}>
      <View style={styles.doneWords}>
        <Text size="body" weight="semibold">
          {name}
        </Text>
        <Text size="small" tone="muted">
          {line}
        </Text>
      </View>
      {best ? (
        <View style={styles.best}>
          <Text size="small" weight="semibold" style={styles.bestWord}>
            {t("gym.own.bestYet")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const TICK = 36;

const styles = StyleSheet.create({
  grows: { flex: 1 },
  goal: {
    gap: 10,
    padding: theme.space.md,
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  goalTop: { flexDirection: "row", alignItems: "baseline", gap: theme.space.sm },
  bars: { flexDirection: "row", gap: 6 },
  bar: { flex: 1, height: 10, borderRadius: 5, backgroundColor: theme.color.border },
  barDone: { backgroundColor: theme.color.primary },
  set: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 5 },
  n: { width: 24, flexShrink: 0, textAlign: "center" },
  last: { flex: 1, minWidth: 0 },
  head: { width: 60, flexShrink: 0, textAlign: "center" },
  number: {
    width: 60,
    minHeight: theme.target,
    flexShrink: 0,
    paddingHorizontal: 4,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.background,
    textAlign: "center",
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  wide: { width: 72 },
  tick: {
    width: TICK,
    height: TICK,
    flexShrink: 0,
    marginLeft: 2,
    borderRadius: TICK / 2,
    borderWidth: 2,
    borderColor: theme.color.muted,
    alignItems: "center",
    justifyContent: "center",
  },
  ticked: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  tickRoom: { width: TICK + 2, flexShrink: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  chip: {
    minHeight: theme.target,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.target / 2,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: { borderColor: theme.color.text, backgroundColor: theme.color.text },
  chipWordOn: { color: theme.color.background },
  doneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: theme.space.md,
  },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  doneWords: { flex: 1, minWidth: 0, gap: 2 },
  best: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: theme.color.primary,
  },
  bestWord: { color: theme.color.onPrimary },
});
