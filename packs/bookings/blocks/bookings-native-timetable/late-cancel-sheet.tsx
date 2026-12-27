// The question before a late cancel (stage 164; the mock-up .kim/mockups/gym/classes, `late-ask`):
// what it costs, in the host's words, then "Cancel anyway" or "Keep it". Every place on the phone
// that cancels a class asks with this.
import { t } from "@composable-os/pack-bookings/messages";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export interface LateCancel {
  /** What it costs, as the host said it. */
  message: string;
  busy: boolean;
  onYes: () => void;
  onKeep: () => void;
}

export function LateCancelSheet({ late }: { late: LateCancel | null }) {
  return (
    <Sheet
      open={Boolean(late)}
      title={t("gym.app.booking.lateTitle")}
      onClose={() => {
        // Not while the yes is on its way: the answer would come back to a closed question.
        if (late && !late.busy) late.onKeep();
      }}
    >
      {late ? (
        <View style={styles.sheet}>
          <Text>{late.message}</Text>
          <Button
            destructive
            size="large"
            label={t("gym.app.booking.cancelAnyway")}
            busy={late.busy}
            onPress={late.onYes}
          />
          <Button
            quiet
            size="large"
            label={t("gym.app.booking.keepIt")}
            disabled={late.busy}
            onPress={late.onKeep}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: theme.space.sm + 2, paddingTop: theme.space.sm },
});
