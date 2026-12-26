// A workout done (stage 143): its minutes and sets, each exercise's best set with a mark by a new
// best, its name and day, and whether to keep it to do again. Written by hand from the agreed
// mock-up (.kim/mockups/gym/own-workouts, "Workout done"; ADR 1770). It holds no state:
// own-flow.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Field } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { NumberTile, NumberTiles } from "../native-base/number-tile.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { DoneRow } from "./own-parts.tsx";

export interface FinishedViewProps {
  /** Null where it was not timed: one written down for a day gone by. */
  minutes: number | null;
  sets: number;
  rows: { id: string; name: string; line: string; best: boolean }[];
  /** Some sets were not ticked: they are left out. */
  left: boolean;
  name: string;
  /** The name it takes when none is typed: "Tuesday workout". */
  dayName: string;
  onName: (name: string) => void;
  date: string;
  onDate: (date: string) => void;
  /** Null for one that is kept already. */
  keep: { on: boolean; onChange: (on: boolean) => void } | null;
  onBack: () => void;
  onSave: () => void;
}

export function FinishedView({
  minutes,
  sets,
  rows,
  left,
  name,
  dayName,
  onName,
  date,
  onDate,
  keep,
  onBack,
  onSave,
}: FinishedViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={t("gym.own.workout")}
            onBack={onBack}
            title={t("gym.own.workoutDone")}
          />
          <NumberTiles>
            {minutes !== null ? (
              <NumberTile
                value={String(minutes)}
                line={t(minutes === 1 ? "gym.own.minute" : "gym.own.minutes")}
              />
            ) : null}
            <NumberTile
              value={String(sets)}
              line={t(sets === 1 ? "gym.own.setOne" : "gym.own.sets")}
            />
          </NumberTiles>
          <List>
            {rows.map((row, i) => (
              <DoneRow
                key={row.id}
                name={row.name}
                line={row.line}
                best={row.best}
                divider={i > 0}
              />
            ))}
          </List>
          {left ? (
            <Text size="small" tone="muted">
              {t("gym.own.notTicked")}
            </Text>
          ) : null}
          <Field
            label={t("gym.own.name")}
            value={name}
            placeholder={dayName}
            maxLength={80}
            onChangeText={onName}
          />
          <DatePickerField
            mode="date"
            label={t("gym.own.dayDone")}
            caption={t("gym.own.dayDone")}
            value={date}
            onSave={onDate}
          />
          {keep ? (
            <List>
              <SwitchRow label={t("gym.own.keep")} on={keep.on} onChange={keep.onChange} />
            </List>
          ) : null}
        </Screen>
      </View>
      <ActionBar
        actions={<Button label={t("gym.own.saveWorkout")} size="large" onPress={onSave} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
