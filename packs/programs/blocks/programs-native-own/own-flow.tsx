// A member's own workouts, from the draft on the phone to the views (stage 143). The workout
// under way and what waits to be sent are the pack's (`useOwnWorkouts`): every press is kept on
// the phone at once, so leaving or closing the app loses nothing. The views draw it; this file
// holds which of them is open and what a press does. It holds no rules: whether a member may make
// one, what a set may hold and who reads it are the host's.

import { addDays } from "@composable-os/client";
import {
  clockOf,
  doneRows,
  draftSets,
  formatDay,
  itemsAgain,
  minutesOf,
  OWN_EXERCISES_MAX,
  OWN_SETS_MAX,
  type OwnDraft,
  type OwnMeasure,
  type OwnPick,
  type OwnShown,
  ownDay,
  ownDayName,
  ownFields,
  ownItemLine,
  ownSetWords,
  type ProgramsHooks,
  pickerLists,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useEffect, useState } from "react";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Field } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { restShare } from "../native-base/rest-bar.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { useBack } from "../native-base/use-back.ts";
import { FinishedView } from "./finished-view.tsx";
import { Chip, Chips } from "./own-parts.tsx";
import { PickerView } from "./picker-view.tsx";
import { SavedView } from "./saved-view.tsx";
import { WorkoutView, type WorkoutViewProps } from "./workout-view.tsx";

export type Own = ReturnType<ProgramsHooks["useOwnWorkouts"]>;

/** The clock while a workout or a rest is running: the time now, read again each second. */
function useSeconds(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [on]);
  return now;
}

/** "65 kg × 5", "10 reps", "0:45": last time, as short as a set's row has room for. */
function lastText(set: Parameters<typeof ownSetWords>[0] | undefined, measure: OwnMeasure): string {
  if (!set) return t("gym.own.new");
  if (measure === "weight_reps" && set.load)
    return set.reps ? `${set.load} kg ×\u00a0${set.reps}` : `${set.load} kg`;
  return ownSetWords(set, measure) ?? "";
}

