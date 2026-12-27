// The Training tab of a gym's phone app (agreed mock-ups:
// .kim/mockups/gym/members-app-two-themes/the-members-app.html, and for their own workouts
// .kim/mockups/gym/own-workouts/mock.html): today's session first, and the session, the member's
// history and their progress opened from it, each over the whole phone; and the member's own
// workouts (stage 143): started, set up for a day, kept to do again, with a weekly goal.
// Android's back goes one screen back: from an exercise to its session, and from the session, the
// history or the progress to today's. A rest under way is kept with the session and is still there
// when it is opened again; a timed set is stopped, as its button does.
//
// The app gives what only a phone has: `DemoVideo` plays an exercise's video in place (for
// example expo-video), `onRestDone` and `onHoldDone` buzz (for example expo-haptics), and `kept`
// is where the member's own workouts are kept on the phone (AsyncStorage, with a key for the
// signed-in person): with it, closing the app part-way loses nothing. `files` is its camera, its
// files and how it sends one (native-photos), for the picture or PDF kept with a body scan and for a
// coach's update that asks for a photo (stage 176).

import { plural } from "@composable-os/client";
import {
  deviceDay,
  draftSets,
  type OwnKept,
  type OwnShown,
  ownDay,
  type ProgramsHooks,
  type UpdatesMine,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useBack } from "../native-base/use-back.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { HistoryScreen } from "../programs-native-history/history-screen.tsx";
import {
  againRows,
  type Own,
  OwnSavedScreen,
  OwnWorkoutScreen,
} from "../programs-native-own/own-flow.tsx";
import { GoalSheet, StartSheet } from "../programs-native-own/start-sheet.tsx";
import { ProgressScreen } from "../programs-native-progress/progress-screen.tsx";
import type { ScanFiles } from "../programs-native-progress/scans-tab.tsx";
import { SessionScreen } from "../programs-native-session/session-screen.tsx";
import { TodayScreen } from "../programs-native-today/today-screen.tsx";
import type { TrainingViewOwn } from "../programs-native-today/training-view.tsx";
import {
  EMPTY_DRAFT,
  type UpdateDraft,
  type UpdatesAt,
  type UpdatesHooks,
  UpdatesScreen,
} from "../programs-native-updates/update-flow.tsx";
import { UpdatesTop } from "../programs-native-updates/updates-top.tsx";

type SessionProps = ComponentProps<typeof SessionScreen>;

/** The hooks the member's training screens use (`createProgramsHooks` has them all). */
export type TrainingHooks = ComponentProps<typeof TodayScreen>["programs"] &
  SessionProps["programs"] &
  ComponentProps<typeof HistoryScreen>["programs"] &
  ComponentProps<typeof ProgressScreen>["programs"] &
  // With this, the member's own workouts: an app built before them goes on without.
  Partial<Pick<ProgramsHooks, "useOwnWorkouts">> &
  // With these, the updates their coach asks for.
  Partial<UpdatesHooks>;

type At =
  | { on: "today" }
  | { on: "session"; sessionId: string }
  | { on: "history" }
  | { on: "progress" }
  | { on: "workout"; picking: boolean }
  | { on: "saved"; workout: OwnShown; kept: boolean }
  | { on: "updates"; at: UpdatesAt };

type Props = { programs: TrainingHooks; kept?: OwnKept; files?: ScanFiles } & Pick<
  SessionProps,
  "DemoVideo" | "onRestDone" | "onHoldDone" | "defaultRest"
>;

export function TrainingTab(props: Props) {
  const useOwn = props.programs.useOwnWorkouts;
  // An app's hooks are fixed for its life, so which of the two is drawn never changes.
  return useOwn ? <WithOwn {...props} useOwn={useOwn} /> : <WithUpdates {...props} own={null} />;
}

/** Their updates, where the app has them; until they are read, and with no signal, nothing. */
interface Updates {
  hooks: UpdatesHooks;
  mine: UpdatesMine | undefined;
  waiting: boolean;
}

function WithUpdates(props: Props & { own: Own | null }) {
  const { useUpdatesMine, useSendUpdate, useShareUpdates } = props.programs;
  return useUpdatesMine && useSendUpdate ? (
    <ReadUpdates
      {...props}
      hooks={{
        useUpdatesMine,
        useSendUpdate,
        ...(useShareUpdates ? { useShareUpdates } : {}),
      }}
    />
  ) : (
    <Tab {...props} updates={null} />
  );
}

function ReadUpdates({ hooks, ...props }: Props & { own: Own | null; hooks: UpdatesHooks }) {
  const mine = hooks.useUpdatesMine();
  return <Tab {...props} updates={{ hooks, mine: mine.data, waiting: mine.isPending }} />;
}

