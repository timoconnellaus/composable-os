// The timetable a member books from (stage 154): a strip of days with a dot on those they are
// booked on, what the list is filtered by, and the classes: stream colour, time and length, name,
// who takes it, places left, and at the end what a press would do. A cancelled class stays, struck
// through and named so. Written by hand from the shared phone parts, to match the mock-up the owner
// agreed (.kim/mockups/gym/classes, "book", "booked", "cancelled"; ADR 1770). It holds no state:
// timetable-screen.tsx gives it its data.
import { t } from "@composable-os/pack-bookings/messages";
import { ListFilter, X } from "lucide-react-native";
import type { ComponentProps, ReactNode } from "react";
import { Fragment } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Icon } from "../native-base/icon.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import type { ClassesViewNotice } from "./classes-view.tsx";

export interface TimetableViewDay {
  date: string;
  /** "Tue" and "2". */
  weekday: string;
  number: string;
  /** What a screen reader says: "Tue 2 Feb, you are booked". */
  said: string;
  /** Booked that day: a dot. */
  mine: boolean;
  empty: boolean;
}

export interface TimetableViewRow {
  id: string;
  /** Its stream's colour; none for a class in no stream. */
  colour: string | null;
  /** "5:30 pm" and "60 min". */
  time: string;
  length: string;
  name: string;
  /** "Jonah Reyes · 4 places left". */
  line: string;
  /** What a screen reader says of the row, which opens the class. */
  said: string;
  /** Struck through, and named by `status`. */
  cancelled: boolean;
  onPress: () => void;
  /** "Book" or "Waitlist", with what a screen reader says: "Book Spin, 5:30 pm". */
  action?: { label: string; said: string; quiet: boolean; busy: boolean; onPress: () => void };
  /** In place of a button: "Booked", "Cancelled", "2nd on the waitlist". */
  status?: string;
  /** Their own (booked, waiting): the status in the brand's colour. */
  mine?: boolean;
}

export interface TimetableViewProps {
  title: string;
  /** Under the title: who is being booked for. */
  above?: ReactNode;
  days: TimetableViewDay[];
  picked: string;
  onDay: (date: string) => void;
  onFilter: () => void;
  /** What is chosen: pressing one takes it away. */
  chosen: { key: string; label: string; onPress: () => void }[];
  onClear: () => void;
  /** The day's classes, or with a filter each day's under its name. */
  groups: { id: string; label: string | null; rows: TimetableViewRow[] }[];
  loading: boolean;
  /** What the host refused, or what could not be done or read, with what to do about it. */
  problem?: string | null;
  onAgain?: (() => void) | undefined;
  /** In place of the classes when there are none. */
  empty: ComponentProps<typeof EmptyState>;
  /** Under the classes: the rest of a long list. */
  more?: { label: string; onPress: () => void } | null;
  notice?: ClassesViewNotice | null;
}