export function OwnWorkoutScreen({
  own,
  draft,
  today,
  picking,
  defaultRest = 90,
  onRestDone,
  onLeave,
}: {
  own: Own;
  draft: OwnDraft;
  /** The gym's day. */
  today: string;
  /** Opens on the exercises: a workout just begun has none. */
  picking: boolean;
  /** The rest after a set, in seconds. */
  defaultRest?: number | undefined;
  onRestDone?: (() => void) | undefined;
  /** Back to Training: the workout stays as it is. */
  onLeave: () => void;
}) {
  const { store, bank } = own;
  const [at, setAt] = useState<"sets" | "pick" | "finish">(picking ? "pick" : "sets");
  const [search, setSearch] = useState("");
  const [naming, setNaming] = useState<OwnPick | null>(null);
  const [keep, setKeep] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [told, setTold] = useState(false);
  const now = useSeconds(draft.mode === "now");
  const live = draft.mode === "now";
  const leave = () => {
    // An empty one that was never named is not kept: there is nothing in it.
    if (!draft.items.length && !draft.known) void store.discard();
    onLeave();
  };
  const back = () => {
    if (at === "pick" || at === "finish") {
      setSearch("");
      setAt("sets");
    } else leave();
  };
  useBack(back);

  const restSeconds = draft.rest ? Math.ceil((draft.rest.ends - now) / 1000) : null;
  const over = restSeconds !== null && restSeconds <= 0;
  useEffect(() => {
    if (!over) return;
    store.act({ type: "restOver" });
    onRestDone?.();
  }, [over, store, onRestDone]);

  if (at === "pick") {
    const lists = pickerLists(bank, draft, search);
    const picked = new Set(draft.items.map((i) => i.id));
    const own_ = new Set((bank?.exercises ?? []).filter((e) => e.own).map((e) => e.id));
    const row = (e: OwnPick) => ({
      id: e.id,
      name: e.name,
      detail: e.fresh || own_.has(e.id) ? t("gym.own.ownExercise") : "",
      picked: picked.has(e.id),
      onPress: () => store.act({ type: "pick", exercise: e }),
    });
    const full = draft.items.length >= OWN_EXERCISES_MAX;
    const name = search.trim().replace(/\s+/g, " ").slice(0, 80);
    return (
      <>
        <PickerView
          search={search}
          onSearch={setSearch}
          recent={lists.recent.map(row)}
          found={lists.found.map(row)}
          add={
            lists.add && own.view?.ownExercises !== false && !full
              ? {
                  name,
                  onPress: () =>
                    setNaming({
                      id: store.newKey(),
                      name,
                      measure: "weight_reps",
                      fresh: true,
                    }),
                }
              : null
          }
          picked={draft.items.length}
          loading={!bank && !own.bankError}
          problem={!bank && own.bankError ? t("gym.own.notLoaded") : null}
          onDone={back}
        />
        <Measure
          exercise={naming}
          onClose={() => setNaming(null)}
          onPick={(measure) => {
            if (naming) store.act({ type: "pick", exercise: { ...naming, measure } });
            setNaming(null);
            setSearch("");
          }}
        />
      </>
    );
  }

  if (at === "finish") {
    const sets = draftSets(draft);
    return (
      <FinishedView
        minutes={draft.timedOn === draft.date ? minutesOf(draft, now) : null}
        sets={sets.done}
        rows={doneRows(draft, bank).map((r) => ({
          id: r.id,
          name: r.name,
          line: r.up ? t("gym.own.up", { line: r.line, by: r.up }) : r.line,
          best: r.up !== null,
        }))}
        left={sets.done < sets.all}
        name={draft.name}
        dayName={ownDayName(draft.date)}
        onName={(name) => store.act({ type: "name", name })}
        date={draft.date}
        // Not one still to come.
        onDate={(date) => store.act({ type: "date", date: date > today ? today : date })}
        keep={draft.workoutKey ? null : { on: keep, onChange: setKeep }}
        onBack={back}
        onSave={() => {
          void store.finish(keep);
          onLeave();
        }}
      />
    );
  }

  const known = new Map((bank?.exercises ?? []).map((e) => [e.id, e]));
  const done = draftSets(draft).done;
  const foot: WorkoutViewProps["foot"] = !draft.items.length
    ? { label: t("gym.own.addExercises"), main: true, onPress: () => setAt("pick") }
    : live
      ? {
          label: t("gym.own.finish"),
          main: done > 0,
          onPress: () => (done ? setAt("finish") : setTold(true)),
        }
      : {
          label: t("gym.own.save"),
          main: true,
          onPress: () => {
            void store.savePlan();
            onLeave();
          },
        };
  return (
    <>
      <WorkoutView
        title={
          live
            ? draft.name.trim() || t("gym.own.newWorkout")
            : draft.known
              ? t("gym.own.changeWorkout")
              : t("gym.own.setUp")
        }
        line={live && draft.startedAt !== null ? clockOf((now - draft.startedAt) / 1000) : null}
        note={
          told && !done
            ? { tone: "attention", message: t("gym.own.nothingTicked") }
            : own.offline
              ? { tone: "quiet", message: t("gym.own.noSignal") }
              : null
        }
        setUp={live ? null : <SetUp draft={draft} today={today} own={own} />}
        cards={draft.items.map((item) => {
          const last = known.get(item.id)?.last ?? [];
          return {
            id: item.id,
            name: item.name,
            fields: ownFields(item.measure),
            sets: item.sets.map((set, n) => ({
              last: lastText(last[n] ?? last.at(-1), item.measure),
              fields: ownFields(item.measure).map((field) => ({ field, text: set[field] })),
              done: set.done,
            })),
            onEdit: (set, field, text) =>
              store.act({ type: "edit", item: item.id, set, field, text }),
            onTick: live
              ? (set) =>
                  store.act({
                    type: "tick",
                    item: item.id,
                    set,
                    now: Date.now(),
                    rest: defaultRest,
                  })
              : undefined,
            onAddSet:
              item.sets.length < OWN_SETS_MAX
                ? () => store.act({ type: "addSet", item: item.id })
                : undefined,
            // A set that was done is un-ticked before it is taken off.
            onDropSet:
              item.sets.length > 1 && !item.sets.at(-1)?.done
                ? () => store.act({ type: "dropSet", item: item.id })
                : undefined,
          };
        })}
        onMove={(id, to) => store.act({ type: "move", item: id, to })}
        onAdd={() => setAt("pick")}
        rest={
          live && draft.rest && restSeconds !== null && restSeconds > 0
            ? {
                clock: clockOf(restSeconds),
                share: restShare(restSeconds, draft.rest.seconds),
                actions: [
                  {
                    label: t("gym.own.lessRest"),
                    onPress: () => store.act({ type: "restLess", seconds: 15, now: Date.now() }),
                  },
                  { label: t("gym.own.skip"), onPress: () => store.act({ type: "restOver" }) },
                ],
              }
            : null
        }
        foot={foot}
        onDelete={live && draft.items.length ? () => setDeleting(true) : undefined}
        onBack={leave}
      />
      <Delete
        open={deleting}
        onClose={() => setDeleting(false)}
        onDelete={() => {
          void store.discard();
          onLeave();
        }}
      />
    </>
  );
}

