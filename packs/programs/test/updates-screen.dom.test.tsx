// @vitest-environment happy-dom
// A coach's weekly updates (programs-updates, stage 176), pressed as a coach presses them: answers
// read beside the time before and replied to, someone who missed several written to or excused,
// and what each client is asked set, changed and stopped.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  coachUpdates,
  updatePlans,
  updateSent,
  updateSetUps,
} from "../../../apps/screens/previews/data/updates.ts";
import {
  type CoachUpdatesHooks,
  UpdatesScreen,
} from "../blocks/programs-updates/updates-screen.tsx";
import { UpdatesToday } from "../blocks/programs-updates/updates-today.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let el: HTMLElement;
beforeEach(() => {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});
const draw = (node: ReactNode) => act(async () => root.render(node));
const words = () => document.body.textContent ?? "";
async function press(name: string) {
  const target = [...document.querySelectorAll<HTMLElement>("button")].find((one) =>
    (one.getAttribute("aria-label") ?? one.textContent ?? "").trim().startsWith(name),
  );
  expect(target, `"${name}" to press, in: ${words()}`).toBeTruthy();
  await act(async () => target?.click());
}
async function type(at: number, text: string) {
  const field = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    "input, textarea",
  )[at];
  if (!field) throw new Error(`no field ${at}`);
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set;
  await act(async () => {
    set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const ANSWERS: Record<string, unknown> = {
  useCoachUpdates: coachUpdates,
  useMissedUpdates: coachUpdates,
  useClientUpdates: { sent: [updateSent] },
  useUpdateSetUps: updateSetUps,
  useUpdatePlans: updatePlans,
  useSaveUpdateSetUp: updateSetUps.setUps[0],
  useSaveUpdatePlan: updateSetUps.setUps[0],
};
function hooksOf(more: Record<string, unknown> = {}, refuse: Record<string, string> = {}) {
  const made: [string, unknown][] = [];
  const hooks = new Proxy(
    {},
    {
      get: (_target, name: string) => () => ({
        data: { ...ANSWERS, ...more }[name],
        isPending: false,
        error: null,
        refetch: () => undefined,
        mutateAsync: async (input: unknown) => {
          made.push([name, input]);
          if (refuse[name]) throw new Error(refuse[name]);
          return { ...ANSWERS, ...more }[name] ?? {};
        },
      }),
    },
  ) as CoachUpdatesHooks;
  return { hooks, made };
}

describe("a coach's weekly updates", () => {
  it("reads one beside the time before with the week's sessions, and replies", async () => {
    const { hooks, made } = hooksOf();
    await draw(<UpdatesScreen programs={hooks} />);
    await press("Priya Nair");
    expect(words()).toContain("Last time, Sun 22 Feb");
    expect(words()).toContain("Left knee on the last two sets.");
    expect(words()).toContain("Lower body BSat 28 Feb · Skipped");
    // Nothing written: nothing is sent.
    await press("Send reply");
    expect(made).toEqual([]);
    expect(words()).toContain("Write a reply");
    await type(0, "Good week.");
    await press("Send reply");
    expect(made).toEqual([["useReplyToUpdate", { id: updateSent.id, reply: "Good week." }]]);
    expect(words()).toContain("Sent to Priya Nair");
  });

  it("keeps the words of a reply that did not go", async () => {
    const { hooks } = hooksOf({}, { useReplyToUpdate: "No connection" });
    await draw(<UpdatesScreen programs={hooks} />);
    await press("Priya Nair");
    await type(0, "Good week.");
    await press("Send reply");
    expect(words()).toContain("No connection");
    expect(document.querySelector("textarea")?.value).toBe("Good week.");
  });

  it("changes a reply that was sent", async () => {
    const { hooks, made } = hooksOf();
    await draw(<UpdatesScreen programs={hooks} />);
    await press("Ruth Adler");
    await press("Change reply");
    await type(0, "Rest it.");
    await press("Save reply");
    expect(made).toEqual([["useReplyToUpdate", { id: "upd_ruth", reply: "Rest it." }]]);
  });

  it("sends the ready message to someone who missed several, or excuses them, with an Undo", async () => {
    const { hooks, made } = hooksOf();
    await draw(<UpdatesScreen programs={hooks} recordId="upd_missed" />);
    expect(words()).toContain("Missed 2 in a row");
    await press("Excuse all of them");
    await press("Undo");
    await press("Send message");
    const ids = ["upd_missed", "upd_missed_2"];
    expect(made).toEqual([
      ["useExcuseUpdates", { ids, undo: false }],
      ["useExcuseUpdates", { ids, undo: true }],
      ["useMessageAboutUpdates", { id: "upd_missed", words: coachUpdates.missed[0]?.words }],
    ]);
  });

  it("asks a client, with a question changed and one more, and stops asking", async () => {
    const { hooks, made } = hooksOf();
    await draw(<UpdatesScreen programs={hooks} />);
    await press("Questions and days");
    expect(words()).toContain("Every week, Sunday 6:00 pm");
    await press("Priya Nair");
    await press("Add a question");
    // The new one has no words yet: it is not saved so.
    await press("Save");
    expect(made).toEqual([]);
    expect(words()).toContain("Write the question");
    await press("Remove question 5");
    await type(0, "How was training?");
    await press("Save");
    const [name, saved] = made[0] ?? [];
    expect(name).toBe("useSaveUpdateSetUp");
    expect(saved).toMatchObject({ personId: "per_priya", id: "ups_1", every: "week", on: true });
    expect((saved as { questions: { id: string; words: string }[] }).questions[0]).toMatchObject({
      id: "training",
      words: "How was training?",
    });
    expect(words()).toContain("Saved. The next one is due");
    await press("Priya Nair");
    await press("Stop asking");
    expect(made.at(-1)?.[1]).toMatchObject({ on: false });
  });

  it("says why someone under 18 can't be asked", async () => {
    const { hooks } = hooksOf({ useUpdateSetUps: { ...updateSetUps, adult: false, setUps: [] } });
    await draw(<UpdatesScreen programs={hooks} />);
    await press("Questions and days");
    await press("Priya Nair");
    expect(words()).toContain("Weekly updates are for people aged 18 and over.");
    expect(words()).not.toContain("Add a question");
  });

  it("asks everyone on a plan", async () => {
    const { hooks, made } = hooksOf();
    await draw(<UpdatesScreen programs={hooks} />);
    await press("Questions and days");
    await press("Coaching, monthly");
    await press("Start asking");
    expect(made[0]?.[0]).toBe("useSaveUpdatePlan");
    expect(made[0]?.[1]).toMatchObject({ planId: "pln_1", day: "sun", hour: 18, on: true });
  });

  it("says on Today who missed several and has not been written to, and nothing when nobody has", async () => {
    await draw(<UpdatesToday programs={hooksOf().hooks} />);
    expect(words()).toContain("Mia Castellan");
    expect(words()).toContain("2 updates to read");
    const quiet = {
      ...coachUpdates,
      unanswered: 0,
      missed: coachUpdates.missed.map((one) => ({ ...one, messagedOn: "2026-03-01" })),
    };
    await draw(<UpdatesToday programs={hooksOf({ useMissedUpdates: quiet }).hooks} />);
    expect(words()).toBe("");
  });

  it("says where to turn them on while they are off", async () => {
    const off = { ...coachUpdates, on: false, fresh: [], answered: [], missed: [], waiting: [] };
    await draw(<UpdatesScreen programs={hooksOf({ useCoachUpdates: off }).hooks} />);
    expect(words()).toContain("Weekly updates are off");
  });
});
