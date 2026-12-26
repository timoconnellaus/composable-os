// Giving places up (stage 183, ADR 2434): who can't come, what the host says it gives back now, and
// the press that does it. The host is asked when the sheet opens and holds the press to what was
// shown: if the step changed meanwhile, it refuses and the sheet says the new one.
import type { Coming, TicketingHooks } from "@composable-os/pack-ticketing/client";
import { comingName, usePullingOut } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export function PullOutSheet({
  open,
  ticketing,
  places,
  friend,
  onClose,
  onDone,
}: {
  open: boolean;
  ticketing: Pick<TicketingHooks, "usePullOut">;
  /** The places they booked that still stand. */
  places: readonly Coming[];
  /** A place can go to a friend instead. */
  friend: boolean;
  onClose: () => void;
  /** Some or all were given up, in words. `all`: nobody is left. */
  onDone: (words: string, all: boolean) => void;
}) {
  const out = usePullingOut({ useState }, ticketing, places, onDone);
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked each time it opens, not as the list is read again behind it.
  useEffect(() => {
    if (open) out.begin();
  }, [open]);

  return (
    <Sheet
      open={open}
      title={places.length > 1 ? t("event.pullOutTitle") : t("event.cantMakeIt")}
      onClose={() => {
        if (!out.busy) onClose();
      }}
    >
      <View style={styles.sheet}>
        {out.problem ? <Banner tone="attention" message={out.problem} /> : null}
        {out.places && places.length > 1 ? (
          <List>
            {out.places.map((place) => (
              <SwitchRow
                key={place.id}
                label={comingName(place)}
                on={out.leaves(place.id)}
                onChange={(on) => out.setLeaves(place.id, on)}
                disabled={out.busy}
              />
            ))}
          </List>
        ) : null}
        <View accessibilityLiveRegion="polite">
          <Text>{out.words ?? " "}</Text>
        </View>
        {friend ? <Text tone="muted">{t("event.friend")}</Text> : null}
        {out.may ? (
          <Button
            destructive
            size="large"
            label={t("event.pullOut")}
            busy={out.busy}
            onPress={() => void out.go()}
          />
        ) : null}
        <Button
          quiet
          size="large"
          label={t(places.length > 1 ? "event.keepAll" : "event.keep")}
          disabled={out.busy}
          onPress={onClose}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: theme.space.md, paddingTop: theme.space.sm },
});
