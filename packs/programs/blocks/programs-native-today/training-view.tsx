// A member's training today: the session to do, their numbers (sessions this week, weeks in a
// row, sessions in all), what else is on today or is done, the week's sessions to come, their personal
// bests, and the way to their history and progress; and their own workouts (stage 143): one set for
// today or later, the weekly goal, Start a workout, the ones they keep. Written by hand from the shared phone parts,
// to match the mock-up the owner agreed ("Gym members' app in two themes", and .kim/mockups/gym/own-workouts, "Record your own workout";
// ADR 1770). It holds
// no state: today-screen.tsx gives it its data and what each press does.
import { t } from "@composable-os/pack-programs/messages";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Hero } from "../native-base/hero.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { NumberTile, NumberTiles } from "../native-base/number-tile.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TabParts } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { GoalCard } from "../programs-native-own/own-parts.tsx";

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

/** A workout of the member's own, as a row. */
export interface TrainingViewOwnRow {
  id: string;
  title: string;
  detail: string;
  /** "Done". */
  status?: string;
  onPress?: (() => void) | undefined;
}

/** The member's own workouts (stage 143). */
export interface TrainingViewOwn {
  /** No signal, or a workout the host refused, with the way to open it. */
  notes: { id: string; message: string; attention: boolean; open?: (() => void) | undefined }[];
  /** Done today, and set for today or later. */
  top: TrainingViewOwnRow[];
  goal: { thisWeek: number; perWeek: number; weeksInARow: number; onPress: () => void } | null;
  /** Start a workout, or go on with the one under way; null where the gym has turned them off. */
  start: { label: string; line: string; onPress: () => void } | null;
  /** What they keep to do again; null where there is nothing to say of it. */
  workouts: TrainingViewOwnRow[] | null;
  /** What just happened, with its Undo. */
  said: { message: string; undo: () => void } | null;
}

export interface TrainingViewProps {
  /** Over the rest: an update to send, or a reply to one (stage 176). */
  top?: ReactNode;
  /** The way to the updates they sent; none where they sent none. */
  updates?: { detail: string; onPress: () => void } | null | undefined;
  own?: TrainingViewOwn | undefined;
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
  own,
  top,
  updates,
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
  if (empty && !own)
    return (
      <View style={{ flex: 1 }}>
        <Screen title={t("gym.app.titleTraining")}>
          {top}
          <EmptyState
            title={t("gym.training.noSessionsThisWeek")}
            line={t("gym.training.noProgram", { coachName })}
          />
          <TabParts />
          {updates ? (
            <List>
              <UpdatesRow {...updates} divider={false} />
            </List>
          ) : null}
        </Screen>
      </View>
    );
  return (
    <View style={{ flex: 1 }}>
      <Screen title={t("gym.app.titleTraining")}>
        {top}
        {hasHero ? (
          <Hero
            image="none"
            kicker={kicker}
            title={sessionName}
            line={line}
            {...(nativeHeroPress ? { onPress: nativeHeroPress } : {})}
          />
        ) : null}
        {own ? <OwnTop own={own} quiet={hasHero} /> : null}
        {empty && own && !own.start ? (
          <EmptyState
            title={t("gym.training.noSessionsThisWeek")}
            line={t("gym.training.noProgram", { coachName })}
          />
        ) : null}
        {/* The goal says this week and the weeks in a row; without one the numbers do. */}
        {tiles.length && !own?.goal ? (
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
        {own?.workouts ? (
          <>
            <GroupHeading tone="default" label={t("gym.own.yourWorkouts")} hasCount={false} />
            {own.workouts.length ? (
              <OwnRows rows={own.workouts} />
            ) : (
              <Text tone="muted">{t("gym.own.noWorkouts")}</Text>
            )}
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
          {updates ? <UpdatesRow {...updates} divider /> : null}
        </List>
      </Screen>
      {own?.said ? (
        <View style={styles.said}>
          <Notice message={own.said.message} action={t("gym.own.undo")} onAction={own.said.undo} />
        </View>
      ) : null}
    </View>
  );
}

function UpdatesRow({
  detail,
  onPress,
  divider,
}: {
  detail: string;
  onPress: () => void;
  divider: boolean;
}) {
  return (
    <ItemRow
      title={t("gym.updates.yours")}
      hasAttention={false}
      detail={detail}
      hasStatus={false}
      divider={divider}
      onPress={onPress}
    />
  );
}

/** Their own workouts, over the rest: what needs saying, what is set or done, the goal, Start. */
function OwnTop({ own, quiet }: { own: TrainingViewOwn; quiet: boolean }) {
  return (
    <>
      {own.notes.map((note) =>
        note.open ? (
          <Notice
            key={note.id}
            tone="failed"
            message={note.message}
            action={t("gym.own.open")}
            onAction={note.open}
          />
        ) : (
          <Banner
            key={note.id}
            tone={note.attention ? "attention" : "quiet"}
            message={note.message}
          />
        ),
      )}
      {own.top.length ? <OwnRows rows={own.top} /> : null}
      {own.goal ? <GoalCard {...own.goal} /> : null}
      {own.start ? (
        <View style={styles.start}>
          {/* One press in the brand's colour: today's session has it while it is to do. */}
          <Button label={own.start.label} quiet={quiet} size="large" onPress={own.start.onPress} />
          {own.start.line ? (
            <Text size="small" tone="muted" style={styles.startLine}>
              {own.start.line}
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

function OwnRows({ rows }: { rows: TrainingViewOwnRow[] }) {
  return (
    <List>
      {rows.map((row, i) => (
        <ItemRow
          key={row.id}
          title={row.title}
          hasAttention={false}
          hasDetail={Boolean(row.detail)}
          detail={row.detail}
          hasStatus={false}
          strongStatus={Boolean(row.status)}
          status={row.status ?? ""}
          divider={i > 0}
          {...(row.onPress ? { onPress: row.onPress } : {})}
        />
      ))}
    </List>
  );
}

const styles = StyleSheet.create({
  start: { gap: theme.space.sm },
  startLine: { textAlign: "center" },
  // Under the page and over the app's tabs, so it covers neither a row nor a button (U45).
  said: {
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    backgroundColor: theme.color.background,
  },
});
