// @vitest-environment happy-dom
// Challenges on the screens (stage 184), pressed as a person presses them: the card on Home, one
// press to join, off the board at once, and for staff a new one, giving the prize after looking and
// letting somebody in whom the host said no to.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Text } from "../../../blocks/native-base/text.tsx";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";
import { ChallengesScreen } from "../blocks/community-challenges/challenges-screen.tsx";
import { ChallengePageScreen } from "../blocks/community-native-challenges/challenge-page.tsx";
import { ChallengesList } from "../blocks/community-native-challenges/challenges-card.tsx";
import type {
  Challenge,
  ChallengeList,
  ChallengePage,
  ChallengePeople,
  CommunityHooks,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// happy-dom has none of these, and the web's menus and selects ask for them.
HTMLElement.prototype.scrollIntoView ??= () => {};
HTMLElement.prototype.hasPointerCapture ??= () => false;

let root: Root;
beforeEach(() => {
  const el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  inputs.clear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});
const draw = (node: ReactNode) => act(async () => root.render(node));
const words = () => document.body.textContent ?? "";
const named = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("rn-pressable, button, [role=menuitem]")].find(
    (one) =>
      (one.dataset.label ?? one.getAttribute("aria-label") ?? one.textContent)?.trim() === name,
  );
async function press(name: string) {
  const target = named(name);
  expect(target, `"${name}" to press, in: ${words()}`).toBeTruthy();
  await act(async () => {
    // A menu opens on the pointer going down, a button on the click.
    target?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    target?.click();
    await new Promise((done) => setTimeout(done, 0));
  });
}
async function fill(label: string, value: string) {
  const box = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  expect(box, label).toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, value);
    box?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** The pack's hooks over plain answers: each call is kept, and may be refused once or always. */
function hooksOf(answers: Record<string, unknown>, refuse: Record<string, unknown[]> = {}) {
  const made: [string, unknown][] = [];
  const read = vi.fn();
  const hooks = new Proxy(
    {},
    {
      get: (_t, name: string) => () => ({
        data: answers[name],
        isPending: false,
        error: null,
        refetch: read,
        mutateAsync: async (input: unknown) => {
          made.push([name, input]);
          const no = refuse[name]?.shift();
          if (no) throw no;
          return answers[name] ?? {};
        },
      }),
    },
  ) as CommunityHooks;
  return { hooks, made, read };
}

const spring: Challenge = {
  id: "chl_1",
  name: "20 classes in 8 weeks",
  about: null,
  picture: null,
  counts: "classes",
  unit: null,
  target: 20,
  from: "2026-01-18",
  until: "2026-03-14",
  joinUntil: "2026-03-14",
  board: true,
  bands: false,
  prize: "product",
  prizeCredit: null,
  prizeText: "a mug",
  shoutOut: false,
  state: "open",
  people: 61,
  value: 5,
  counted: true,
  started: true,
  over: false,
  daysLeft: 13,
  price: 0,
  currency: "GBP",
  made: false,
};
const page = (challenge: Partial<Challenge> = {}, more: Partial<ChallengePage> = {}) =>
  ({
    challenge: { ...spring, ...challenge },
    classes: [],
    test: null,
    program: false,
    group: null,
    chat: null,
    last: [],
    logs: [],
    boardOf: null,
    zone: "Europe/London",
    today: "2026-03-02",
    ...more,
  }) satisfies ChallengePage;

