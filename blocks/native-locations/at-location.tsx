// The location a tab of a customer's phone app is about (stage 168): chips to pick it under the
// tab's title, and the picked one with whether it is open, which opens its page. The pick is kept
// on the phone and is the same on every tab; until there is one it is the member's home. A business
// with one location shows none of this, and nothing under it is told a location. Drawn from
// .kim/mockups/gym/more-than-one-location/index.html, "Pick a location".
import {
  type KeptLocation,
  type LocationHooks,
  locationNowLine,
  locationOn,
  locationsToPick,
  type OpeningHoursHooks,
  type ShownLocation,
} from "@composable-os/client";
import { MapPin } from "lucide-react-native";
import { type ReactNode, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { TabHead } from "../native-base/tab-head.ts";
import { theme } from "../native-base/theme.ts";
import { useOpeningNow } from "../native-opening-hours/opening-hours-screen.tsx";
import { LocationScreen } from "./location-screen.tsx";

/** What an app with locations gives its tabs. */
export interface AppLocations {
  locations: LocationHooks;
  hours: OpeningHoursHooks;
  /** `keptLocation` with the phone's own store. */
  kept: KeptLocation;
  /** Opens a map or a phone number (`Linking.openURL`). */
  openUrl: (url: string) => void;
}

/** The locations to choose between, and the one chosen; null with one location. */
export function useAtLocation({ locations, kept }: Pick<AppLocations, "locations" | "kept">) {
  const { data } = locations.useLocations();
  const last = useSyncExternalStore(kept.subscribe, kept.get, kept.get);
  return {
    items: locationsToPick(data?.items),
    // What was picked last is right until the answer says otherwise: the timetable need not wait.
    at: data ? locationOn(data.items, last, data.home) : last,
    pick: kept.set,
  };
}

/** Tells what it draws whether the business has more than one location. */
export function IfMoreThanOne({
  app,
  children,
}: {
  app: Pick<AppLocations, "locations">;
  children: (more: boolean) => ReactNode;
}) {
  return children(locationsToPick(app.locations.useLocations().data?.items).length > 0);
}

/** Tells what it draws which location the app is about, with nothing of its own; null with one. */
export function PickedLocation({
  app,
  children,
}: {
  app: Pick<AppLocations, "locations" | "kept">;
  children: (location: string | null) => ReactNode;
}) {
  return children(useAtLocation(app).at);
}

export function AtLocation({
  app,
  from,
  children,
}: {
  app: AppLocations;
  /** The tab's name, for the way back from a location's page. */
  from: string;
  children: (location: string | null) => ReactNode;
}) {
  const { items, at, pick } = useAtLocation(app);
  const [page, setPage] = useState<string | null>(null);
  const head = useContext(TabHead);
  const { under } = head;
  const chosen = items.find((l) => l.id === at);
  const { hours } = app;
  const mine = useMemo(
    () => ({
      ...head,
      under: chosen ? (
        <View style={styles.under}>
          <LocationChips items={items} at={chosen.id} onPick={pick} />
          <LocationCard hours={hours} location={chosen} onPress={() => setPage(chosen.id)} />
          {under}
        </View>
      ) : (
        under
      ),
    }),
    [head, under, items, chosen, pick, hours],
  );
  if (page) {
    return <LocationScreen app={app} id={page} back={from} onBack={() => setPage(null)} />;
  }
  return <TabHead value={mine}>{children(at)}</TabHead>;
}

/** The locations, one of them picked. They wrap: a gym has a few, and all are in sight. */
export function LocationChips({
  items,
  at,
  onPick,
}: {
  items: readonly ShownLocation[];
  at: string;
  onPick: (id: string) => void;
}) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Location">
      {items.map((l) => {
        const on = l.id === at;
        return (
          <Pressable
            key={l.id}
            accessibilityRole="radio"
            aria-checked={on}
            onPress={() => onPick(l.id)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipWords, on && styles.chipWordsOn]}>{l.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function LocationCard({
  hours,
  location,
  onPress,
}: {
  hours: OpeningHoursHooks;
  location: ShownLocation;
  onPress: () => void;
}) {
  const { data } = useOpeningNow(hours, location.id);
  const line = locationNowLine(data) || location.address?.split("\n")[0] || "";
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
      <Icon icon={MapPin} tone="muted" />
      <View style={styles.words}>
        <Text style={styles.name}>{location.name}</Text>
        {/* Kept while the hours load, so the timetable under it does not move. */}
        <Text style={styles.line}>{line || " "}</Text>
      </View>
      <Text style={styles.line}>See more</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  under: { gap: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  chip: {
    minHeight: 48,
    maxWidth: "100%",
    justifyContent: "center",
    paddingHorizontal: theme.space.md,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  // The picked one is the text's colour, not the brand's: the one main button keeps that.
  chipOn: { backgroundColor: theme.color.text, borderColor: theme.color.text },
  chipWords: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "500",
    color: theme.color.text,
  },
  chipWordsOn: { fontWeight: "600", color: theme.color.background },
  // With the phone's text large, "See more" goes under the words rather than squeezing them.
  card: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: theme.space.md,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, gap: 2 },
  name: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
  },
  line: { fontFamily: theme.font.family, fontSize: theme.font.small, color: theme.color.muted },
});