function WithOwn({
  useOwn,
  ...props
}: Props & { useOwn: NonNullable<TrainingHooks["useOwnWorkouts"]> }) {
  const own = useOwn(props.kept);
  const { flush } = own.store;
  // What waits is sent when the tab is opened, and as the app comes back or goes away.
  useEffect(() => {
    void flush().catch(() => undefined);
    const sub = AppState.addEventListener("change", () => void flush().catch(() => undefined));
    return () => sub.remove();
  }, [flush]);
  return <WithUpdates {...props} own={own} />;
}

function Tab({
  programs,
  own,
  updates,
  kept: _,
  files,
  ...device
}: Props & { own: Own | null; updates: Updates | null }) {
  const [at, setAt] = useState<At>({ on: "today" });
  const [sheet, setSheet] = useState<"start" | "goal" | null>(null);
  const gymToday = programs.useGymToday();
  const today = gymToday ?? deviceDay();
  const toToday = () => setAt({ on: "today" });
  const draft = own?.state.draft ?? null;

  // The app was closed in the middle of a workout: it opens where they were.
  const looked = useRef(false);
  const ready = own?.state.ready === true;
  useEffect(() => {
    if (!ready || looked.current) return;
    looked.current = true;
    if (draft?.mode === "now" && draft.items.length)
      setAt((now) => (now.on === "today" ? { on: "workout", picking: false } : now));
  }, [ready, draft]);

  const mine = updates?.mine;
  const [drafts, setDrafts] = useState<Record<string, UpdateDraft>>({});
  const toUpdates = (to: UpdatesAt | null) =>
    setAt(to ? { on: "updates", at: to } : { on: "today" });

  useBack(at.on === "today" ? null : toToday);
  useWholeScreen(at.on !== "today" && !(at.on === "workout" && !draft));
  if (own && draft && at.on === "workout")
    return (
      <OwnWorkoutScreen
        // Another workout is another screen: nothing of the last one's is left open.
        key={draft.key}
        own={own}
        draft={draft}
        today={today}
        picking={at.picking}
        {...(device.defaultRest !== undefined ? { defaultRest: device.defaultRest } : {})}
        onRestDone={device.onRestDone}
        onLeave={toToday}
      />
    );
  if (own && at.on === "saved")
    return (
      <OwnSavedScreen
        own={own}
        workout={at.workout}
        kept={at.kept}
        today={today}
        onOpened={() => setAt({ on: "workout", picking: false })}
        onLeave={toToday}
      />
    );
  if (updates && mine && at.on === "updates")
    return (
      <UpdatesScreen
        updates={updates.hooks}
        mine={mine}
        photos={files}
        drafts={drafts}
        onDraft={(id, change) =>
          setDrafts((all) => ({ ...all, [id]: change(all[id] ?? EMPTY_DRAFT) }))
        }
        at={at.at}
        go={toUpdates}
      />
    );
  switch (at.on) {
    case "session":
      return (
        <SessionScreen programs={programs} sessionId={at.sessionId} onBack={toToday} {...device} />
      );
    case "history":
      return (
        <HistoryScreen
          programs={programs}
          onBack={toToday}
          onDelete={
            own
              ? (workout) => {
                  void own.store.remove("session", workout);
                  toToday();
                }
              : undefined
          }
        />
      );
    case "progress":
      return <ProgressScreen programs={programs} onBack={toToday} files={files} />;
    default:
      return (
        <>
          <TodayScreen
            programs={programs}
            onOpen={(session) => setAt({ on: "session", sessionId: session.id })}
            onHistory={() => setAt({ on: "history" })}
            onProgress={() => setAt({ on: "progress" })}
            fallbackDay={own?.offline ? today : null}
            waiting={updates?.waiting}
            top={
              mine ? (
                <UpdatesTop
                  mine={mine}
                  onAnswer={(due) => toUpdates({ on: "answer", id: due.id })}
                  onOpen={(sent) => toUpdates({ on: "read", id: sent.id, from: "training" })}
                />
              ) : null
            }
            updates={
              mine?.sent.length
                ? { detail: sentCount(mine.sent.length), onPress: () => toUpdates({ on: "list" }) }
                : null
            }
            {...(own
              ? {
                  own: trainingOwn(own, today, {
                    onStart: () => setSheet("start"),
                    onGoal: () => setSheet("goal"),
                    onGoOn: () => setAt({ on: "workout", picking: false }),
                    onOpen: (workout, kept) => setAt({ on: "saved", workout, kept }),
                    onSession: (sessionId) => setAt({ on: "session", sessionId }),
                  }),
                }
              : {})}
          />
          {own ? (
            <>
              <StartSheet
                open={sheet === "start"}
                onClose={() => setSheet(null)}
                onNew={() => {
                  setSheet(null);
                  own.store.start(today);
                  // Straight to the exercises: an empty workout has nothing else to do.
                  setAt({ on: "workout", picking: true });
                }}
                onSetUp={() => {
                  setSheet(null);
                  own.store.plan(tomorrow(today));
                  setAt({ on: "workout", picking: false });
                }}
                again={againRows(own, today, () => {
                  setSheet(null);
                  setAt({ on: "workout", picking: false });
                })}
              />
              <GoalSheet
                open={sheet === "goal"}
                perWeek={own.view?.goal.perWeek ?? 3}
                onClose={() => setSheet(null)}
                onPick={(perWeek) => {
                  setSheet(null);
                  void own.store.goal(perWeek);
                }}
              />
            </>
          ) : null}
        </>
      );
  }
}