describe("the member's app", () => {
  it("one card on Home: how far along someone is, or how many are in", async () => {
    const open = vi.fn();
    await draw(
      <ChallengesList
        challenges={[
          { ...spring, state: "in", value: 14 },
          { ...spring, id: "chl_2", name: "Visits" },
        ]}
        onOpen={open}
      />,
    );
    expect(words()).toContain("14 of 20 classes · 13 days left");
    expect(words()).toContain("61 people are in");
  });

  const screen = (hooks: CommunityHooks) => (
    <ChallengePageScreen community={hooks} id="chl_1" back="Home" onBack={() => {}} />
  );

  it("joins with one press, and shows what they did before joining first", async () => {
    const { hooks, made } = hooksOf({
      useChallenge: page(),
      useJoinChallenge: { result: "joined" },
    });
    await draw(screen(hooks));
    expect(words()).toContain("5 classes");
    expect(words()).toContain("Free");
    await press("Join");
    expect(made).toEqual([["useJoinChallenge", { challengeId: "chl_1", price: 0 }]]);
  });

  it("says why when the host says no", async () => {
    const { hooks } = hooksOf({
      useChallenge: page(),
      useJoinChallenge: { result: "refused", reason: "closed", message: "Joining is over." },
    });
    await draw(screen(hooks));
    await press("Join");
    expect(words()).toContain("Joining is over.");
  });

  it("is joined at the desk when it costs something and the app takes no cards", async () => {
    await draw(screen(hooksOf({ useChallenge: page({ price: 25 }) }).hooks));
    expect(named("Join")).toBeUndefined();
    expect(words()).toContain("£25.00");
  });

  it("takes someone off the board and reads it again, so it never says so before it is", async () => {
    const boardOf = {
      rows: [{ name: "Priya N", picture: null, you: true, place: 1, value: 14, band: null }],
      count: 1,
      you: true,
    };
    const { hooks, made, read } = hooksOf({ useChallenge: page({ state: "in" }, { boardOf }) });
    await draw(screen(hooks));
    expect(words()).toContain("On the board as Priya N");
    await press("Show me on the board. On the board as Priya N");
    expect(made).toEqual([["useShowMe", { onChallengeBoards: false }]]);
    expect(read).toHaveBeenCalled();
  });

  it("opens its group's chat, where there is one", async () => {
    const answer = page({ state: "in" }, { group: "Spring", chat: { id: "grp_1", unread: 2 } });
    const { hooks } = hooksOf({ useChallenge: answer });
    await draw(
      <ChallengePageScreen
        community={hooks}
        id="chl_1"
        back="Home"
        onBack={() => {}}
        chat={({ id, back }) => <Text>{`The chat ${id}, back to ${back}`}</Text>}
      />,
    );
    await press("Spring, 2 new, Chat with everyone in it");
    expect(words()).toContain("The chat grp_1, back to 20 classes in 8 weeks");
  });

  it("shows what staff changed and why, whatever the challenge counts", async () => {
    const log = { id: "log_1", amount: -2, date: "2026-03-01", note: "Added twice", yours: false };
    for (const challenge of [{}, { counts: "log", unit: "km" }] as const) {
      const answer = page({ state: "in", ...challenge }, { logs: [log] });
      await draw(screen(hooksOf({ useChallenge: answer }).hooks));
      expect(words()).toContain("Put right by your");
      expect(words()).toContain("taken off · Sun 1 Mar");
      expect(words()).toContain("Added twice");
      expect(words()).not.toContain("What you added");
    }
  });

  it("asks before someone leaves", async () => {
    const { hooks, made } = hooksOf({ useChallenge: page({ state: "in" }) });
    await draw(screen(hooks));
    await press("Leave this challenge");
    expect(made).toEqual([]);
  });
});

const {
  state: _s,
  value: _v,
  counted: _c,
  started: _t,
  over: _o,
  daysLeft: _d,
  price: _p,
  currency: _u,
  made: _m,
  ...facts
} = spring;
const list: ChallengeList = {
  challenges: [{ ...facts, phase: "on", people: 2 }],
  ways: ["classes", "visits", "log"],
  currency: "GBP",
  today: "2026-03-02",
};
const person = (n: number, name: string, value: number) => ({
  entryId: `ent_${n}`,
  personId: `per_${n}`,
  name,
  paying: false,
  value,
  last: "2026-03-01T18:00:00Z",
  made: value >= 20,
  prizeAt: null,
  paid: null,
  shoutOut: false,
});
const people: ChallengePeople = {
  challenge: { ...facts, phase: "on", people: 2 },
  setUp: {
    price: null,
    otherPrice: null,
    classTypes: [],
    test: null,
    program: null,
    agesFrom: null,
    agesTo: null,
    agesIn: null,
    whoCan: [],
    whoAway: null,
    whoPostcodes: null,
    whoProofs: [],
    whoPlans: [],
  },
  group: null,
  shoutOut: { words: null, postedAt: null },
  people: [person(1, "Ana Rossi", 21), person(2, "Priya Nair", 14)],
  fixed: true,
};
const answers = {
  useChallengeList: list,
  useChallengePeople: people,
  useSaveChallenge: { id: "chl_9", onHome: true },
  usePeople: { items: [{ id: "per_9", name: "Leo Nair", email: null }] },
  useGivePrizes: { given: 1, waiting: 0, not: [] },
};

