// "Your location" in a customer's phone app (stage 168, ADR 2282): which location is their home,
// and moving it when the business lets them. Moving asks first, with every payment that changes:
// what it is now, what it becomes and from when, as the host worked them out. The same words the
// member saw are sent back, so a price that changed meanwhile is asked about again.
import {
  formatDay,
  homePriceLine,
  type LocationHooks,
  locationsToPick,
  purchaseErrorWords,
  type ShownLocation,
} from "@composable-os/client";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";

export function HomeLocationScreen({
  locations,
  back = "Account",
  onBack,
}: {
  locations: LocationHooks;
  back?: string;
  onBack: () => void;
}) {
  const shown = locations.useLocations();
  const home = locations.useHome();
  const [to, setTo] = useState<ShownLocation | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const items = locationsToPick(shown.data?.items);
  if (to) {
    return (
      <MoveHome
        locations={locations}
        to={to}
        onBack={() => setTo(null)}
        onMoved={() => {
          setMoved(to.name);
          setTo(null);
          void home.refetch?.();
          void shown.refetch?.();
        }}
      />
    );
  }
  const { data } = home;
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title="Your location" />
      {moved ? <Banner message={`${moved} is your location now`} /> : null}
      {data && shown.data ? (
        <>
          <Text style={styles.words}>You pay the prices of your location.</Text>
          <List>
            {items.map((l, i) => (
              <OptionRow
                key={l.id}
                divider={i > 0}
                title={l.name}
                hasDetail={Boolean(l.address)}
                detail={l.address?.replace(/\n/g, ", ")}
                selected={l.id === data.location}
                {...(data.canChange && l.id !== data.location
                  ? {
                      onPress: () => {
                        setMoved(null);
                        setTo(l);
                      },
                    }
                  : {})}
              />
            ))}
          </List>
          {data.canChange ? null : (
            <Text style={styles.quiet}>
              {data.from
                ? `You can change it from ${formatDay(data.from)}.`
                : "Ask the front desk to change it."}
            </Text>
          )}
        </>
      ) : home.isPending || shown.isPending ? (
        <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
      ) : (
        <EmptyState
          title="We could not load your location"
          line="Check your connection and try again."
          action={{
            label: "Try again",
            onPress: () => {
              void home.refetch?.();
              void shown.refetch?.();
            },
          }}
        />
      )}
    </Screen>
  );
}

function MoveHome({
  locations,
  to,
  onBack,
  onMoved,
}: {
  locations: LocationHooks;
  to: ShownLocation;
  onBack: () => void;
  onMoved: () => void;
}) {
  const there = locations.useHome({ to: to.id });
  const set = locations.useSetHome();
  const [problem, setProblem] = useState<string | null>(null);
  const { data } = there;
  async function move() {
    if (!data) return;
    setProblem(null);
    try {
      await set.mutateAsync({
        location: to.id,
        prices: data.prices.map(({ subscriptionId, amount }) => ({ subscriptionId, amount })),
      });
      onMoved();
    } catch (error) {
      setProblem(
        purchaseErrorWords(error) ??
          "We could not change it just now. Check the connection and try again.",
      );
      // A price that changed meanwhile is shown before it is asked again.
      void there.refetch?.();
    }
  }
  return (
    <Screen>
      <BackHeader back="Your location" onBack={onBack} title={`Move to ${to.name}?`} />
      {problem ? <Banner tone="attention" message={problem} /> : null}
      {data ? (
        <>
          {!data.canChange ? (
            <Text style={styles.words}>Ask the front desk to change it.</Text>
          ) : data.prices.length ? (
            <List>
              {data.prices.map((p) => (
                <Row key={p.subscriptionId} title={p.title} detail={homePriceLine(p)} />
              ))}
            </List>
          ) : (
            <Text style={styles.words}>What you pay stays the same.</Text>
          )}
          {data.canChange ? (
            <Button
              size="large"
              label="Make it my location"
              busy={set.isPending}
              onPress={() => void move()}
            />
          ) : null}
        </>
      ) : there.isPending ? (
        <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
      ) : (
        <EmptyState
          title="We could not load what changes"
          line="Check your connection and try again."
          action={{ label: "Try again", onPress: () => void there.refetch?.() }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  words: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 24,
    color: theme.color.text,
  },
  quiet: { fontFamily: theme.font.family, fontSize: theme.font.small, color: theme.color.muted },
});
