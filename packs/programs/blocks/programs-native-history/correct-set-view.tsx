import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Stepper } from "../native-base/stepper.tsx";

export interface CorrectSetViewProps {
  refused?: boolean;
  day: string;
  reps: number;
  load: number;
  setTitle: string;
  unit: string;
  reps2: ComponentProps<typeof Stepper>["value"];
  unit2: string;
  weight: ComponentProps<typeof Stepper>["value"];
  unit3: string;
  effort: ComponentProps<typeof Stepper>["value"];
  n: number;
  reason: string;
  loggedBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeStepperChange: ComponentProps<typeof Stepper>["onChange"];
  nativeStepperLabel: ComponentProps<typeof Stepper>["label"];
  nativeStepperChange2: ComponentProps<typeof Stepper>["onChange"];
  nativeStepperLabel2: ComponentProps<typeof Stepper>["label"];
  nativeStepperChange3: ComponentProps<typeof Stepper>["onChange"];
  nativeStepperLabel3: ComponentProps<typeof Stepper>["label"];
  saveSetPress: ComponentProps<typeof Button>["onPress"];
  removeThisSetPress: ComponentProps<typeof Button>["onPress"];
}

export function CorrectSetView({
  refused = false,
  day,
  reps,
  load,
  setTitle,
  unit,
  reps2,
  unit2,
  weight,
  unit3,
  effort,
  n,
  reason,
  loggedBack,
  nativeStepperChange,
  nativeStepperLabel,
  nativeStepperChange2,
  nativeStepperLabel2,
  nativeStepperChange3,
  nativeStepperLabel3,
  saveSetPress,
  removeThisSetPress,
}: CorrectSetViewProps) {
  return (
    <View style={styles.root}>
      {!refused ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={formatDay(day, { weekday: "short", year: false })}
                    onBack={loggedBack}
                    title={setTitle}
                    line={t("gym.session.logged", { reps, load })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={nativeStepperLabel}
                    value={reps2}
                    size="large"
                    caption={unit}
                    onChange={nativeStepperChange}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={nativeStepperLabel2}
                    value={weight}
                    size="large"
                    caption={unit2}
                    onChange={nativeStepperChange2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={nativeStepperLabel3}
                    value={effort}
                    size="large"
                    caption={unit3}
                    onChange={nativeStepperChange3}
                  />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={formatDay(day, { weekday: "short", year: false })}
                    onBack={loggedBack}
                    title={setTitle}
                    line={t("gym.session.logged", { reps, load })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={nativeStepperLabel}
                    value={reps2}
                    size="large"
                    caption={unit}
                    onChange={nativeStepperChange}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={nativeStepperLabel2}
                    value={weight}
                    size="large"
                    caption={unit2}
                    onChange={nativeStepperChange2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={nativeStepperLabel3}
                    value={effort}
                    size="large"
                    caption={unit3}
                    onChange={nativeStepperChange3}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner tone="attention" message={reason} />
                </View>
              </>
            }
          </Screen>
        </View>
      )}
      <View style={{ alignSelf: "stretch" }}>
        <ActionBar
          hasLine={false}
          actions={
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("gym.session.saveSet", { n })}
                  size="large"
                  onPress={saveSetPress}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("gym.training.removeThisSet")}
                  quiet
                  size="large"
                  onPress={removeThisSetPress}
                />
              </View>
            </>
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