async function nameIt(value: string) {
  const name = document.querySelector<HTMLInputElement>("input[maxlength='80']");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(name, value);
    name?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("the staff's screen", () => {
  it("offers a chat once it has a group, and saves none without one", async () => {
    const { hooks, made } = hooksOf(answers);
    await draw(<ChallengesScreen community={hooks} recordId="new" />);
    expect(words()).not.toContain("They can chat in it");
    await nameIt("Spring");
    await press("A group for it");
    await press("They can chat in it");
    await press("Save draft");
    expect(made[0]?.[1]).toMatchObject({ group: true, chat: true });
  });

  it("puts a new one on Home, and says first what is missing", async () => {
    const { hooks, made } = hooksOf(answers);
    await draw(<ChallengesScreen community={hooks} recordId="new" />);
    await press("Put it on Home");
    expect(made).toEqual([]);
    expect(words()).toContain("Add a name");
    await nameIt("Spring");
    await fill("How many", "30");
    expect(words()).toContain("30 classes by");
    await press("Put it on Home");
    expect(made).toHaveLength(1);
    expect(made[0]?.[1]).toMatchObject({ name: "Spring", target: 30, onHome: true });
  });

  it("offers Give only to someone who made it, and says what came of it", async () => {
    const { hooks, made } = hooksOf(answers);
    await draw(<ChallengesScreen community={hooks} recordId="chl_1" />);
    expect(named("Give it to Priya Nair")).toBeUndefined();
    await press("Give it to Ana Rossi");
    expect(made).toEqual([["useGivePrizes", { challengeId: "chl_1", entryIds: ["ent_1"] }]]);
    expect(words()).toContain("Given to 1 person.");
  });

  it("gives a prize to many some at a time, and says how many got it when one lot fails", async () => {
    const many = Array.from({ length: 45 }, (_, i) => person(i + 1, `Person ${i + 1}`, 21));
    const run = async (refuse: unknown[]) => {
      const { hooks, made } = hooksOf(
        {
          ...answers,
          useChallengePeople: { ...people, people: many },
          useGivePrizes: { given: 20, waiting: 0, not: [] },
        },
        { useGivePrizes: refuse },
      );
      await draw(<ChallengesScreen key={refuse.length} community={hooks} recordId="chl_1" />);
      await press("Give to all 45");
      const yes = [...document.querySelectorAll<HTMLElement>("[role=alertdialog] button")].find(
        (one) => one.textContent === "Give",
      );
      await act(async () => {
        yes?.click();
        await new Promise((done) => setTimeout(done, 0));
      });
      return made.map(([, input]) => (input as { entryIds: string[] }).entryIds.length);
    };
    expect(await run([])).toEqual([20, 20, 5]);
    expect(await run([null, new Error("Try again in a minute")])).toEqual([20, 20]);
    expect(words()).toContain("Given to 20 people. Try again in a minute");
  });

  it("keeps which classes count, and offers no calling off, once it is too late", async () => {
    const over = {
      ...people,
      challenge: { ...people.challenge, phase: "over" as const },
      setUp: { ...people.setUp, classTypes: ["ct_1"] },
    };
    const { hooks } = hooksOf({
      ...answers,
      useChallengePeople: over,
      useChoices: { items: [{ id: "ct_1", values: { name: "Reformer" } }] },
    });
    await draw(<ChallengesScreen community={hooks} recordId="chl_1" />);
    await press("More");
    expect(named("Call it off")).toBeUndefined();
    await press("Edit");
    expect((named("Reformer") as HTMLButtonElement).disabled).toBe(true);
  });

  it("puts a count right only with why", async () => {
    const { hooks, made } = hooksOf(answers);
    await draw(<ChallengesScreen community={hooks} recordId="chl_1" />);
    await press("More for Priya Nair");
    await press("Put the count right");
    await press("Save");
    expect(made).toEqual([]);
    expect(words()).toContain("Say why. They read it.");
  });

  it("asks before it takes someone out", async () => {
    const { hooks, made } = hooksOf(answers);
    await draw(<ChallengesScreen community={hooks} recordId="chl_1" />);
    await press("More for Priya Nair");
    await press("Take them out");
    expect(made).toEqual([]);
    expect(words()).toContain("Take Priya Nair out?");
    const yes = [...document.querySelectorAll<HTMLElement>("[role=alertdialog] button")].find(
      (one) => one.textContent === "Take them out",
    );
    await act(async () => yes?.click());
    expect(made).toEqual([["useTakeOutOfChallenge", { entryId: "ent_2" }]]);
  });
});
