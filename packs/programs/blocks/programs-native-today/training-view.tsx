// A member's training today: the session to do, their numbers (sessions this week, weeks in a
// row, sessions in all), what else is on today or is done, the week's sessions to come, their personal
// bests, and the way to their history and progress. Written by hand from the shared phone parts,
// to match the mock-up the owner agreed ("Gym members' app in two themes"; ADR 1770). It holds
// no state: today-screen.tsx gives it its data and what each press does.
import { t } from "@composable-os/pack-programs/messages";
import { View } from "react-native";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Hero } from "../native-base/hero.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { NumberTile, NumberTiles } from "../native-base/number-tile.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TabParts } from "../native-base/tab-parts.tsx";

export interface TrainingViewItemRow {
  id: string;
  title: string;
  detail: string;
  status: string;
  onPress?: () => void;
}

export interface TrainingViewItemRow2 {
  id: string;
  title: string;
  detail: string;
  status: string;
  divider: boolean;
  onPress?: () => void;
}

/** A number tile: "2", "sessions this week". */
export interface TrainingViewTile {
  id: string;
  value: string;
  line: string;
}

/** A personal best: "Back squat", "67.5 kg". */
export interface TrainingViewBest {
  id: string;
  exerciseName: string;
  value: string;
}

export interface TrainingViewProps {
  empty?: boolean;
  /** Whether a session of today's is still to do; the kicker, name and line are that one's. */
  hasHero: boolean;
  kicker: string;
  line: string;
  sessionName: string;
  /** The member's numbers; none while they are being read. */
  tiles: TrainingViewTile[];
  itemRows: TrainingViewItemRow[];
  itemRows2: TrainingViewItemRow2[];
  bests: TrainingViewBest[];
  detail4: string;
  coachName: string;
  nativeHeroPress?: (() => void) | undefined;
  historyPress?: (() => void) | undefined;
  progressPress?: (() => void) | undefined;
}

export function TrainingView({
  empty = false,
  hasHero,
  kicker,
  line,
  sessionName,
  tiles,
  itemRows,
  itemRows2,
  bests,
  detail4,
  coachName,
  nativeHeroPress,
  historyPress,
  progressPress,
}: TrainingViewProps) {
  if (empty)
    return (
      <View style={{ flex: 1 }}>
        <Screen title={t("gym.app.titleTraining")}>
          <EmptyState
            title={t("gym.training.noSessionsThisWeek")}
            line={t("gym.training.noProgram", { coachName })}
          />
          <TabParts />
        </Screen>
      </View>
    );
  return (
    <View style={{ flex: 1 }}>
      <Screen title={t("gym.app.titleTraining")}>
        {hasHero ? (
          <Hero
            image="none"
            kicker={kicker}
            title={sessionName}
            line={line}
            {...(nativeHeroPress ? { onPress: nativeHeroPress } : {})}
          />
        ) : null}
        {tiles.length ? (
          <NumberTiles>
            {tiles.map((tile) => (
              <NumberTile key={tile.id} value={tile.value} line={tile.line} />
            ))}
          </NumberTiles>
        ) : null}
        {itemRows.length ? (
          <>
            <GroupHeading
              tone="default"
              label={t(hasHero ? "gym.training.alsoToday" : "gym.programs.plan.today")}
              hasCount={false}
            />
            <List>
              {itemRows.map((row, i) => (
                <ItemRow
                  key={row.id}
                  title={row.title}
                  hasAttention={false}
                  hasDetail
                  detail={row.detail}
                  hasStatus={false}
                  strongStatus={Boolean(row.status)}
                  status={row.status}
                  divider={i > 0}
                  {...(row.onPress ? { onPress: row.onPress } : {})}
                />
              ))}
            </List>
          </>
        ) : null}
        {itemRows2.length ? (
          <>
            <GroupHeading tone="default" label={t("gym.training.thisWeek")} hasCount={false} />
            <List>
              {itemRows2.map((row) => (
                <ItemRow
                  key={row.id}
                  title={row.title}
                  hasAttention={false}
                  hasDetail
                  detail={row.detail}
                  hasStatus={false}
                  strongStatus={Boolean(row.status)}
                  status={row.status}
                  divider={row.divider}
                  {...(row.onPress ? { onPress: row.onPress } : {})}
                />
              ))}
            </List>
          </>
        ) : null}
        {bests.length ? (
          <>
            <GroupHeading tone="default" label={t("gym.training.personalBests")} hasCount={false} />
            <List>
              {bests.map((best, i) => (
                <Fact key={best.id} label={best.exerciseName} value={best.value} divider={i > 0} />
              ))}
            </List>
          </>
        ) : null}
        <TabParts />
        <GroupHeading tone="default" label={t("gym.training.before")} hasCount={false} />
        <List>
          <ItemRow
            title={t("gym.training.history")}
            hasAttention={false}
            hasDetail
            detail={detail4}
            hasStatus={false}
            strongStatus={false}
            divider={false}
            {...(historyPress ? { onPress: historyPress } : {})}
          />
          <ItemRow
            title={t("gym.training.progress")}
            hasAttention={false}
            hasDetail={false}
            hasStatus={false}
            strongStatus={false}
            divider
            {...(progressPress ? { onPress: progressPress } : {})}
          />
        </List>
      </Screen>
    </View>
  );
}
