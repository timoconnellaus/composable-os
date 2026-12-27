// My day in the crew's app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/
// the-crew-app.html). Hand-written from the shared phone parts (ADR 1770): the day's visits in
// order from myVisits, each opening its visit (visit.tsx), where the crew starts driving, starts
// and finishes it.
//
// Not on it yet, each waiting on the host: the crew on a visit, the time a visit was started and
// finished, parts used and photos (stage 104).
import { dateIn, formatClock, formatDay, viewerTimeZone } from "@composable-os/client";
import { type JobsHooks, myDayOf } from "@composable-os/pack-jobs/client";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import type { MapsChoice } from "./directions.ts";
import type { PartsOnAVisit } from "./parts.tsx";
import type { PhotosOnAVisit } from "./photos.tsx";
import { type CrewVisit, stateWords, VisitScreen } from "./visit.tsx";

export { reach } from "./reach.ts";

type Hooks = Pick<
  JobsHooks,
  "useMyVisits" | "useMarkOnTheWay" | "useMarkOnSite" | "useMarkDone" | "useWriteWorkDone"
>;

/** The line under a visit's address: the job, then who lets the crew in. */
const about = (visit: CrewVisit) =>
  [visit.job?.title ?? visit.title, visit.client?.name].filter(Boolean).join(" · ");

/** The crew's day, from their visits. */
export function MyDayScreen({
  jobs,
  maps,
  parts,
  photos,
  photosKept: given,
}: {
  jobs: Hooks;
  maps?: MapsChoice | undefined;
  parts?: PartsOnAVisit | undefined;
  photos?: PhotosOnAVisit | undefined;
  /**
   * Each visit's pictures on their way, by visit. The app's own, so they are still owed when
   * this screen is left for another tab; without it they last while this screen is open.
   */
  photosKept?: Map<string, { current: unknown }> | undefined;
}) {
  const visits = jobs.useMyVisits(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const own = useRef(new Map<string, { current: unknown }>());
  const photosKept = given ?? own.current;
  const keptFor = (visitId: string) => {
    let holder = photosKept.get(visitId);
    if (!holder) {
      holder = { current: null };
      photosKept.set(visitId, holder);
    }
    return holder;
  };
  if (visits.isPending) return <PageSkeleton shape="list" label="your day" />;
  // A read that fails while the day is on screen leaves it there: only a day never read says so.
  if (!visits.data) {
    return (
      <View style={styles.screen}>
        <Text tone="danger">We could not load your day.</Text>
        <Button label="Try again" quiet onPress={() => void visits.refetch?.()} />
      </View>
    );
  }
  const items = visits.data.visits as readonly CrewVisit[];
  const zone = items.find((v) => v.zone)?.zone ?? viewerTimeZone();
  const today = dateIn(new Date().toISOString(), zone);
  const day = myDayOf(items, today, zone);
  const open = openId ? day.visits.find((v) => v.id === openId) : undefined;
  if (open) {
    return (
      <VisitScreen
        jobs={jobs}
        visit={open}
        n={day.visits.indexOf(open) + 1}
        total={day.visits.length}
        zone={zone}
        maps={maps}
        parts={parts}
        photos={photos}
        photosKept={keptFor(open.id)}
        onBack={() => setOpenId(null)}
        onChanged={() => visits.refetch?.()}
      />
    );
  }
  const total = day.visits.length;
  const head =
    total === 0
      ? "No visits today"
      : day.done === total
        ? total === 1
          ? "Your visit is done"
          : `All ${total} visits done`
        : total === 1
          ? "1 visit today"
          : `${total} visits today`;
  return (
    <View style={styles.screen}>
      <View>
        <Text size="small" tone="muted">
          {formatDay(today, { weekday: "long", month: "long", year: false })}
        </Text>
        <Text size="title" weight="semibold" accessibilityRole="header">
          {head}
        </Text>
      </View>
      {total > 0 ? (
        <List>
          {day.visits.map((visit) => {
            const said = stateWords(visit.state);
            return (
              <Pressable
                key={visit.id}
                accessibilityRole="button"
                onPress={() => setOpenId(visit.id)}
                style={styles.row}
              >
                <Text size="small" tone="muted">
                  {formatClock(visit.starts, zone)}
                </Text>
                <Text size="body" weight="semibold">
                  {visit.site?.address ?? visit.site?.name ?? visit.job?.title ?? "Visit"}
                </Text>
                {about(visit) ? (
                  <Text size="small" tone="muted">
                    {about(visit)}
                  </Text>
                ) : null}
                {visit.job?.urgent ? (
                  <Text size="small" tone="danger" weight="semibold">
                    Urgent
                  </Text>
                ) : null}
                {said ? (
                  <Text size="small" weight="semibold">
                    {said}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </List>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: theme.space.md, flexGrow: 1 },
  row: {
    paddingVertical: theme.space.sm + 4,
    paddingHorizontal: theme.space.md,
    gap: 2,
    minHeight: 44,
  },
});