/** The name and the day of one being set up; one that is kept has a name alone. */
function SetUp({ draft, today, own }: { draft: OwnDraft; today: string; own: Own }) {
  const near = [0, 1, 2, 3].map((n) => addDays(today, n));
  const [other, setOther] = useState(draft.mode === "later" && !near.includes(draft.date));
  const day = (date: string) => own.store.act({ type: "date", date });
  return (
    <>
      <Field
        label={t("gym.own.name")}
        value={draft.name}
        placeholder={draft.mode === "keep" ? t("gym.own.nameIt") : ownDayName(draft.date)}
        maxLength={80}
        onChangeText={(name) => own.store.act({ type: "name", name })}
      />
      {draft.mode === "later" ? (
        <Chips label={t("gym.own.day")}>
          {near.map((date, n) => (
            <Chip
              key={date}
              label={
                n < 2
                  ? ownDay(date, today)
                  : (formatDay(date, { weekday: "short", year: false }) ?? "")
              }
              on={!other && draft.date === date}
              onPress={() => {
                setOther(false);
                day(date);
              }}
            />
          ))}
          <Chip label={t("gym.own.anotherDay")} on={other} onPress={() => setOther(true)} />
        </Chips>
      ) : null}
      {other ? (
        <DatePickerField
          mode="date"
          label={t("gym.own.day")}
          caption={t("gym.own.day")}
          value={draft.date}
          onSave={(date) => day(date < today ? today : date)}
        />
      ) : null}
    </>
  );
}

const COUNTS: readonly [OwnMeasure, Parameters<typeof t>[0]][] = [
  ["weight_reps", "gym.own.countWeight"],
  ["reps", "gym.own.countReps"],
  ["time", "gym.own.countTime"],
  ["distance", "gym.own.countDistance"],
];

/** What a new exercise of their own is counted in, which its sets then ask for. */
function Measure({
  exercise,
  onPick,
  onClose,
}: {
  exercise: OwnPick | null;
  onPick: (measure: OwnMeasure) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={exercise !== null}
      title={t("gym.own.howCounted", { name: exercise?.name ?? "" })}
      onClose={onClose}
    >
      <List>
        {COUNTS.map(([measure, words], i) => (
          <OptionRow
            key={measure}
            title={t(words)}
            hasDetail={false}
            divider={i > 0}
            onPress={() => onPick(measure)}
          />
        ))}
      </List>
    </Sheet>
  );
}

/** Asked first: the sets ticked go with it. */
function Delete({
  open,
  onDelete,
  onClose,
}: {
  open: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} title={t("gym.own.deleteAsk")} onClose={onClose}>
      <Button destructive label={t("gym.own.deleteWorkout")} onPress={onDelete} />
      <Button quiet label={t("gym.own.keepGoing")} onPress={onClose} />
    </Sheet>
  );
}

/** One they keep, or one set up for a day: its exercises, and what can be done with it. */
export function OwnSavedScreen({
  own,
  workout,
  kept,
  today,
  onOpened,
  onLeave,
}: {
  own: Own;
  workout: OwnShown;
  /** One kept to do again, as against one set up for a day. */
  kept: boolean;
  today: string;
  /** The workout is on the phone and open: started, or to be changed. */
  onOpened: () => void;
  onLeave: () => void;
}) {
  useBack(onLeave);
  const { store, bank, state } = own;
  const day = workout.date ? ownDay(workout.date, today) : "";
  const inHand = state.draft !== null;
  return (
    <SavedView
      name={workout.name}
      line={kept ? (day ? t("gym.own.lastDoneLine", { day }) : "") : day}
      rows={workout.exercises.map((e) => ({
        id: e.exercise,
        name: e.name ?? "",
        line: ownItemLine(e.sets, e.measure),
      }))}
      // One at a time: the workout under way is finished first, from Training.
      onStart={
        inHand
          ? undefined
          : () => {
              if (kept)
                store.start(today, {
                  items: itemsAgain(workout, bank),
                  workoutKey: workout.key,
                  name: workout.name,
                });
              else store.open(workout, "now", today);
              onOpened();
            }
      }
      onChange={
        inHand
          ? undefined
          : () => {
              store.open(workout, kept ? "keep" : "later", today);
              onOpened();
            }
      }
      onDelete={() => {
        void store.remove(kept ? "workout" : "session", {
          key: workout.key,
          name: workout.name,
          date: workout.date ?? today,
        });
        onLeave();
      }}
      onBack={onLeave}
    />
  );
}

/** What the start sheet offers to do again, newest first. */
export function againRows(own: Own, today: string, onStarted: () => void) {
  return (own.view?.again ?? []).slice(0, 20).map((w) => ({
    id: w.key,
    name: w.name,
    day: w.date ? ownDay(w.date, today) : "",
    onPress: () => {
      own.store.start(today, {
        items: itemsAgain(w, own.bank),
        workoutKey: w.workoutKey,
        name: w.workoutKey ? w.name : "",
      });
      onStarted();
    },
  }));
}
