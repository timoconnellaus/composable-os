// @vitest-environment happy-dom
// A member's weekly updates on the Training tab (programs-native-updates, stage 176), as they press
// them: one question a screen, sent once, the coach's reply read, and help always in reach.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownBank, ownTraining } from "../../../apps/screens/previews/data/own-workouts.ts";
import { listRead, progress, today } from "../../../apps/screens/previews/data/programs.ts";
import {
  noUpdates,
  updateSent,
  updatesMine,
  updateToSend,
} from "../../../apps/screens/previews/data/updates.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";
import { TrainingTab } from "../blocks/programs-native-training/training-tab.tsx";
import {
  createProgramsHooks,
  PROGRAMS_HOOKS_CALL,
  type ProgramsOperations,
  type UpdatesMine,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T09:30:00Z") });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  el.remove();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function press(words: string) {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) =>
      `${node.textContent ?? ""} ${node.getAttribute("data-label") ?? ""}`.includes(words),
    )
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
async function type(words: string) {
  const label = el.querySelector("rn-input")?.getAttribute("data-label") ?? "";
  const write = inputs.get(label);
  if (!write) throw new Error(`no field: ${el.textContent}`);
  await act(async () => write(words));
}
const said = () => el.textContent ?? "";

const sent = vi.fn();
async function open(mine: UpdatesMine, answers: Answers<ProgramsOperations> = {}) {
  sent.mockReset();
  const programs = createProgramsHooks(
    react,
    fakeClient<ProgramsOperations>(PROGRAMS_HOOKS_CALL, {
      "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
      "x.programs.today": today,
      "x.programs.ownTraining": ownTraining,
      "x.programs.ownBank": ownBank,
      "x.programs.startsMine": { today: "2026-03-02", waiting: [], later: [] },
      "x.programs.progress": progress,
      "x.programs.updatesMine": mine,
      "x.programs.updateSend": (input) => {
        sent(input);
        return { sent: true, late: false, coach: "Tess Walker" };
      },
      "my.list": listRead,
      ...answers,
    }),
  );
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrainingTab programs={programs} />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

describe("a member's weekly updates", () => {
  it("answers one question a screen, may skip, and sends it once from the last", async () => {
    await open(updatesMine);
    expect(said()).toContain("For Tess · due today, 6:00 pm");
    await press("Weekly update");
    expect(said()).toContain("Question 1 of 4");
    // Nothing on the first screens but the question; help is on the last.
    expect(said()).not.toContain("If you’re not OK");
    await press("4");
    expect(said()).toContain("How did you sleep?");
    await press("Skip");
    await type("Left knee");
    await press("Next");
    expect(said()).toContain("What do you need from me?");
    expect(said()).toContain("If you’re not OK, talk to someone now");
    expect(said()).toContain("Call Lifeline, 13 11 14");
    await press("Send to Tess");
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent).toHaveBeenCalledWith({
      id: updateToSend.id,
      answers: [
        { id: "training", number: 4 },
        { id: "sore", text: "Left knee" },
      ],
    });
    expect(said()).not.toContain("Question");
  });

  it("goes back a question with the answers kept, and keeps them after leaving", async () => {
    await open(updatesMine);
    await press("Weekly update");
    await press("2");
    await press("Back to Question 1");
    expect(el.querySelector('[data-role="radio"][data-checked="true"]')?.textContent).toBe("2");
    await press("Training");
    await press("Weekly update");
    expect(el.querySelector('[data-role="radio"][data-checked="true"]')?.textContent).toBe("2");
  });

  it("a last question answered with a press waits for Send, and a number must be one", async () => {
    await open({
      ...updatesMine,
      toSend: [
        {
          ...updateToSend,
          questions: [
            { id: "weight", kind: "body", words: "Your weight?", unit: "kg" },
            { id: "more", kind: "yesno", words: "Ready for more?" },
          ],
        },
      ],
    });
    await press("Weekly update");
    await type("heavy");
    await press("Next");
    expect(said()).toContain("Type a number");
    await type("71,5");
    await press("Next");
    await press("Yes");
    expect(sent).not.toHaveBeenCalled();
    await press("Send to Tess");
    expect(sent.mock.calls[0]?.[0].answers).toEqual([
      { id: "weight", number: 71.5 },
      { id: "more", yes: true },
    ]);
  });

  it("reads the coach's reply under what was answered, from Training and from the list", async () => {
    await open({ ...updatesMine, toSend: [] });
    await press("Tess replied");
    expect(said()).toContain("4 of 5");
    expect(said()).toContain("Left empty");
    expect(said()).toContain("step-ups");
    await press("Training");
    await press("Your updates");
    await press("Weekly update");
    expect(said()).toContain("step-ups");
    await press("Your updates");
    expect(said()).toContain("Tess replied");
  });

  it("says a late one was due, what the coach wrote, and asks before a new coach reads more", async () => {
    await open({
      ...updatesMine,
      toSend: [{ ...updateToSend, day: "2026-03-01", state: "missed" }],
      sent: [updateSent],
      messages: [
        {
          id: "m1",
          coach: "Tess Walker",
          words: "All good? Send one when you can.",
          at: "2026-03-02T01:00:00Z",
        },
      ],
      earlier: { coachId: "usr_kai", coach: "Kai Mercer", count: 3 },
    });
    expect(said()).toContain("was due yesterday, 6:00 pm");
    expect(said()).toContain("Tess: All good? Send one when you can.");
    await press("Your updates");
    expect(said()).toContain("Show Kai your earlier updates?");
    await press("Show them");
    expect(said()).toContain("Kai can read them now");
  });

  it("shows nothing to a member nobody asks", async () => {
    await open(noUpdates);
    expect(said()).not.toContain("pdate");
  });
});
