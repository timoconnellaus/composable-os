// One of a member's workouts, before it is started (stage 143): one they keep to do again, or one
// set up for a day. Its exercises, then Start, Change and Delete. Built from the shared phone
// parts in the look of the agreed mock-up (.kim/mockups/gym/own-workouts, the Training screen's
// "Kept to do again"; ADR 1770). It holds no state: own-flow.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";

export interface SavedViewProps {
  name: string;
  /** "Tomorrow", "Last done Sat 30 Jan". */
  line: string;
  rows: { id: string; name: string; line: string }[];
  onStart?: (() => void) | undefined;
  onChange?: (() => void) | undefined;
  onDelete: () => void;
  onBack: () => void;
}

export function SavedView({
  name,
  line,
  rows,
  onStart,
  onChange,
  onDelete,
  onBack,
}: SavedViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={t("gym.training.training")}
            onBack={onBack}
            title={name}
            line={line || null}
          />
          <List>
            {rows.map((row, i) => (
              <Fact key={row.id} label={row.name} value={row.line} divider={i > 0} />
            ))}
          </List>
          {onChange ? <Button quiet label={t("gym.own.change")} onPress={onChange} /> : null}
          <Button destructive label={t("gym.own.deleteWorkout")} onPress={onDelete} />
        </Screen>
      </View>
      {onStart ? (
        <ActionBar
          actions={<Button label={t("gym.own.startThis")} size="large" onPress={onStart} />}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
