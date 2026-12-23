// Finishing with sets not done: which exercises still have sets, how far the session got, and
// the two ways on (keep going, finish anyway). Written by hand from the shared phone parts
// (ADR 1770), as the owner agreed it. It holds no state: session-screen.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";

export interface FinishViewRow {
  id: string;
  exerciseName: string;
  /** "Set 3", "Sets 2, 3". */
  detail: string;
}

export interface FinishViewProps {
  rows: FinishViewRow[];
  /** "19 of 22 sets done · 43 min". */
  line: string;
  /** What could not be done at the last press ("Some sets are not saved yet…"). */
  problem?: string | null;
  /** The finish is on its way to the host: the buttons wait. */
  finishing?: boolean;
  sessionBack: () => void;
  keepGoingPress: () => void;
  finishAnywayPress: () => void;
}

export function FinishView({
  rows,
  line,
  problem,
  finishing = false,
  sessionBack,
  keepGoingPress,
  finishAnywayPress,
}: FinishViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={t("gym.training.session")}
            onBack={sessionBack}
            title={t("gym.training.finish")}
          />
          {problem ? <Banner tone="attention" message={problem} /> : null}
          <GroupHeading
            tone="default"
            label={t("gym.training.notDone")}
            hasCount
            count={String(rows.length)}
          />
          <List>
            {rows.map((row) => (
              <Row key={row.id} title={row.exerciseName} detail={row.detail} />
            ))}
          </List>
        </Screen>
      </View>
      <ActionBar
        hasLine
        line={line}
        actions={
          <>
            <Button
              label={t("gym.training.keepGoing")}
              size="large"
              disabled={finishing}
              onPress={keepGoingPress}
            />
            <Button
              label={t("gym.training.finishAnyway")}
              quiet
              size="large"
              busy={finishing}
              onPress={finishAnywayPress}
            />
          </>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
