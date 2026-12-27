// One location's page in a customer's phone app (stage 168, ADR 2286): what it looks like, where it
// is and how to get in, what it has, and its hours. Everything here is what the business wrote
// about it (`location.page`); a thing it has not said is left out, never "no".
import { callUrl } from "@composable-os/client";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import { OpeningHours, useOpeningNow } from "../native-opening-hours/opening-hours-screen.tsx";
import type { AppLocations } from "./at-location.tsx";

export function LocationScreen({
  app,
  id,
  back,
  onBack,
}: {
  app: Pick<AppLocations, "locations" | "hours" | "openUrl">;
  id: string;
  back: string;
  onBack: () => void;
}) {
  const page = app.locations.useLocationPage(id);
  const hours = useOpeningNow(app.hours, id);
  const l = page.data;
  if (!l) {
    return (
      <Screen>
        <BackHeader back={back} onBack={onBack} title="Location" />
        {page.isPending ? (
          <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
        ) : (
          <EmptyState
            title="We could not load this location"
            line="Check your connection and try again."
            action={
              page.refetch ? { label: "Try again", onPress: () => void page.refetch?.() } : null
            }
          />
        )}
      </Screen>
    );
  }
  const { mapUrl, phone } = l;
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={l.name} line={l.address} />
      {l.photo ? (
        <Image source={{ uri: l.photo }} style={styles.photo} accessibilityLabel={l.name} />
      ) : null}
      {mapUrl || phone ? (
        <View style={styles.actions}>
          {mapUrl ? (
            <Button quiet label="Open the map" onPress={() => app.openUrl(mapUrl)} />
          ) : null}
          {phone ? (
            <Button quiet label={`Call ${phone}`} onPress={() => app.openUrl(callUrl(phone))} />
          ) : null}
        </View>
      ) : null}
      {l.gettingThere ? (
        <>
          <GroupHeading label="Getting there" hasCount={false} />
          <Text style={styles.words}>{l.gettingThere}</Text>
        </>
      ) : null}
      {l.has.length ? (
        <>
          <GroupHeading label="What it has" hasCount={false} />
          <List>
            {l.has.map((h) => (
              <Row key={h.id} title={h.label} />
            ))}
          </List>
        </>
      ) : null}
      {hours.data ? <OpeningHours now={hours.data} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: "100%", aspectRatio: 16 / 9, borderRadius: 12 },
  actions: { gap: theme.space.sm },
  words: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 24,
    color: theme.color.text,
  },
});
