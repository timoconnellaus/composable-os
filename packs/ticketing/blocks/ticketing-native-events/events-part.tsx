// The next event, as a card on Home among the posts (ADR 2160): a wide picture, the name, when it is,
// and "You're going" once a place is booked. The whole card opens the event over the tab. A business
// with nothing on sale has no card; the events after it are in the calendar. Follows the owner's
// drawing (.kim/mockups/gym/community/member-app.html#home).
//
//   const events = useEventCard({ ticketing, pay, agreements });
//   home: [communityPart({ …, cards: events })]
import type { EventOnSale } from "@composable-os/pack-ticketing/client";
import { shortMoment } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { ChevronRight } from "lucide-react-native";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Icon } from "../native-base/icon.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import type { TabPartContext } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { EventPage, type EventPageProps } from "./event-page.tsx";

/**
 * The next event, as a card for the feed on Home. None while there is none on sale, or it did not
 * load: Home's own parts say when the phone has no signal.
 */
export function useEventCard(
  props: EventPageProps,
): readonly { key: string; draw: (context: TabPartContext) => ReactElement }[] {
  const event = props.ticketing.useEventsOnSale({ limit: 1 }).data?.events[0];
  return useMemo(
    () =>
      event
        ? [
            {
              key: "ticketing.event",
              draw: ({ show, from }) => (
                <EventCard
                  ticketing={props.ticketing}
                  event={event}
                  onPress={() =>
                    show((onBack) => (
                      <OpenEvent {...props} event={event} back={from} onBack={onBack} />
                    ))
                  }
                />
              ),
            },
          ]
        : [],
    [event, props],
  );
}

export function EventCard({
  ticketing,
  event,
  onPress,
}: {
  ticketing: Pick<EventPageProps["ticketing"], "useComing">;
  event: EventOnSale;
  onPress: () => void;
}) {
  const going = ticketing.useComing(event.id).data?.people.some((one) => one.state === "going");
  const when = shortMoment(event.startsAt, event.timeZone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[event.name, when, going ? t("event.going") : ""]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      style={styles.card}
    >
      {event.image ? (
        <Image
          source={{ uri: event.image }}
          style={styles.picture}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          alt=""
        />
      ) : null}
      <View style={styles.words}>
        <View style={styles.name}>
          <Text size="body" weight="semibold">
            {event.name}
          </Text>
          <Text size="small" tone="muted">
            {when}
            {going ? " · " : ""}
            {going ? <Text style={styles.going}>{t("event.going")}</Text> : null}
          </Text>
        </View>
        <Icon icon={ChevronRight} />
      </View>
    </Pressable>
  );
}

/** The event over the tab, read again as it opens: places and prices move. */
export function OpenEvent({
  event,
  ...props
}: EventPageProps & { event: EventOnSale; back: string; onBack: () => void }) {
  const now = props.ticketing.useEventsOnSale({ event: event.id });
  // Until it has answered, as the card had it; answered without it, it is off sale.
  const sale = now.data ? (now.data.events[0] ?? null) : event;
  return (
    <EventPage
      {...props}
      facts={sale ?? event}
      sale={sale}
      onChanged={() => void now.refetch?.()}
    />
  );
}

/**
 * One event's page by its id, for another pack's part that names an event: a grading somebody is
 * invited to opens here to be booked. `levelsPart(levels, { event: openEvent(events) })`.
 */
export const openEvent =
  (props: EventPageProps) =>
  (
    eventId: string,
    page: { back: string; onBack: () => void; opensFor?: string | null },
  ): ReactNode => <EventNamed {...props} {...page} eventId={eventId} />;

function EventNamed({
  eventId,
  back,
  onBack,
  ...props
}: EventPageProps & { eventId: string; back: string; onBack: () => void }) {
  const found = props.ticketing.useEventsOnSale({ event: eventId });
  const event = found.data?.events[0];
  if (event) return <OpenEvent {...props} event={event} back={back} onBack={onBack} />;
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title="" />
      {found.isPending ? (
        <PageSkeleton shape="record" label={t("event.who")} />
      ) : (
        <>
          <Text tone="muted">{t("event.notLoaded")}</Text>
          <Button quiet label={t("event.tryAgain")} onPress={() => void found.refetch?.()} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius * 1.5,
    overflow: "hidden",
    backgroundColor: theme.color.surface,
  },
  picture: { width: "100%", aspectRatio: 16 / 9 },
  words: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  name: { flex: 1, minWidth: 0, gap: 2 },
  going: { color: theme.color.primaryText },
});
