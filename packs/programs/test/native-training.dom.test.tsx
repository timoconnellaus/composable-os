// @vitest-environment happy-dom
// The Training tab of a gym's phone app (programs-native-training) as a member presses it: today's
// session opened over the app's tabs, and Android's back from the session, one of its exercises,
// the history and the progress. The host's answers are the screen previews' made-up training.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownBank, ownTraining } from "../../../apps/screens/previews/data/own-workouts.ts";
import {
  listRead,
  lowerToday,
  mobilityToday,
  progress,
  sessionGet,
  today,
} from "../../../apps/screens/previews/data/programs.ts";
import {
  resultsAnswers,
  scansOut,
  workoutResultOut,
} from "../../../apps/screens/previews/data/results.ts";
import { noUpdates } from "../../../apps/screens/previews/data/updates.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { inputs, Platform, phoneBack } from "../../../blocks/test/react-native-shim.tsx";
import { TrainingTab } from "../blocks/programs-native-training/training-tab.tsx";
import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  Platform.OS = "android";
  // Noon at the gym on a Wednesday: the week is Monday 2 to Sunday 8 March.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-04T01:00:00Z") });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  Platform.OS = "web";
  vi.useRealTimers();
  el.remove();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function press(words: string) {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) => (node.textContent ?? "").includes(words))
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
async function back() {
  let heard = false;
  await act(async () => {
    heard = phoneBack();
  });
  await settle();
  return heard;
}

async function open(answers: Answers<ProgramsOperations> = {}) {
  const programs = createProgramsHooks(
    react,
    fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
      "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
      "x.programs.today": today,
      "x.programs.ownTraining": { ...ownTraining, allowed: false, workouts: [], open: [] },
      "x.programs.ownBank": ownBank,
      "x.programs.updatesMine": noUpdates,
      "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
      "x.programs.progress": progress,
      "x.programs.sessionGet": sessionGet,
      "my.list": listRead,
      ...resultsAnswers,
      ...answers,
    }),
  );
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell
          session={{
            signedIn: async () => true,
            requestCode: async () => true,
            signIn: async () => true,
            signOut: async () => {},
          }}
          onSignedOut={() => {}}
          tabs={[
            {
              key: "training",
              label: "Training",
              ownScreen: true,
              render: () => <TrainingTab programs={programs} />,
            },
            { key: "account", label: "Account", render: () => <Text>Your details</Text> },
          ]}
        />
      </QueryClientProvider>,
    ),
  );
  await settle();
}
const tabsShown = () => (el.textContent ?? "").includes("Account");

