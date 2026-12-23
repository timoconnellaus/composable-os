// A done set, changed: what was planned, then each number it was logged with (reps or seconds,
// the weight when the exercise is weighed, how hard it felt) on its own stepper, and the save.
// Written by hand from the shared phone parts (ADR 1770), as the owner agreed it. It holds no
// state: session-screen.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Stepper } from "../native-base/stepper.tsx";

/** One of the set's numbers. */
export interface SetViewField {
  /** What is counted, read with the number: "Reps", "Weight", "Effort". */
  label: string;
  /** Under the number: "reps", "kg", "RPE". */
  unit: string;
  value: number;
  step?: number;
  max?: number;
  onChange: (value: number) => void;
}

export interface SetViewProps {
  exerciseName: string;
  setNumber: number;
  /** What the program set: "5 reps @ 67.5 kg". */
  planned: string;
  fields: SetViewField[];
  exerciseBack: () => void;
  savePress: () => void;
}

export function SetView({
  exerciseName,
  setNumber,
  planned,
  fields,
  exerciseBack,
  savePress,
}: SetViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={exerciseName}
            onBack={exerciseBack}
            title={t("gym.session.set", { n: setNumber })}
            line={t("gym.session.plannedSet", { set: planned })}
          />
          {fields.map((field) => (
            <Stepper
              key={field.label}
              label={field.label}
              value={field.value}
              size="large"
              caption={field.unit}
              step={field.step}
              max={field.max}
              onChange={field.onChange}
            />
          ))}
        </Screen>
      </View>
      <ActionBar
        actions={
          <Button
            label={t("gym.session.saveSet", { n: setNumber })}
            size="large"
            onPress={savePress}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
