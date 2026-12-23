// A list of classes by day: the timetable ("Classes") and the member's own ("Bookings"). A title,
// each day's rows (when and what, how long and who, where it stands), nothing booked, and at the
// foot what just happened with its Undo. Written by hand from the shared phone parts, to match
// the mock-up the owner agreed ("Gym members' app in two themes"; ADR 1770). It holds no state:
// timetable-screen.tsx and bookings-screen.tsx give it its data.
import type { ComponentProps, ReactNode } from "react";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";

export interface ClassesViewRow {
  id: string;
  /** "6:30 pm · Lift & Build". */
  title: string;
  /** "60 min · Tess Walker". */
  detail: string;
  /** "5 places left", "Full", "Booked", "2nd on the waitlist". */
  status: string;
  /** The member's own (booked, waiting): drawn in the brand's colour. */
  mine: boolean;
  onPress?: () => void;
}

export interface ClassesViewDay {
  id: string;
  /** "Today, Tue 8 Dec", "Coming up". */
  label: string;
  rows: ClassesViewRow[];
}

/** What just happened, at the foot: "Booked: Lift & Build, today 6:30 pm" with its Undo. */
export interface ClassesViewNotice {
  message: string;
  action?: string;
  onAction?: () => void;
}

export interface ClassesViewProps {
  title: string;
  /** Over the days, under what was refused: who is being booked for. */
  above?: ReactNode;
  days: ClassesViewDay[];
  /** What the host refused, or what could not be done, over the list. */
  problem?: string | null;
  notice?: ClassesViewNotice | null;
  /** Shown in place of the days when there are none. */
  empty?: { title: string; action: ComponentProps<typeof EmptyState>["action"] };
}

export function ClassesView({ title, above, days, problem, notice, empty }: ClassesViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen title={title}>
          {problem ? <Banner tone="attention" message={problem} /> : null}
          {above}
          {days.length === 0 && empty ? (
            <EmptyState title={empty.title} action={empty.action} />
          ) : null}
          {days.map((day) => (
            <Fragment key={day.id}>
              <GroupHeading tone="default" label={day.label} hasCount={false} />
              <List>
                {day.rows.map((row, i) => (
                  <ItemRow
                    key={row.id}
                    title={row.title}
                    hasAttention={false}
                    hasDetail
                    detail={row.detail}
                    hasStatus={!row.mine}
                    strongStatus={row.mine}
                    status={row.status}
                    divider={i > 0}
                    onPress={row.onPress}
                  />
                ))}
              </List>
            </Fragment>
          ))}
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

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  // The notice bar's own place at the foot, for a notice with nothing to press.
  foot: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: 12,
    backgroundColor: theme.color.background,
  },
});
