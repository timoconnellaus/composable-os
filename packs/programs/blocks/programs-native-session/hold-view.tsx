// A timed set under way, over the whole screen: three seconds to get ready, then the clock
// filling its ring to the set's length, where it stops itself. Written by hand from the shared
// phone parts, to match the mock-up the owner agreed ("Gym members' app in two themes"; ADR
// 1770). It holds no state: session-screen.tsx keeps the time.
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Display } from "../native-base/display.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { TimerDial } from "../native-base/timer-dial.tsx";
import { useBack } from "../native-base/use-back.ts";

export interface HoldViewProps {
  /** Seconds before the hold starts, while getting ready; null once it runs. */
  ready: number | null;
  /** Seconds held so far. */
  held: number;
  /** The set's length in seconds. */
  seconds: number;
  /** The held seconds as the clock writes them: "0:07". */
  clock: string;
  n: number;
  total: number;
  /** Stops the hold and logs what was held; while getting ready, calls it off. */
  stopPress: () => void;
}

export function HoldView({ ready, held, seconds, clock, n, total, stopPress }: HoldViewProps) {
  const getting = ready !== null;
  // Android's back does what the button does: a hold is never left running behind the screen.
  useBack(stopPress);
  return (
    <View style={styles.root}>
      <View style={styles.middle}>
        <Text tone="muted">
          {getting ? t("gym.session.ready") : t("gym.session.holdSet", { n, total })}
        </Text>
        {getting ? (
          <Display size="64" text={String(ready)} />
        ) : (
          <TimerDial
            value={clock}
            line={t("gym.session.ofSeconds", { seconds })}
            share={seconds > 0 ? held / seconds : 0}
            label={t("gym.session.holdSaid", { held, seconds })}
          />
        )}
      </View>
      <Button
        label={getting ? t("gym.training.cancel") : t("gym.training.stop")}
        quiet={getting}
        size="large"
        onPress={stopPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "stretch",
    padding: theme.space.md,
    backgroundColor: theme.color.background,
  },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: theme.space.lg },
});