export function TimetableView({
  title,
  above,
  days,
  picked,
  onDay,
  onFilter,
  chosen,
  onClear,
  groups,
  loading,
  problem,
  onAgain,
  empty,
  more,
  notice,
}: TimetableViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen title={title}>
          {above}
          <DayStrip days={days} picked={picked} onDay={onDay} />
          <View style={styles.chips}>
            <Chip label={t("gym.classes.filter")} icon={ListFilter} onPress={onFilter} />
            {chosen.map((one) => (
              <Chip key={one.key} label={one.label} chosen onPress={one.onPress} />
            ))}
            {chosen.length ? (
              <Chip label={t("gym.classes.clear")} onPress={onClear} />
            ) : (
              <>
                <Chip label={t("gym.classes.anyCoach")} onPress={onFilter} />
                <Chip label={t("gym.classes.anyTime")} onPress={onFilter} />
              </>
            )}
          </View>
          {problem ? (
            <View accessibilityRole="alert">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          {onAgain ? <Button label={t("gym.classes.tryAgain")} quiet onPress={onAgain} /> : null}
          {loading ? <Loading /> : null}
          {!loading && !onAgain && groups.length === 0 ? <EmptyState {...empty} /> : null}
          {loading
            ? null
            : groups.map((group) => (
                <Fragment key={group.id}>
                  {group.label ? <GroupHeading label={group.label} hasCount={false} /> : null}
                  <List>
                    {group.rows.map((row, i) => (
                      <ClassRow key={row.id} row={row} divider={i > 0} />
                    ))}
                  </List>
                </Fragment>
              ))}
          {!loading && more ? <Button label={more.label} quiet onPress={more.onPress} /> : null}
        </Screen>
      </View>
      {notice?.action ? (
        <NoticeBar
          message={notice.message}
          action={notice.action}
          noticeOnAction={notice.onAction}
        />
      ) : notice ? (
        <View style={styles.foot}>
          <Notice tone="done" message={notice.message} hasAction={false} />
        </View>
      ) : null}
    </View>
  );
}

/** The days from today, a dot under those the member is booked on; the rest are swiped to. */
function DayStrip({ days, picked, onDay }: Pick<TimetableViewProps, "days" | "picked" | "onDay">) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={t("gym.classes.days")}
      style={styles.strip}
      contentContainerStyle={styles.days}
    >
      {days.map((day) => {
        const on = day.date === picked;
        return (
          <Pressable
            key={day.date}
            accessibilityRole="tab"
            accessibilityLabel={day.said}
            aria-selected={on}
            onPress={() => onDay(day.date)}
            style={[styles.day, on && styles.dayOn]}
          >
            <Text style={[styles.weekday, on && styles.dayInk]} maxFontSizeMultiplier={DAY_GROWS}>
              {day.weekday}
            </Text>
            <Text
              style={[styles.number, day.empty && styles.numberEmpty, on && styles.dayInk]}
              maxFontSizeMultiplier={DAY_GROWS}
            >
              {day.number}
            </Text>
            <View
              style={[styles.dot, day.mine && styles.dotMine, day.mine && on && styles.dotMineOn]}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A choice to press: outlined, and filled with a cross once it is chosen. */
export function Chip({
  label,
  icon,
  chosen = false,
  onPress,
}: {
  label: string;
  icon?: ComponentProps<typeof Icon>["icon"];
  /** Chosen: a cross says a press takes it away. */
  chosen?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={chosen}
      onPress={onPress}
      style={[styles.chip, chosen && styles.chipOn]}
    >
      {icon ? <Icon icon={icon} size={16} /> : null}
      <Text style={[styles.chipLabel, chosen && styles.chipLabelOn]}>{label}</Text>
      {chosen ? <Icon icon={X} size={16} tone="onPrimary" /> : null}
    </Pressable>
  );
}

function ClassRow({ row, divider }: { row: TimetableViewRow; divider: boolean }) {
  return (
    <View>
      {divider ? <View style={styles.divider} /> : null}
      <View style={styles.row}>
        <View style={[styles.bar, row.colour ? { backgroundColor: row.colour } : null]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={row.said}
          onPress={row.onPress}
          style={styles.open}
        >
          <View style={styles.when}>
            <Text style={[styles.time, row.cancelled && styles.off]}>{row.time}</Text>
            <Text style={styles.quiet}>{row.length}</Text>
          </View>
          <View style={styles.what}>
            <Text style={[styles.name, row.cancelled && styles.off]}>{row.name}</Text>
            {row.line ? <Text style={styles.quiet}>{row.line}</Text> : null}
          </View>
        </Pressable>
        {row.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={row.action.said}
            aria-disabled={row.action.busy}
            disabled={row.action.busy}
            onPress={row.action.onPress}
            style={[styles.book, row.action.quiet ? styles.bookQuiet : null]}
          >
            <Text style={[styles.bookLabel, row.action.quiet ? styles.bookLabelQuiet : null]}>
              {row.action.label}
            </Text>
          </Pressable>
        ) : row.status ? (
          <Text style={[styles.status, row.mine ? styles.statusMine : null]}>{row.status}</Text>
        ) : null}
      </View>
    </View>
  );
}

function Loading() {
  return <PageSkeleton shape="list" label="classes" />;
}

/** A day keeps its width, so its words stop growing here. The whole date is its spoken name. */
const DAY_GROWS = 1.3;

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  foot: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: 12,
    backgroundColor: theme.color.background,
  },
  // To the edges of the screen, so a day half shown says there are more.
  strip: { flexGrow: 0, marginHorizontal: -theme.space.md },
  days: { paddingHorizontal: theme.space.md, gap: 3 },
  day: {
    width: 48,
    minHeight: 60,
    paddingVertical: theme.space.sm,
    borderRadius: 10,
    alignItems: "center",
    gap: 2,
  },
  dayOn: { backgroundColor: theme.color.primary },
  dayInk: { color: theme.color.onPrimary },
  weekday: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  number: {
    fontFamily: theme.font.family,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: "600",
    color: theme.color.text,
  },
  numberEmpty: { fontWeight: "400", color: theme.color.muted },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dotMine: { backgroundColor: theme.color.primaryText },
  dotMineOn: { backgroundColor: theme.color.onPrimary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 999,
    backgroundColor: theme.color.background,
  },
  chipOn: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  chipLabel: {
    flexShrink: 1,
    fontFamily: theme.font.family,
    fontSize: 15,
    lineHeight: 19,
    color: theme.color.text,
  },
  chipLabelOn: { fontWeight: "600", color: theme.color.onPrimary },
  divider: { height: 1, backgroundColor: theme.color.border },
  row: { flexDirection: "row", alignItems: "center", paddingRight: 12, minHeight: 70 },
  // Decoration: a stream's name is on the class's own page.
  bar: {
    width: 4,
    alignSelf: "stretch",
    marginVertical: 12,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  open: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 12,
    paddingRight: theme.space.sm,
    paddingVertical: 12,
    minHeight: 70,
  },
  when: { width: 66, gap: 2 },
  what: { flex: 1, minWidth: 0, gap: 2 },
  time: {
    fontFamily: theme.font.family,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  name: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 20,
    fontWeight: "600",
    color: theme.color.text,
  },
  off: { textDecorationLine: "line-through", fontWeight: "500", color: theme.color.muted },
  quiet: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: theme.color.muted,
  },
  book: {
    minHeight: 44,
    minWidth: 62,
    paddingHorizontal: 14,
    borderRadius: theme.buttonRadius,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.primary,
  },
  bookQuiet: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: theme.color.muted,
  },
  bookLabel: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: theme.color.onPrimary,
  },
  bookLabelQuiet: { color: theme.color.text },
  status: {
    maxWidth: 92,
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "500",
    textAlign: "right",
    color: theme.color.muted,
  },
  statusMine: { fontWeight: "600", color: theme.color.primaryText },
});
