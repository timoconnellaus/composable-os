// The calendar drawn: a month to press a day of, and the list under it by day, or what stands in
// its place (loading, failed, nothing on). Written by hand from the shared phone parts, to match the
// drawing the owner agreed (.kim/mockups/gym/one-calendar/). It holds no state: calendar-screen.tsx
// gives it its data.
import { CALENDAR_SAYS } from "@composable-os/client";
import { type ComponentProps, Fragment, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { MonthGrid } from "../native-base/month-grid.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** What just happened, at the foot of the calendar, with one press to take it back. */
export interface CalendarNotice {
  message: string;
  action?: string;
  onAction?: () => void;
}

export interface CalendarViewRow {
  key: string;
  /** "6:00 am · Barbell Basics". */
  title: string;
  /** "60 min · Main floor". */
  detail: string;
  /** The child it is for; nothing for the member's own. */
  whose?: string | undefined;
  /** "On the waitlist", "Came"; nothing for one simply booked. */
  state?: string | undefined;
  /** "Every Tuesday", for one that comes round again. */
  repeats?: string | undefined;
  onPress: () => void;
}

export interface CalendarViewProps {
  title: string;
  /** "No signal. This is from 9:12 am." */
  kept?: string | null;
  /** Over the month: what waits for the member's answer. */
  above?: ReactNode;
  month: ComponentProps<typeof MonthGrid>;
  days: readonly { key: string; title: string; rows: readonly CalendarViewRow[] }[];
  /** Under the month, in place of the list. */
  loading?: boolean;
  failed?: { onAgain?: (() => void) | undefined } | null;
  /** "Nothing booked", with the way to book where there is something left to. */
  nothing?: { words: string; book?: { label: string; onPress: () => void } | undefined } | null;
  /** There is more than one answer holds. */
  more?: boolean;
  notice?: CalendarNotice | null;
}

export function CalendarView({
  title,
  kept,
  above,
  month,
  days,
  loading = false,
  failed,
  nothing,
  more = false,
  notice,
}: CalendarViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen title={title}>
          {kept ? <Banner message={kept} /> : null}
          {above}
          <MonthGrid {...month} />
          {failed ? (
            <>
              <Text tone="danger" size="body" accessibilityRole="alert">
                {CALENDAR_SAYS.failed}
              </Text>
              {failed.onAgain ? (
                <Button quiet label={CALENDAR_SAYS.again} onPress={failed.onAgain} />
              ) : null}
            </>
          ) : null}
          {loading ? (
            <Text tone="muted" size="body" accessibilityRole="progressbar">
              {CALENDAR_SAYS.loading}
            </Text>
          ) : null}
          {days.map((day) => (
            <Fragment key={day.key}>
              <GroupHeading label={day.title} hasCount={false} />
              <List>
                {day.rows.map((row, i) => (
                  <ItemRow
                    key={row.key}
                    title={row.title}
                    hasDetail
                    detail={row.detail}
                    whose={row.whose}
                    repeats={row.repeats}
                    hasStatus={Boolean(row.state)}
                    status={row.state}
                    divider={i > 0}
                    onPress={row.onPress}
                  />
                ))}
              </List>
            </Fragment>
          ))}
          {nothing ? (
            nothing.book ? (
              <List>
                <ItemRow
                  title={nothing.words}
                  hasDetail={false}
                  hasStatus={false}
                  strongStatus
                  status={nothing.book.label}
                  onPress={nothing.book.onPress}
                />
              </List>
            ) : (
              <Text tone="muted" size="body">
                {nothing.words}
              </Text>
            )
          ) : null}
          {more ? (
            <Text tone="muted" size="body">
              {CALENDAR_SAYS.more}
            </Text>
          ) : null}
        </Screen>
      </View>
      {notice?.action ? (
        <NoticeBar
          message={notice.message}
          action={notice.action}
          noticeOnAction={notice.onAction}
        />
      ) : notice ? (
        <View style={styles.foot} accessibilityLiveRegion="polite">
          <Notice message={notice.message} hasAction={false} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  foot: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: 12,
    backgroundColor: theme.color.background,
  },
});
