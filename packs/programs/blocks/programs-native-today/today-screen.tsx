// A member's training, for the mobile app (stage 41; its look stage 96 step 10): today's session
// said large (pressing it opens it, the app's navigation, `onOpen`), the rest of today's, the
// sessions still to come this week, and the way to their history and progress. A session done or
// skipped is never the one said large: it is a row that says so, and still opens. The view is
// written by hand from the agreed mock-up (training-view.tsx; ADR 1770); this file holds
// its data: the host's reads (x.programs.today, the member's sessions through the seam, and
// x.programs.progress), nothing worked out here that the host decides. Sets logged in a session
// and not saved yet (no connection in the gym) are sent again when the app comes back or goes to
// the background (`useUnsavedSets`).
import { addDays, formatDay, plural, weekOf } from "@composable-os/client";
import type {
  PastSession,
  PlannedSession,
  ProgramsHooks,
  ProgressOut,
  TodayOut,
} from "@composable-os/pack-programs/client";
import { type StartNote, sessionNumberLine, startNotes } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { TrainingView, type TrainingViewOwn, type TrainingViewProps } from "./training-view.tsx";

type Hooks = Pick<
  ProgramsHooks,
  "useToday" | "useUnsavedSets" | "usePastSessions" | "useProgress" | "useGymToday"
> &
  // With these, a program that waits for a date of the member's asks for it first.
  Partial<Pick<ProgramsHooks, "useStartsMine" | "useKeyDateSet">>;
type StartHooks = Pick<ProgramsHooks, "useStartsMine" | "useKeyDateSet">;

/** What a session's row says of it: done, skipped, or nothing while it is still to do. */
const statusOf = (state: string | null) =>
  state === "done" ? t("gym.training.done") : state === "skipped" ? t("gym.programs.skipped") : "";

/** The view's props from the host's answers. */
export function trainingProps(
  {
    day,
    today,
    week,
    progress,
    own,
  }: {
    day: string;
    today: TodayOut | undefined;
    /** The member's sessions up to the week's end, newest first. */
    week: readonly PastSession[] | undefined;
    progress: ProgressOut | undefined;
    /** Their own workouts, where the app has them. */
    own?: TrainingViewOwn | undefined;
  },
  {
    onOpen,
    onHistory,
    onProgress,
  }: {
    onOpen: (session: { id: string }) => void;
    onHistory?: () => void;
    onProgress?: () => void;
  },
): TrainingViewProps {
  const sessions = today?.sessions ?? [];
  // The one to do: the first not done or skipped; none once they all are.
  const main: PlannedSession | undefined = sessions.find((s) => !statusOf(s.state));
  // An online program's session can be today's before its suggested day: listed once, under today.
  const coming = (week ?? [])
    // One of their own set for a day is drawn with their own workouts.
    .filter(
      (s) => !s.own && s.date !== null && s.date > day && !sessions.some((o) => o.id === s.id),
    )
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const done =
    (progress?.assignments ?? []).reduce((sum, a) => sum + a.done, 0) + (progress?.own ?? 0);
  const tally = progress?.tally;
  // The three exercises done most lately, each with its best: the heaviest, else the longest
  // hold, else the most reps.
  const bests = [...(progress?.exercises ?? [])]
    .sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""))
    .flatMap((e) => {
      const value = e.best.load
        ? `${e.best.load} kg`
        : e.best.seconds
          ? `${e.best.seconds} s`
          : e.best.reps
            ? plural(e.best.reps, "rep")
            : e.best.metres
              ? `${e.best.metres} m`
              : null;
      return value && e.name ? [{ id: e.id, exerciseName: e.name, value }] : [];
    })
    .slice(0, 3);
  return {
    own,
    // A week whose sessions are behind them still has their numbers and history.
    empty:
      sessions.length === 0 && !(week ?? []).some((s) => s.date !== null && s.date >= weekOf(day)),
    kicker: main
      ? ["Today", main.week !== null ? `week ${main.week}` : null].filter(Boolean).join(" · ")
      : "",
    sessionName: main?.name ?? "Session",
    // A named session keeps its number under its name (stage 101): done in order.
    line: main
      ? [sessionNumberLine(main), plural(main.exercises.length, "exercise"), main.programTitle]
          .filter(Boolean)
          .join(" · ")
      : "",
    hasHero: Boolean(main),
    nativeHeroPress: main ? () => onOpen(main) : undefined,
    tiles: tally
      ? [
          {
            id: "week",
            value: String(tally.thisWeek),
            line: t(
              tally.thisWeek === 1
                ? "gym.training.sessionThisWeek"
                : "gym.training.sessionsThisWeek",
            ),
          },
          {
            id: "row",
            value: String(tally.weeksInARow),
            line: t(
              tally.weeksInARow === 1 ? "gym.training.weekInARow" : "gym.training.weeksInARow",
            ),
          },
          {
            id: "all",
            // Counted over the latest sets only: at least this many.
            value: `${tally.sessions}${tally.capped ? "+" : ""}`,
            line: t(
              tally.sessions === 1 ? "gym.training.sessionInAll" : "gym.training.sessionsInAll",
            ),
          },
        ]
      : [],
    bests,
    itemRows: sessions
      .filter((s) => s !== main)
      .map((s) => ({
        id: s.id,
        title: s.name ?? "Session",
        detail: [sessionNumberLine(s), s.programTitle, s.focus].filter(Boolean).join(" · "),
        status: statusOf(s.state),
        onPress: () => onOpen(s),
      })),
    itemRows2: coming.map((s, i) => ({
      id: s.id,
      title: [formatDay(s.date, { weekday: "short", year: false }), s.name ?? "Session"]
        .filter(Boolean)
        .join(" · "),
      detail: [plural(s.setsPlanned, "set"), s.focus].filter(Boolean).join(" · "),
      status: statusOf(s.state),
      divider: i > 0,
      onPress: () => onOpen(s),
    })),
    detail4: plural(done, "session") + " done",
    // Who assigned the member's program (x.programs.today); none named, their coach.
    coachName: today?.coachName ?? "Your coach",
    historyPress: onHistory,
    progressPress: onProgress,
  };
}

