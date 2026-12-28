// A person's past sessions, for the mobile app (stage 41; its look stage 96 step 10): newest first
// by month, each with its day, its name and how many of its sets were logged; pressing one shows it
// set by set, and pressing a logged set corrects or removes it. For a member (their own) or a coach
// (`personId`, a client's). The views draw it; this file holds their data. It holds no rules: whose
// sessions they are and what a correction may change are the host's (`x.programs.logUpdate`: the
// numbers done and effort; `x.programs.logRemove`).
import { formatDay, monthName, plural } from "@composable-os/client";
import {
  correctionOf,
  describeDoneSets,
  describeSet,
  type LoggedSet,
  type PastSession,
  type PastSessionsHooks,
  type ProgramsHooks,
  pastSessionLine,
  pastSessionsHook,
  type Session,
  type SessionDetail,
  sessionFrom,
  sessionSets,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { CorrectSetView, type CorrectSetViewProps } from "./correct-set-view.tsx";
import { HistoryView, type HistoryViewProps } from "./history-view.tsx";
import { PastSessionView, type PastSessionViewProps } from "./past-session-view.tsx";

type HistoryHooks = PastSessionsHooks &
  Pick<ProgramsHooks, "useSession" | "useUpdateSet" | "useRemoveSet">;

/** A day near today, as a row says it: "Fri 4 Dec". */
const shortDay = (date: string | null) => formatDay(date, { weekday: "short", year: false });

/** The history's props: sessions by month, newest first, as the host gave them. */
export function historyProps(
  sessions: readonly PastSession[],
  { onOpen, onBack }: { onOpen: (id: string) => void; onBack: () => void },
): HistoryViewProps {
  const groups: HistoryViewProps["groupHeadings"] = [];
  for (const s of sessions) {
    const month = s.date ? s.date.slice(0, 7) : "";
    let group = groups.at(-1);
    if (!group || group.id !== month) {
      group = { id: month, month: month ? monthName(Number(month.slice(5))) : "", itemRows: [] };
      groups.push(group);
    }
    group.itemRows.push({
      id: s.id,
      title: [shortDay(s.date), s.name ?? "Session"].filter(Boolean).join(" · "),
      detail:
        s.state === "skipped"
          ? "Skipped"
          : [`${s.setsDone} of ${plural(s.setsPlanned, "set")}`, sessionFrom(s)]
              .filter(Boolean)
              .join(" · "),
      divider: group.itemRows.length > 0,
      onPress: () => onOpen(s.id),
    });
  }
  return { groupHeadings: groups, trainingBack: onBack };
}

/** A set's numbers as it was logged against its target: short when it did less than planned. */
const short = (logged: LoggedSet, target: ReturnType<typeof sessionSets>[number]["target"]) =>
  target !== null &&
  ((target.kind === "reps" && (logged.actual.reps ?? 0) < (target.reps ?? 0)) ||
    ((target.kind === "time" || target.kind === "hold") &&
      (logged.actual.seconds ?? 0) < (target.seconds ?? 0)));

/** A past session's props: its sets by exercise, in the plan's order, each as it was logged. */
export function pastSessionProps(
  detail: SessionDetail,
  {
    onCorrect,
    onBack,
    onDelete,
  }: {
    /** Left out where the sets are read and not changed: a client's own workout, for their coach. */
    onCorrect?: ((set: LoggedSet) => void) | undefined;
    onBack: () => void;
    /** Deletes a workout of the member's own. */
    onDelete?: (() => void) | undefined;
  },
): PastSessionViewProps {
  const { session, exercises, logged } = detail;
  const names = new Map(exercises.map((e) => [e.id, e.name]));
  const groups: PastSessionViewProps["groupHeadings"] = [];
  for (const s of sessionSets(session.plan as unknown as Session | null, logged)) {
    const id = `${s.item}|${s.exercise}`;
    let group = groups.at(-1);
    if (!group || group.id !== id) {
      group = {
        id,
        exerciseName: s.logged?.exerciseName ?? names.get(s.exercise) ?? "Exercise",
        checkRows: [],
      };
      groups.push(group);
    }
    const set = s.logged;
    const isShort = set ? short(set, s.target) : false;
    group.checkRows.push({
      id: `${id}|${s.setNumber}`,
      quantity: String(s.setNumber),
      title: set ? describeDoneSets([set.actual]) || "Logged" : "Not logged",
      state: !set ? "waiting" : isShort ? "problem" : "checked",
      mark: isShort && s.target ? `Planned ${describeSet(s.target)}` : undefined,
      divider: group.checkRows.length > 0,
      // A distance has no number the correction takes.
      onPress:
        set && onCorrect && typeof set.actual.metres !== "number"
          ? () => onCorrect(set)
          : undefined,
    });
  }
  return {
    sessionName: session.name ?? "Session",
    line: pastSessionLine(session),
    historyBack: onBack,
    groupHeadings: groups,
    ...(onDelete ? { deletePress: onDelete } : {}),
  };
}

export function HistoryScreen({
  programs,
  personId,
  until,
  onBack,
  onDelete,
}: {
  /** A member's hooks (`usePastSessions`), or a coach's (`useClientPastSessions`). */
  programs: HistoryHooks;
  /** A coach's client. A member is always themselves. */
  personId?: string;
  /** The last date listed: the person's local today. Default today, UTC. */
  until?: string;
  /** Back to where the history was opened from (Training). */
  onBack: () => void;
  /** Deletes a workout of the member's own (`TrainingTab` gives it, with its Undo). */
  onDelete?: ((own: { key: string; name: string; date: string }) => void) | undefined;
}) {
  const usePastPage = pastSessionsHook(programs, personId);
  const page = usePastPage(until ? { until } : {});
  const [open, setOpen] = useState<string | null>(null);
  if (open)
    return (
      <PastSessionScreen
        programs={programs}
        sessionId={open}
        personId={personId}
        onDelete={onDelete}
        onBack={() => {
          setOpen(null);
          page.refetch?.();
        }}
      />
    );
  if (!page.data)
    return (
      <Screen>
        <BackHeader back={t("gym.training.training")} onBack={onBack} title="History" />
        {page.isPending ? (
          <PageSkeleton shape="list" label="past sessions" />
        ) : (
          <Text tone="danger" accessibilityRole="alert">
            We could not load past sessions.
          </Text>
        )}
      </Screen>
    );
  return <HistoryView {...historyProps(page.data.sessions, { onOpen: setOpen, onBack })} />;
}

function PastSessionScreen({
  programs,
  sessionId,
  personId,
  onBack,
  onDelete,
}: {
  programs: Pick<ProgramsHooks, "useSession" | "useUpdateSet" | "useRemoveSet">;
  sessionId: string;
  personId: string | undefined;
  onBack: () => void;
  onDelete: ((own: { key: string; name: string; date: string }) => void) | undefined;
}) {
  const detail = programs.useSession({ sessionId, ...(personId ? { personId } : {}) });
  const [correcting, setCorrecting] = useState<LoggedSet | null>(null);
  if (!detail.data)
    return (
      <Screen>
        <BackHeader back="History" onBack={onBack} title="Session" />
        {detail.isPending ? (
          <PageSkeleton shape="cards" label="the session" />
        ) : (
          <Text tone="danger">We could not load this session.</Text>
        )}
      </Screen>
    );
  if (correcting)
    return (
      <CorrectSetScreen
        programs={programs}
        detail={detail.data}
        set={correcting}
        personId={personId}
        onDone={(changed) => {
          setCorrecting(null);
          if (changed) detail.refetch?.();
        }}
      />
    );
  const { own, ownKey, name, date } = detail.data.session;
  return (
    <PastSessionView
      {...pastSessionProps(detail.data, {
        // A member's own workout is theirs to change: their coach reads it.
        onCorrect: own && personId ? undefined : setCorrecting,
        onBack,
        onDelete:
          own && ownKey && !personId && onDelete
            ? () => onDelete({ key: ownKey, name: name ?? "", date: date ?? "" })
            : undefined,
      })}
    />
  );
}

/** The three numbers a correction may change, as the person sets them. */
interface Typed {
  count: number;
  load: number;
  rpe: number;
}

/** A correction's props: a stepper for each number, saved or removed by the host. */
export function correctSetProps(
  detail: SessionDetail,
  set: LoggedSet,
  typed: Typed,
  {
    onChange,
    onSave,
    onRemove,
    onBack,
    error,
  }: {
    onChange: (typed: Typed) => void;
    onSave: () => void;
    onRemove: () => void;
    onBack: () => void;
    error: string | null;
  },
): CorrectSetViewProps {
  const timed = set.actual.seconds !== null && set.actual.reps === null;
  const name =
    set.exerciseName ?? detail.exercises.find((e) => e.id === set.exercise)?.name ?? "Exercise";
  return {
    setTitle: `${name}, set ${set.setNumber ?? 1}`,
    day: detail.session.date ?? "",
    n: set.setNumber ?? 1,
    reps: (timed ? set.actual.seconds : set.actual.reps) ?? 0,
    load: set.actual.load ?? 0,
    // A save the host refused says why, beside what was typed.
    refused: Boolean(error),
    reason: error ?? "",
    loggedBack: onBack,
    nativeStepperLabel: timed ? "Seconds" : "Reps",
    unit: timed ? "s" : "reps",
    reps2: typed.count,
    nativeStepperChange: (count) => onChange({ ...typed, count }),
    nativeStepperLabel2: "Weight",
    unit2: "kg",
    weight: typed.load,
    nativeStepperChange2: (load) => onChange({ ...typed, load }),
    nativeStepperLabel3: "Effort",
    unit3: "RPE",
    effort: typed.rpe,
    nativeStepperChange3: (rpe) => onChange({ ...typed, rpe }),
    saveSetPress: onSave,
    removeThisSetPress: onRemove,
  };
}

function CorrectSetScreen({
  programs,
  detail,
  set,
  personId,
  onDone,
}: {
  programs: Pick<ProgramsHooks, "useUpdateSet" | "useRemoveSet">;
  detail: SessionDetail;
  set: LoggedSet;
  personId: string | undefined;
  onDone: (changed: boolean) => void;
}) {
  const update = programs.useUpdateSet();
  const remove = programs.useRemoveSet();
  const timed = set.actual.seconds !== null && set.actual.reps === null;
  const [typed, setTyped] = useState<Typed>({
    count: (timed ? set.actual.seconds : set.actual.reps) ?? 0,
    load: set.actual.load ?? 0,
    rpe: set.rpe ?? 0,
  });
  const [error, setError] = useState<string | null>(null);
  const failed = (e: unknown) => setError((e as { message?: string }).message ?? "Not saved");
  return (
    <CorrectSetView
      {...correctSetProps(detail, set, typed, {
        error,
        onChange: setTyped,
        onBack: () => onDone(false),
        onSave: async () => {
          const correction = correctionOf(
            set,
            {
              count: String(typed.count),
              load: typed.load || set.actual.load !== null ? String(typed.load) : "",
              rpe: typed.rpe || set.rpe !== null ? String(typed.rpe) : "",
              note: set.note ?? "",
            },
            timed,
          );
          if (!correction) return onDone(false);
          setError(null);
          try {
            await update.mutateAsync(correction);
            onDone(true);
          } catch (e) {
            failed(e);
          }
        },
        onRemove: async () => {
          if (!set.item || !set.exercise || set.setNumber === null) return;
          setError(null);
          try {
            await remove.mutateAsync({
              sessionId: detail.session.id,
              item: set.item,
              exerciseId: set.exercise,
              setNumber: set.setNumber,
              ...(personId ? { personId } : {}),
            });
            onDone(true);
          } catch (e) {
            failed(e);
          }
        },
      })}
    />
  );
}