const sentCount = (count: number) =>
  count === 1 ? t("gym.updates.countOne") : t("gym.updates.count", { count });

const tomorrow = (today: string) =>
  new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** What Training shows of the member's own workouts. */
export function trainingOwn(
  own: Own,
  today: string,
  press: {
    onStart: () => void;
    onGoal: () => void;
    /** To the workout on the phone. */
    onGoOn: () => void;
    onOpen: (workout: OwnShown, kept: boolean) => void;
    onSession: (id: string) => void;
  },
): TrainingViewOwn {
  const { view, state, store } = own;
  const { draft, undo } = state;
  const count = (w: OwnShown) => plural(w.exercises.length, "exercise");
  const sets = draft ? draftSets(draft) : null;
  const allowed = view ? view.allowed : false;
  return {
    notes: [
      ...(own.offline
        ? [{ id: "signal", attention: false, message: t("gym.own.noSignal") }]
        : own.error
          ? [{ id: "error", attention: true, message: t("gym.own.notLoaded") }]
          : []),
      ...(view?.refused ?? []).map((r) => ({
        id: r.id,
        attention: true,
        message: r.name ? t("gym.own.notSaved", { name: r.name, words: r.words }) : r.words,
        // Opened as it was typed, to be put right; one workout is in hand at a time.
        open:
          r.draft && !draft
            ? () => {
                if (r.draft) store.reopen(r.draft);
                press.onGoOn();
              }
            : r.draft
              ? undefined
              : () => void store.dismiss(r.id),
      })),
    ],
    top: [
      ...(view?.started ?? []).map((w) => ({
        id: w.key,
        title: w.name,
        detail: t("gym.own.startedElsewhere"),
        onPress: draft
          ? undefined
          : () => {
              store.open(w, "now", today);
              press.onGoOn();
            },
      })),
      ...(view?.planned ?? []).map((w) => ({
        id: w.key,
        title: w.name,
        detail: [ownDay(w.date, today), count(w), t("gym.own.yourOwn")].join(" · "),
        onPress: () => press.onOpen(w, false),
      })),
      ...(view?.doneToday ?? []).map((w) => {
        const all = w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
        return {
          id: w.key,
          title: w.name,
          detail: [
            w.minutes ? t("gym.session.minutes", { minutes: w.minutes }) : null,
            plural(all, "set"),
          ]
            .filter(Boolean)
            .join(" · "),
          status: t("gym.training.done"),
          onPress: undefined,
        };
      }),
    ],
    goal: view ? { ...view.goal, onPress: press.onGoal } : null,
    start: draft
      ? {
          label: t("gym.own.keepGoing"),
          line:
            draft.mode === "now" && draft.startedAt !== null && sets
              ? t("gym.own.setsSoFar", {
                  name: draft.name.trim() || t("gym.own.newWorkout"),
                  done: sets.done,
                  all: sets.all,
                })
              : draft.name.trim() || t("gym.own.setUp"),
          onPress: press.onGoOn,
        }
      : allowed
        ? { label: t("gym.own.start"), line: "", onPress: press.onStart }
        : null,
    workouts:
      view && (allowed || view.workouts.length)
        ? view.workouts.map((w) => ({
            id: w.key,
            title: w.name,
            detail: [
              count(w),
              w.date ? t("gym.own.lastDone", { day: inLine(ownDay(w.date, today)) }) : null,
            ]
              .filter(Boolean)
              .join(" · "),
            onPress: () => press.onOpen(w, true),
          }))
        : null,
    said: undo
      ? {
          message:
            undo.what === "set"
              ? t("gym.own.setFor", {
                  name: undo.name,
                  day: inLine(ownDay(undo.date, today)),
                })
              : t("gym.own.deleted", { name: undo.name }),
          undo: () => void store.undo(),
        }
      : null,
  };
}

/** "Today" inside a line is "today"; a weekday keeps its capital. */
const inLine = (day: string) =>
  /^(Today|Tomorrow|Yesterday)$/.test(day) ? day.toLowerCase() : day;