export function TodayScreen({
  programs,
  date,
  onOpen,
  onHistory,
  onProgress,
  own,
  top,
  updates,
  waiting,
  fallbackDay,
}: {
  programs: Hooks;
  /** The day shown (YYYY-MM-DD). Default today, the gym's day. */
  date?: string;
  onOpen: (session: { id: string }) => void;
  onHistory?: () => void;
  onProgress?: () => void;
  /** Their own workouts (`TrainingTab` gives them): drawn with no signal too. */
  own?: TrainingViewOwn | undefined;
  /** Over the rest, and the way to the updates they sent (`TrainingTab` gives them). */
  top?: TrainingViewProps["top"];
  updates?: TrainingViewProps["updates"];
  /** What `top` shows is still on its way: the whole tab waits, so nothing moves down for it. */
  waiting?: boolean | undefined;
  /** The day to go by while the gym's can't be read. */
  fallbackDay?: string | null | undefined;
}) {
  const gymToday = programs.useGymToday();
  const day = date ?? gymToday ?? fallbackDay;
  // No day is shown until the gym's is read: the member's sessions are counted on it.
  if (!day) return <Loading />;
  return (
    <TrainingFor
      programs={programs}
      day={day}
      onOpen={onOpen}
      onHistory={onHistory}
      onProgress={onProgress}
      own={own}
      top={top}
      updates={updates}
      waiting={waiting}
    />
  );
}

function Loading() {
  return (
    <Screen title="Training">
      <PageSkeleton shape="cards" label="your training" />
    </Screen>
  );
}

function TrainingFor({
  programs,
  day,
  onOpen,
  onHistory,
  onProgress,
  own,
  top,
  updates,
  waiting,
}: {
  programs: Hooks;
  day: string;
  onOpen: (session: { id: string }) => void;
  onHistory?: (() => void) | undefined;
  onProgress?: (() => void) | undefined;
  own: TrainingViewOwn | undefined;
  waiting: boolean | undefined;
} & Pick<TrainingViewProps, "top" | "updates">) {
  const today = programs.useToday({ date: day });
  const week = programs.usePastSessions({ until: addDays(weekOf(day), 6) });
  const progress = programs.useProgress({});
  const { flush } = programs.useUnsavedSets();
  useEffect(() => {
    const sub = AppState.addEventListener("change", () => void flush());
    return () => sub.remove();
  }, [flush]);
  if (today.isPending || waiting) return <Loading />;
  // Their own workouts are on the phone: they are there when the rest can't be read.
  if (today.error || !today.data)
    if (!own)
      return (
        <Screen title="Training">
          <Text tone="danger" accessibilityRole="alert">
            {t("gym.training.todayNotLoaded")}
          </Text>
        </Screen>
      );
  const failed = today.error && own && !own.notes.length;
  const shown = failed
    ? {
        ...own,
        notes: [{ id: "today", attention: true, message: t("gym.training.todayNotLoaded") }],
      }
    : own;
  const props = trainingProps(
    { day, today: today.data, week: week.data?.sessions, progress: progress.data, own: shown },
    { onOpen, onHistory, onProgress },
  );
  const training = <TrainingView {...props} top={top} updates={updates} />;
  return programs.useStartsMine && programs.useKeyDateSet ? (
    <AskForDate
      programs={{ useStartsMine: programs.useStartsMine, useKeyDateSet: programs.useKeyDateSet }}
    >
      {training}
    </AskForDate>
  ) : (
    training
  );
}

/**
 * A program that waits for a date of the member's (their competition) asks for it before their
 * training is shown; "Not now" goes on to it. The host keeps the date and starts the program.
 */
function AskForDate({ programs, children }: { programs: StartHooks; children: React.ReactNode }) {
  const mine = programs.useStartsMine();
  const keep = programs.useKeyDateSet();
  const [later, setLater] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const note: StartNote | undefined = mine.data
    ? startNotes(mine.data).find((n) => n.ask)
    : undefined;
  const ask = note?.ask;
  if (!note || !ask || later) return children;
  return (
    <Screen title={t("gym.app.titleTraining")}>
      <View style={{ gap: 16 }}>
        <Text>{note.words}</Text>
        <DatePickerField
          mode="date"
          label={ask.label}
          caption={ask.label}
          title={ask.label}
          value={date ?? ask.kept ?? ""}
          onSave={(value) => setDate(value)}
        />
        {keep.error ? (
          <Text tone="danger" accessibilityRole="alert">
            {t("gym.programs.starts.notSaved")}
          </Text>
        ) : null}
        <Button
          label={t("gym.programs.starts.save")}
          disabled={!date}
          busy={keep.isPending}
          onPress={() => {
            if (date)
              void keep
                .mutateAsync({ name: ask.name, date })
                .then(() => setLater(true))
                .catch(() => undefined);
          }}
        />
        <Button quiet label={t("gym.programs.starts.later")} onPress={() => setLater(true)} />
      </View>
    </Screen>
  );
}
