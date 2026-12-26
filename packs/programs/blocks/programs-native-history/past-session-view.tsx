import { t } from "@composable-os/pack-programs/messages";
import { type ComponentProps, Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { CheckRow } from "../native-base/check-row.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";

export interface PastSessionViewCheckRow extends Pick<ComponentProps<typeof CheckRow>, "onPress"> {
  id: string;
  quantity: ComponentProps<typeof CheckRow>["quantity"];
  title: string;
  mark?: string;
  state: NonNullable<ComponentProps<typeof CheckRow>["state"]>;
  divider: boolean;
}

export interface PastSessionViewCheckRow2 {
  id: string;
  quantity: ComponentProps<typeof CheckRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface PastSessionViewGroupHeading {
  id: string;
  exerciseName: string;
  checkRows: PastSessionViewCheckRow[];
}

export interface PastSessionViewProps {
  line: string;
  sessionName: string;
  groupHeadings: PastSessionViewGroupHeading[];
  historyBack: ComponentProps<typeof BackHeader>["onBack"];
  /** Deletes a workout of the member's own; left out for a program's session. */
  deletePress?: (() => void) | undefined;
}

export function PastSessionView({
  line,
  sessionName,
  groupHeadings,
  historyBack,
  deletePress,
}: PastSessionViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={t("gym.training.history")}
                  onBack={historyBack}
                  title={sessionName}
                  line={line}
                />
              </View>
              {groupHeadings.map((groupHeading) => (
                <Fragment key={groupHeading.id}>
                  <View style={{ alignSelf: "stretch" }}>
                    <GroupHeading
                      tone="default"
                      label={groupHeading.exerciseName}
                      hasCount={false}
                    />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {groupHeading.checkRows.map((checkRow) => (
                        <View key={checkRow.id} style={{ alignSelf: "stretch" }}>
                          <CheckRow
                            state={checkRow.state}
                            quantity={checkRow.quantity}
                            title={checkRow.title}
                            hasDetail={false}
                            mark={checkRow.mark}
                            divider={checkRow.divider}
                            onPress={checkRow.onPress}
                          />
                        </View>
                      ))}
                    </List>
                  </View>
                </Fragment>
              ))}
              {deletePress ? (
                <Button destructive label={t("gym.own.deleteWorkout")} onPress={deletePress} />
              ) : null}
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
