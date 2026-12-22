// A member's training, for the mobile app (stage 41; its look stage 96 step 10): today's session
// said large (pressing it opens it, the app's navigation, `onOpen`), the rest of today's, the
// sessions still to come this week, and the way to their history and progress. The view is
// generated from the design (training-view.tsx, design/apps/gym.figcraft#105365); this file holds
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
import { useEffect } from "react";
import { AppState } from "react-native";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { TrainingView, type TrainingViewProps } from "./training-view.tsx";

type Hooks = Pick<
  ProgramsHooks,
  "useToday" | "useUnsavedSets" | "usePastSessions" | "useProgress" | "useGymToday"
>;

/** The view's props from the host's answers. */
export function trainingProps(
  {
    day,
    today,
    week,
    progress,
  }: {
    day: string;
    today: TodayOut | undefined;
    /** The member's sessions up to the week's end, newest first. */
    week: readonly PastSession[] | undefined;
    progress: ProgressOut | undefined;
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
  // The one to do: the first not done yet, else the first.
  const main: PlannedSession | undefined =
    sessions.find((s) => s.state !== "done" && s.state !== "skipped") ?? sessions[0];
  const coming = (week ?? [])
    .filter((s) => s.date !== null && s.date > day)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const done = (progress?.assignments ?? []).reduce((sum, a) => sum + a.done, 0);
  return {
    empty: !main && coming.length === 0,
    kicker: main
      ? ["Today", main.week !== null ? `week ${main.week}` : null].filter(Boolean).join(" · ")
      : "",
    sessionName: main?.name ?? "Session",
    line: main
      ? [plural(main.exercises.length, "exercise"), main.programTitle].filter(Boolean).join(" · ")
      : "",
    nativeHeroPress: main ? () => onOpen(main) : undefined,
    itemRows: sessions
      .filter((s) => s !== main)
      .map((s) => ({
        id: s.id,
        title: s.name ?? "Session",
        detail: [s.programTitle, s.focus].filter(Boolean).join(" · "),
        status: s.state === "done" ? "Done" : s.state === "skipped" ? "Skipped" : "",
        onPress: () => onOpen(s),
      })),
    itemRows2: coming.map((s, i) => ({
      id: s.id,
      title: [formatDay(s.date, { weekday: "short", year: false }), s.name ?? "Session"]
        .filter(Boolean)
        .join(" · "),
      detail: [plural(s.setsPlanned, "set"), s.focus].filter(Boolean).join(" · "),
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
}: {
  programs: Hooks;
  /** The day shown (YYYY-MM-DD). Default today, the gym's day. */
  date?: string;
  onOpen: (session: { id: string }) => void;
  onHistory?: () => void;
  onProgress?: () => void;
}) {
  const gymToday = programs.useGymToday();
  const day = date ?? gymToday;
  // No day is shown until the gym's is read: the member's sessions are counted on it.
  if (!day) return <Loading />;
  return (
    <TrainingFor
      programs={programs}
      day={day}
      onOpen={onOpen}
      onHistory={onHistory}
      onProgress={onProgress}
    />
  );
}

function Loading() {
  return (
    <Screen title="Training">
      <Text tone="muted" accessibilityRole="progressbar">
        Loading…
      </Text>
    </Screen>
  );
}

function TrainingFor({
  programs,
  day,
  onOpen,
  onHistory,
  onProgress,
}: {
  programs: Hooks;
  day: string;
  onOpen: (session: { id: string }) => void;
  onHistory?: (() => void) | undefined;
  onProgress?: (() => void) | undefined;
}) {
  const today = programs.useToday({ date: day });
  const week = programs.usePastSessions({ until: addDays(weekOf(day), 6) });
  const progress = programs.useProgress({});
  const { flush } = programs.useUnsavedSets();
  useEffect(() => {
    const sub = AppState.addEventListener("change", () => void flush());
    return () => sub.remove();
  }, [flush]);
  if (today.isPending) return <Loading />;
  if (today.error || !today.data)
    return (
      <Screen title="Training">
        <Text tone="danger" accessibilityRole="alert">
          We could not load today's sessions. Check the connection and try again.
        </Text>
      </Screen>
    );
  const props = trainingProps(
    { day, today: today.data, week: week.data?.sessions, progress: progress.data },
    { onOpen, onHistory, onProgress },
  );
  return <TrainingView {...props} />;
}