describe("the Training tab", () => {
  it("opens the session, the history and the progress over the tabs, and back returns to today", async () => {
    await open();
    expect(tabsShown()).toBe(true);
    // One of today's is done and one is not: the one that is not is said large.
    expect(el.textContent).toContain("Today · week");
    expect(el.textContent).toContain("Also today");
    for (const words of [lowerToday.name, "History", "Progress"]) {
      await press(words);
      expect(tabsShown(), words).toBe(false);
      expect(await back(), words).toBe(true);
      expect(tabsShown(), words).toBe(true);
    }
    // On today's session the phone answers it: out of the app.
    expect(await back()).toBe(false);
  });

  it("a finished session is a row that says Done, not the one to do", async () => {
    // Nothing left to do: nothing is offered, and each row says how it went.
    const states: Record<string, string> = {
      [mobilityToday.id]: "skipped",
      [lowerToday.id]: "done",
    };
    await open({
      "x.programs.today": {
        ...today,
        sessions: today.sessions.map((s) => ({ ...s, state: states[s.id] ?? s.state })),
      },
    });
    expect(el.textContent).not.toContain("Today · week");
    expect(el.textContent).not.toContain("Also today");
    const row = (words: string) =>
      [...el.querySelectorAll("rn-pressable")].find((node) => node.textContent?.includes(words))
        ?.textContent;
    expect(row(lowerToday.name)).toMatch(/Done$/);
    expect(row(mobilityToday.name)).toMatch(/Skipped$/);
    // It still opens, to be looked at.
    await press(lowerToday.name);
    expect(tabsShown()).toBe(false);
  });

  /** The member's sessions as the host lists them, on these dates. */
  const listed = (...sessions: { id: string; name: string; date: string; state: string }[]) => ({
    items: sessions.map(({ id, ...values }) => ({
      object: "x.programs.session",
      id,
      title: values.name,
      values,
    })),
    nextCursor: null,
  });

  it("a week whose sessions are all finished keeps the numbers and the history", async () => {
    // Today's own is done, then only Monday's was.
    for (const answers of [
      {
        "x.programs.today": {
          ...today,
          sessions: today.sessions.map((s) => ({ ...s, state: "done" })),
        },
        "my.list": listed(),
      },
      {
        "x.programs.today": { ...today, sessions: [] },
        "my.list": listed({ id: "ses_mon", name: "Monday", date: "2026-03-02", state: "done" }),
      },
    ]) {
      act(() => root.unmount());
      root = createRoot(el);
      await open(answers);
      expect(el.textContent).not.toContain("No sessions this week");
      expect(el.textContent).toContain("History");
    }
  });

  it("a session done before its suggested day is listed once, under today", async () => {
    await open({
      "x.programs.today": {
        ...today,
        sessions: today.sessions.map((s) => ({ ...s, state: "done" })),
      },
      "my.list": listed(
        { id: lowerToday.id, name: lowerToday.name ?? "", date: "2026-03-06", state: "done" },
        { id: "ses_sat", name: "Saturday's", date: "2026-03-07", state: "done" },
      ),
    });
    expect((el.textContent ?? "").split(lowerToday.name ?? "").length - 1).toBe(1);
    // One later in the week that is done says so too.
    const later = [...el.querySelectorAll("rn-pressable")].find((node) =>
      node.textContent?.includes("Saturday's"),
    );
    expect(later?.textContent).toMatch(/Done$/);
  });

  it("no sessions at all this week says so", async () => {
    await open({
      "x.programs.today": { ...today, sessions: [] },
      "my.list": listed({ id: "ses_old", name: "Old", date: "2026-02-27", state: "done" }),
    });
    expect(el.textContent).toContain("No sessions this week");
  });

  /** Someone with no program and no coach, at a gym that lets members record their own. */
  const alone: Answers<ProgramsOperations> = {
    "x.programs.today": { ...today, sessions: [] },
    "x.programs.progress": { ...progress, assignments: [] },
    "x.programs.ownTraining": {
      ...ownTraining,
      today: "2026-03-04",
      workouts: [],
      open: [],
      done: [],
    },
    "my.list": listed(),
  };
  const labelled = async (label: string) => {
    const target = [...el.querySelectorAll<HTMLElement>("[data-label]")].find(
      (node) => node.getAttribute("data-label") === label,
    );
    if (!target) throw new Error(`nothing is called "${label}"`);
    await act(async () => target.click());
    await settle();
  };

  it("with no program and no coach, two exercises are recorded in under ten presses", async () => {
    const saved: { state: string; exercises: { exerciseId?: string; sets: unknown[] }[] }[] = [];
    await open({
      ...alone,
      "x.programs.ownSave": (input) => {
        saved.push(input as never);
        return { ok: true } as never;
      },
    });
    let presses = 0;
    const count = async (done: Promise<void>) => {
      presses += 1;
      await done;
    };
    await count(press("Start a workout"));
    await count(press("New workout"));
    expect(tabsShown()).toBe(false);
    await count(press("Back squat"));
    await count(press("Bench press"));
    await count(press("Done (2)"));
    await count(labelled("Set 1, Back squat, done"));
    await count(labelled("Set 1, Bench press, done"));
    await count(press("Finish"));
    expect(el.textContent).toContain("Workout done");
    await count(press("Save workout"));
    expect(presses).toBeLessThan(10);
    expect(tabsShown()).toBe(true);
    const done = saved.filter((s) => s.state === "done");
    expect(done).toHaveLength(1);
    expect(done[0]?.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual([
      ["own_squat", 1],
      ["own_bench", 1],
    ]);
  });

  it("where the gym has own workouts off, there is nothing to start", async () => {
    await open();
    expect(el.textContent).not.toContain("Start a workout");
    expect(el.textContent).not.toContain("Kept to do again");
  });

  it("a session that did not load still has a way back", async () => {
    await open({
      "x.programs.sessionGet": () => {
        throw new Error("no signal");
      },
    });
    await press(lowerToday.name);
    expect(el.textContent).toContain("We could not load this session.");
    await act(async () =>
      el.querySelector<HTMLElement>('[data-label="Back to Training"]')?.click(),
    );
    await settle();
    expect(tabsShown()).toBe(true);
  });

  it("from an exercise back goes to its session, and a hold under way is stopped, not left", async () => {
    await open();
    await press(lowerToday.name);
    await press("Plank");
    expect(await back()).toBe(true);
    expect(tabsShown()).toBe(false);
    await press("Plank");
    await press("Start");
    expect(el.textContent).toContain("Cancel");
    expect(await back()).toBe(true);
    // The exercise again, with nothing running and nothing logged.
    expect(el.textContent).toContain("Start");
    expect(el.textContent).not.toContain("Cancel");
    expect(tabsShown()).toBe(false);
  });

  async function type(label: string, words: string) {
    const write = inputs.get(label);
    if (!write) throw new Error(`no field is called "${label}": ${[...inputs.keys()].join(", ")}`);
    await act(async () => write(words));
    await settle();
  }

  it("Progress has tests, scans and goals, and each is added and kept", async () => {
    const sent: Record<string, unknown[]> = {};
    const keep = (name: string) => (input: unknown) => {
      sent[name] = [...(sent[name] ?? []), input];
      return { id: "new", removed: true, waiting: false } as never;
    };
    await open({
      "x.programs.resultSave": keep("result"),
      "x.programs.scanAdd": keep("scan"),
      "x.programs.scanRemove": keep("scanRemove"),
      "x.programs.targetSave": keep("goal"),
    });
    await press("Progress");
    await press("Tests");
    expect(el.textContent).toContain("Best yet, was 8:42");
    await press("2 km row");
    await press("Add a result");
    expect(el.textContent).toContain("8:21");
    // A time that cannot be read is said, and nothing is sent.
    await type("Time, required", "8.2.1");
    await press("Save");
    expect(el.textContent).toContain("Write the time as 8:42");
    expect(sent.result).toBeUndefined();
    await type("Time, required", "8:15");
    await press("Save");
    expect(sent.result).toEqual([{ testId: "tst_row", value: 495, note: "", date: "2026-03-04" }]);
    // Back on the test; back again on the list.
    expect(await back()).toBe(true);

    await press("Scans");
    expect(el.textContent).toContain("Only you and your coach see these.");
    await press("Add a scan");
    await press("Save");
    expect(el.textContent).toContain("Add at least one number");
    await type("Body fat (%)", "26,4");
    await press("Save");
    expect(sent.scan).toEqual([
      { date: "2026-03-04", numbers: [{ id: "bnm_fat", value: 26.4 }], key: expect.any(String) },
    ]);
    // Deleting one is for good, so it is asked first.
    await press("Mon 2 Feb");
    await press("Delete scan");
    expect(sent.scanRemove).toBeUndefined();
    expect(el.textContent).toContain("go for good");
    await press("Delete scan");
    expect(sent.scanRemove).toEqual([{ scanId: "scn_4" }]);

    await press("Goals");
    expect(el.textContent).toContain("You did it");
    await press("Set a goal");
    await press("In words");
    await type("Goal, required", "Hold a handstand");
    await press("Save");
    expect(sent.goal).toEqual([{ words: "Hold a handstand", by: null, key: expect.any(String) }]);
  });

  it("with no tests and scans off, Progress has the lifts and the goals", async () => {
    await open({
      "x.programs.tests": { tests: [], workouts: [], capped: false },
      "x.programs.scans": { ...scansOut, state: "off", mayAdd: false, scans: [] },
    });
    await press("Progress");
    expect(el.textContent).toContain("Best lifts");
    expect(el.textContent).toContain("Goals");
    expect(el.textContent).not.toContain("Tests");
    expect(el.textContent).not.toContain("Scans");
  });

  it("a session done for rounds takes one result, beside the last one", async () => {
    const saved: unknown[] = [];
    await open({
      "x.programs.workoutResult": workoutResultOut,
      "x.programs.resultSave": (input) => {
        saved.push(input);
        return {} as never;
      },
    });
    await press(lowerToday.name ?? "");
    expect(el.textContent).toContain("Last time 9 rounds + 12 reps · 43 kg · As written");
    await press("Add your result");
    await type("Rounds, required", "10");
    await press("Changed");
    await press("Save");
    expect(saved).toEqual([
      {
        sessionId: lowerToday.id,
        value: 10_000,
        note: "",
        weightUsed: "",
        scaling: "changed",
      },
    ]);
    // Back on the session.
    expect(el.textContent).toContain("Whole workout");
  });
});
