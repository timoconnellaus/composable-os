// @vitest-environment happy-dom
// The Training tab of a gym's phone app (programs-native-training) as a member presses it: today's
// session opened over the app's tabs, and Android's back from the session, one of its exercises,
// the history and the progress. The host's answers are the screen previews' made-up training.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  listRead,
  lowerToday,
  mobilityToday,
  progress,
  sessionGet,
  today,
} from "../../../apps/screens/previews/data/programs.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { Platform, phoneBack } from "../../../blocks/test/react-native-shim.tsx";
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
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  Platform.OS = "web";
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
      "x.programs.startsMine": { today: "2027-01-13", waiting: [], later: [] },
      "x.programs.progress": progress,
      "x.programs.sessionGet": sessionGet,
      "my.list": listRead,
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

  it("with only a finished session this week, their numbers and history are still there", async () => {
    await open({
      "x.programs.today": {
        ...today,
        sessions: today.sessions.map((s) => ({ ...s, state: "done" })),
      },
      "my.list": { items: [], nextCursor: null },
    });
    expect(el.textContent).not.toContain("No sessions this week");
    expect(el.textContent).toContain("Done");
    expect(el.textContent).toContain("History");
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
});
