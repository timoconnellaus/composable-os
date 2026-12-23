import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import { BarChart, BarColumn } from "@composable-os/ui/components/bar-chart";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";

export interface MyResultsViewFact {
  id: string;
  label: string;
  value: string;
}

export interface MyResultsViewProps {
  change: string;
  since: string;
  goalName: string;
  month: string;
  value: ComponentProps<typeof BarColumn>["value"];
  month2: string;
  value2: ComponentProps<typeof BarColumn>["value"];
  month3: string;
  value3: ComponentProps<typeof BarColumn>["value"];
  month4: string;
  value4: ComponentProps<typeof BarColumn>["value"];
  month5: string;
  weight: ComponentProps<typeof BarColumn>["value"];
  facts: MyResultsViewFact[];
  goalsBack: ComponentProps<typeof BackHeader>["onBack"];
  barColumnShare: ComponentProps<typeof BarColumn>["share"];
  barColumnShare2: ComponentProps<typeof BarColumn>["share"];
  barColumnShare3: ComponentProps<typeof BarColumn>["share"];
  barColumnShare4: ComponentProps<typeof BarColumn>["share"];
  barColumnShare5: ComponentProps<typeof BarColumn>["share"];
  barChartLabel: ComponentProps<typeof BarChart>["label"];
}

export function MyResultsView({
  change,
  since,
  goalName,
  month,
  value,
  month2,
  value2,
  month3,
  value3,
  month4,
  value4,
  month5,
  weight,
  facts,
  goalsBack,
  barColumnShare,
  barColumnShare2,
  barColumnShare3,
  barColumnShare4,
  barColumnShare5,
  barChartLabel,
}: MyResultsViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={t("gym.programs.goals")}
                  onBack={goalsBack}
                  title={goalName}
                  line={t("gym.programs.upSince", { change, since })}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <BarChart
                  label={barChartLabel}
                  columns={
                    <>
                      <View style={{ flex: 1, minWidth: 0, height: 128 }}>
                        <BarColumn tone="main" value={value} label={month} share={barColumnShare} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, height: 136 }}>
                        <BarColumn
                          tone="main"
                          value={value2}
                          label={month2}
                          share={barColumnShare2}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, height: 140 }}>
                        <BarColumn
                          tone="main"
                          value={value3}
                          label={month3}
                          share={barColumnShare3}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, height: 144 }}>
                        <BarColumn
                          tone="main"
                          value={value4}
                          label={month4}
                          share={barColumnShare4}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, height: 148 }}>
                        <BarColumn
                          tone="main"
                          value={weight}
                          label={month5}
                          share={barColumnShare5}
                        />
                      </View>
                    </>
                  }
                />
              </View>
              {facts.map((fact) => (
                <View key={fact.id} style={{ alignSelf: "stretch" }}>
                  <Fact
                    label={formatDay(fact.label, { weekday: "short", year: false })}
                    value={fact.value}
                    divider
                  />
                </View>
              ))}
            </>
          }
        </Screen>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
