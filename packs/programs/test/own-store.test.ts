// A member's own workouts on their phone (client/own.ts, stage 143): what is typed is on the
// device before it is shown as kept, so closing the app loses nothing, and what was done with no
// signal is sent later, once.
import { ApiError } from "@composable-os/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createOwnStore,
  OWN_UNDO_MS,
  type OwnBank,
  type OwnSend,
  type OwnTraining,
  ownReducer,
  ownView,
} from "../client/index.ts";

const TODAY = "2026-03-03";
const none = { load: null, reps: null, seconds: null, metres: null };
const bank: OwnBank = {
  exercises: [
    {
      id: "squat",
      name: "Back squat",
      measure: "weight_reps",
      own: false,
      lastDay: "2026-03-01",
      last: [
        { load: 60, reps: 5 },
        { load: 60, reps: 5 },
        { load: 60, reps: 5 },
      ],
      best: { ...none, load: 60, reps: 5 },
    },
  ],
};
const squat = bank.exercises[0] as OwnBank["exercises"][number];

/** What the host last said, read while there was signal. */
const training: OwnTraining = {
  today: TODAY,
  allowed: true,
  ownExercises: true,
  goal: { perWeek: 3, thisWeek: 1, weeksInARow: 0 },
  workouts: [],
  open: [],
  done: [],
};

/** A phone's storage, which outlives the app, and a host that can be out of reach. */
function phone() {
  const kept = new Map<string, string>();
  const sent: { name: string; input: Record<string, unknown> }[] = [];
  const host = { reachable: true, refusal: null as string | null };
  const call = (name: string) => async (input: unknown) => {
    if (!host.reachable) throw new TypeError("Failed to fetch");
    if (host.refusal) throw new ApiError("forbidden", host.refusal, 403);
    sent.push({ name, input: input as Record<string, unknown> });
    return {};
  };
  const send: OwnSend = {
    "x.programs.ownSave": call("ownSave"),
    "x.programs.ownDelete": call("ownDelete"),
    "x.programs.workoutSave": call("workoutSave"),
    "x.programs.workoutDelete": call("workoutDelete"),
    "x.programs.goalSet": call("goalSet"),
  };
  const app = () =>
    createOwnStore({
      kept: {
        storage: {
          getItem: async (key) => kept.get(key) ?? null,
          setItem: async (key, value) => {
            kept.set(key, value);
          },
        },
        key: "me",
      },
      send,
    });
  return { app, sent, host, kept };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${TODAY}T07:00:00Z`) });
});
afterEach(() => {
  vi.useRealTimers();
});
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

async function begun(app: ReturnType<ReturnType<typeof phone>["app"]>) {
  await app.ready();
  app.answered("training", training);
  app.start(TODAY);
  app.act({ type: "pick", exercise: squat });
}
const draftOf = (app: ReturnType<ReturnType<typeof phone>["app"]>) => {
  const draft = app.getState().draft;
  if (!draft) throw new Error("no workout in hand");
  return draft;
};
const doneToday = (app: ReturnType<ReturnType<typeof phone>["app"]>) =>
  ownView(app.getState(), undefined)?.doneToday ?? [];

describe("a member's own workouts on the phone", () => {
  it("closing the app midway loses nothing", async () => {
    const mine = phone();
    const app = mine.app();
    await begun(app);
    app.act({ type: "tick", item: "squat", set: 0, now: Date.now(), rest: 90 });
    const before = draftOf(app);
    expect(before.items[0]?.sets[0]?.done).toBe(true);
    // The app is closed there and then: another run reads the phone.
    await settle(1);
    const again = mine.app();
    await again.ready();
    expect(draftOf(again)).toEqual(before);
    // The clock goes on from when it was started, not from when the app was opened again.
    expect(draftOf(again).startedAt).toBe(before.startedAt);
  });

  it("finished with no signal, it is kept, shown and sent once when there is some", async () => {
    const mine = phone();
    mine.host.reachable = false;
    const app = mine.app();
    await begun(app);
    app.act({ type: "tick", item: "squat", set: 0, now: Date.now(), rest: 90 });
    await settle(65_000);
    await app.finish(true);
    await settle();
    expect(mine.sent).toEqual([]);
    expect(app.getState().draft).toBeNull();
    expect(doneToday(app).map((w) => w.name)).toEqual(["Tuesday workout"]);
    // The week counts it at once.
    expect(ownView(app.getState(), undefined)?.goal.thisWeek).toBe(2);
    // The app is opened again with signal.
    const again = mine.app();
    await again.ready();
    mine.host.reachable = true;
    await again.flush();
    await again.flush();
    expect(mine.sent.map((s) => s.name)).toEqual(["ownSave", "workoutSave"]);
    expect(mine.sent[0]?.input).toMatchObject({
      state: "done",
      name: "Tuesday workout",
      date: TODAY,
      minutes: 1,
      // Only what was ticked.
      exercises: [{ exerciseId: "squat", sets: [{ load: 60, reps: 5, done: true }] }],
    });
  });

  it("a delete can be taken back for a few seconds, also of one not sent yet", async () => {
    const mine = phone();
    mine.host.reachable = false;
    const app = mine.app();
    await begun(app);
    app.act({ type: "tick", item: "squat", set: 0, now: Date.now(), rest: 90 });
    await app.finish(false);
    await settle();
    const done = doneToday(app)[0];
    if (!done) throw new Error("nothing done");
    const from = { key: done.key, name: done.name, date: TODAY };
    await app.remove("session", from);
    expect(doneToday(app)).toEqual([]);
    await app.undo();
    expect(doneToday(app).map((w) => w.key)).toEqual([done.key]);
    // Left alone, it goes.
    mine.host.reachable = true;
    await app.remove("session", from);
    await settle(OWN_UNDO_MS - 1);
    expect(mine.sent.map((s) => s.name)).not.toContain("ownDelete");
    await settle(2);
    expect(mine.sent.at(-1)).toEqual({ name: "ownDelete", input: { key: done.key } });
  });

  it("one the host refuses is kept as typed, with its words, to be put right", async () => {
    const mine = phone();
    const app = mine.app();
    await begun(app);
    app.act({ type: "tick", item: "squat", set: 0, now: Date.now(), rest: 90 });
    mine.host.refusal = "Your gym has turned own workouts off.";
    await app.finish(false);
    await settle();
    const [waiting] = app.getState().waiting;
    expect(waiting?.refusal).toBe("Your gym has turned own workouts off.");
    expect(waiting?.input).toMatchObject({ do: "save", draft: { items: [{ id: "squat" }] } });
  });

  it("a new set copies the row above, and a changed number fills the sets under it not ticked yet", async () => {
    const app = phone().app();
    await begun(app);
    const start = draftOf(app);
    const typed = ownReducer(start, {
      type: "edit",
      item: "squat",
      set: 0,
      field: "load",
      text: "62.5",
    });
    const added = ownReducer(typed, { type: "addSet", item: "squat" });
    expect(added.items[0]?.sets.map((s) => s.load)).toEqual(["62.5", "62.5", "62.5", "62.5"]);
  });
});
