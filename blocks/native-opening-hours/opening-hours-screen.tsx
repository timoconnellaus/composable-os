// Opening hours for a customer's phone app (stage 145, ADR 2050): whether the business is open now
// and whether someone is on, the usual week, each room that keeps hours of its own, and the
// special days coming up. Opened from Account. Agreed drawing:
// .kim/mockups/gym/opening-hours/index.html, screen 6.
//
// The host answers all of it (`openingHours.now`); this puts it in words and works nothing out.
// It reads again when the next change comes, so a screen left open does not go on saying "Open".
import {
  nextHoursChange,
  type OpeningHoursHooks,
  type OpeningNow,
  openLine,
  openNowWord,
  specialDayDates,
  specialDayLine,
  staffedLine,
  thingHoursLine,
  weekLines,
} from "@composable-os/client";
import { Fragment, useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";

/** The longest a timer waits: a longer one fires at once. */
const LONGEST_WAIT = 2 ** 31 - 1;

/** The hours now, read again when the next change comes. */
export function useOpeningNow(hours: OpeningHoursHooks, location?: string) {
  const now = hours.useOpeningNow(location);
  const { data, refetch } = now;
  const change = data ? nextHoursChange(data) : null;
  useEffect(() => {
    if (!change || !refetch) return;
    // A second late, so the host is past it.
    const wait = Math.min(Math.max(Date.parse(change) - Date.now(), 0) + 1000, LONGEST_WAIT);
    const timer = setTimeout(() => void refetch(), wait);
    return () => clearTimeout(timer);
  }, [change, refetch]);
  return now;
}

export function OpeningHoursScreen({
  hours,
  location,
  back = "Account",
  onBack,
}: {
  hours: OpeningHoursHooks;
  /** Which location's (stage 168); left out, the business's first. */
  location?: string;
  /** Where the way back goes. */
  back?: string;
  onBack: () => void;
}) {
  const now = useOpeningNow(hours, location);
  const { data, refetch } = now;

  return (
    <Screen>
      <BackHeader
        back={back}
        onBack={onBack}
        title="Opening hours"
        line={data?.location.name ?? null}
      />
      {data ? (
        <OpeningHours now={data} />
      ) : now.isPending ? (
        <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
      ) : (
        <EmptyState
          title="We could not load the opening hours"
          line="Check your connection and try again."
          action={refetch ? { label: "Try again", onPress: () => void refetch() } : null}
        />
      )}
    </Screen>
  );
}

/** The hours themselves, on a screen of their own or on a location's page. */
export function OpeningHours({ now }: { now: OpeningNow }) {
  const zone = now.location.timezone;
  const rooms = now.things.filter((t) => t.as !== "business" && (t.as === "own" || t.now !== null));
  const unsaid = now.open.now === null && now.staffed.now === null;
  if (unsaid && !rooms.length && !now.comingUp.length) {
    return <EmptyState title="No opening hours yet" line="They show here once they are added." />;
  }
  const open = openNowWord(now.open);
  // The big line is what a person came to find out: whether someone is there. The other goes under.
  const staffed = staffedLine(now.staffed, now.at, zone);
  const place = openLine(now.open, now.at, zone);
  const today = now.today.name;
  return (
    <>
      {unsaid ? null : (
        <View style={styles.now} accessible>
          {open ? (
            <Text style={[styles.chip, now.open.now ? styles.chipOpen : styles.chipShut]}>
              {open}
            </Text>
          ) : null}
          <Text style={styles.big}>{now.open.now === false ? place : staffed || place}</Text>
          {staffed && place && now.open.now !== false ? (
            <Text style={styles.line}>{place}</Text>
          ) : null}
          {today ? <Text style={styles.line}>{today} hours today</Text> : null}
        </View>
      )}
      <Week title="Usually open" weekly={now.week.open} />
      <Week title="Usually staffed" weekly={now.week.staffed} />
      {[...new Set(rooms.map((r) => r.object))].map((object) => {
        const kind = rooms.filter((r) => r.object === object);
        return (
          <Fragment key={object}>
            <GroupHeading label={kind[0]?.plural ?? ""} hasCount={false} />
            <List>
              {kind.map((room) => (
                <Row key={room.id} title={room.name} detail={thingHoursLine(room, now.at, zone)} />
              ))}
            </List>
          </Fragment>
        );
      })}
      {now.comingUp.length ? (
        <>
          <GroupHeading label="Coming up" hasCount={false} />
          <List>
            {now.comingUp.map((day) => (
              <Row
                key={day.date}
                title={[day.name, specialDayDates(day.date, day.until)].filter(Boolean).join(", ")}
                detail={specialDayLine(day)}
              />
            ))}
          </List>
        </>
      ) : null}
    </>
  );
}

/** The usual week, a row for each time. */
function Week({ title, weekly }: { title: string; weekly: OpeningNow["week"]["open"] }) {
  const lines = weekly?.length ? weekLines(weekly) : [];
  if (!lines.length) return null;
  return (
    <>
      <GroupHeading label={title} hasCount={false} />
      <List>
        {lines.map((line) => (
          <Row key={line} title={line} />
        ))}
      </List>
    </>
  );
}

const styles = StyleSheet.create({
  now: {
    gap: theme.space.xs,
    padding: theme.space.md,
    alignItems: "flex-start",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  chip: {
    overflow: "hidden",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: theme.space.xs,
    marginBottom: theme.space.xs,
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    fontWeight: "600",
    color: theme.color.text,
  },
  chipOpen: { backgroundColor: theme.color.successSurface },
  chipShut: { backgroundColor: theme.color.background },
  big: {
    fontFamily: theme.font.headingFamily,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: theme.font.headingWeight,
    color: theme.color.text,
  },
  line: { fontFamily: theme.font.family, fontSize: theme.font.body, color: theme.color.muted },
});
