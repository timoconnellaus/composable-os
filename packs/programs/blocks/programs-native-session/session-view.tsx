// The session before and between its exercises: its name, the coach's note, each block's
// exercises with what the program sets and how many sets are done, the rest counting along the
// foot, and the way to finish. Written by hand from the shared phone parts, to match the mock-up
// the owner agreed ("Gym members' app in two themes"; ADR 1770). It holds no state:
// session-screen.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { RestBar, type RestBarAction } from "../native-base/rest-bar.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import { type WholeRow, WholeWorkout } from "./whole-row.tsx";

export interface SessionViewRow {
  id: string;
  exerciseName: string;
  /** "4 × 5 @ 67.5 kg, rest 150 s"; for a level to choose, the item it is a level of. */
  detail: string;
  /** "1 of 4 sets"; empty for a level to choose. */
  status: string;
  /** A set of it is done: the status is drawn in the brand's colour. */
  started: boolean;
  onPress: () => void;
}

export interface SessionViewBlock {
  id: string;
  /** "A", "B · 3 rounds". */
  label: string;
  rows: SessionViewRow[];
}

export interface SessionViewProps {
  sessionName: string;
  /** "Lower strength · Tue 8 Dec". */
  line: string;
  /** The coach's note for the session; none when empty. */
  note: string;
  blocks: SessionViewBlock[];
  /** The rest that is counting, if one is. */
  rest?: { clock: string; share: number; actions: RestBarAction[] } | null;
  /** What could not be done at the last press ("Some sets are not saved yet…"). */
  problem?: string | null;
  /** The finish is on its way to the host: the button waits. */
  finishing?: boolean;
  trainingBack: () => void;
  finishPress: () => void;
  /** The whole workout's result, for a session that has one. */
  whole?: WholeRow | null;
}

export function SessionView({
  sessionName,
  line,
  note,
  blocks,
  rest,
  problem,
  finishing = false,
  trainingBack,
  finishPress,
  whole,
}: SessionViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={t("gym.training.training")}
            onBack={trainingBack}
            title={sessionName}
            line={line}
          />
          {problem ? <Banner tone="attention" message={problem} /> : null}
          {note ? <Banner tone="quiet" message={note} /> : null}
          {blocks.map((block) => (
            <Fragment key={block.id}>
              <GroupHeading tone="default" label={block.label} hasCount={false} />
              <List>
                {block.rows.map((row, i) => (
                  <ItemRow
                    key={row.id}
                    title={row.exerciseName}
                    hasAttention={false}
                    hasDetail
                    detail={row.detail}
                    hasStatus={Boolean(row.status) && !row.started}
                    strongStatus={Boolean(row.status) && row.started}
                    status={row.status}
                    divider={i > 0}
                    onPress={row.onPress}
                  />
                ))}
              </List>
            </Fragment>
          ))}
          {whole ? <WholeWorkout {...whole} /> : null}
        </Screen>
      </View>
      {rest ? (
        <View style={styles.rest}>
          <RestBar
            label={t("gym.session.rest")}
            clock={rest.clock}
            share={rest.share}
            actions={rest.actions}
          />
        </View>
      ) : null}
      <ActionBar
        actions={
          <Button
            label={t("gym.training.finishSession")}
            quiet
            size="large"
            busy={finishing}
            onPress={finishPress}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  rest: { paddingHorizontal: theme.space.md, paddingBottom: theme.space.sm },
});
