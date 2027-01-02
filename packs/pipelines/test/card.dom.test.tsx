// The card a board opens (issue 1497), pressed as a person presses it, in a DOM: what its face
// says with Bookings and Forms installed, without them, and for somebody who may not read them;
// that an ending is no step; and that everything else is under Details.
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardSheet } from "../blocks/pipelines-board/card-sheet.tsx";
import {
  askedSaid,
  type BoardStep,
  classSaid,
  movesToWords,
  type PersonAsked,
  type PersonNextClass,
  PIPELINES_WORDS,
  type PipelinesHooks,
  pipelinesWords,
  stepPlace,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const step = (id: string, name: string, type: BoardStep["type"], movesOn: string | null = null) =>
  ({ id, name, type, position: 1, movesOn, quietDays: 0 }) as BoardStep;
const STEPS = [
  step("new", "New", "open"),
  step("contacted", "Contacted", "open"),
  step("booked", "Trial booked", "open", "mov_booked"),
  step("came", "Came to trial", "open", "mov_came"),
  step("joined", "Joined", "won", "mov_joined"),
  step("not_now", "Not now", "lost"),
];
const MOVES = [
  { id: "mov_booked", name: "when they book a trial", key: "trialBooked", signals: [] },
  { id: "mov_came", name: "when they come to their trial class", key: "came", signals: [] },
  { id: "mov_joined", name: "when they join", key: "joined", signals: [] },
] as unknown as Parameters<typeof movesToWords>[1];

const NOW = new Date("2027-01-12T00:00:00.000Z");
const CLASS: PersonNextClass = {
  personId: "per_ella",
  classId: "cls_1",
  title: "Strength",
  startsAt: "2027-01-13T07:00:00.000Z",
  timeZone: "Australia/Sydney",
  coach: "Dana Whitlock",
  room: "Main floor",
  location: null,
  free: true,
};
const ASKED: PersonAsked = {
  personId: "per_ella",
  words: "Do you have a beginners class?",
  via: "site",
  at: "2027-01-10T19:43:00.000Z",
};

describe("where a card is, and what moves it", () => {
  it("counts the steps, and an ending is none of them", () => {
    expect(stepPlace(STEPS, "booked")).toMatchObject({ name: "Trial booked", at: 3, of: 4 });
    expect(stepPlace(STEPS, "booked").next?.name).toBe("Came to trial");
    // After the last step comes the good ending, and after an ending nothing.
    expect(stepPlace(STEPS, "came").next?.name).toBe("Joined");
    expect(stepPlace(STEPS, "joined")).toEqual({ name: "Joined", at: null, of: 4, next: null });
    expect(stepPlace(STEPS, "gone")).toMatchObject({ name: null, at: null, next: null });
  });

  it("says what moves it on only where the board has a rule for it", () => {
    const from = (id: string) => movesToWords(stepPlace(STEPS, id).next, MOVES);
    expect(from("booked")).toBe("Moves to Came to trial when they come to their trial class");
    // Contacted has no rule; an ending has no next; a rule that is gone or not read says nothing.
    expect(from("new")).toBeNull();
    expect(from("not_now")).toBeNull();
    expect(movesToWords(stepPlace(STEPS, "booked").next, [])).toBeNull();
  });
});

describe("a class and a question in words", () => {
  const gym = pipelinesWords({ "pipelines.freeClass": "Trial class" });

  it("says the class in its own time zone, in the product's words", () => {
    expect(classSaid(CLASS, gym, NOW)).toEqual({
      weekday: "Wed",
      date: "13",
      kind: "Trial class, tomorrow",
      what: "6:00 pm · Strength",
      where: "Dana Whitlock · Main floor",
    });
    const paid = { ...CLASS, free: false, location: { id: "loc_2", name: "Harbour" } };
    const week = new Date("2027-01-08T00:00:00.000Z");
    expect(classSaid(paid, gym, week)).toMatchObject({
      kind: "Next class, Wed 13 Jan",
      where: "Dana Whitlock · Main floor · Harbour",
    });
    expect(classSaid(CLASS, PIPELINES_WORDS, new Date(CLASS.startsAt)).kind).toBe(
      "Free first class, today",
    );
  });

  it("says where somebody asked, and no more than is known", () => {
    expect(askedSaid(ASKED, "Ella", NOW)).toMatch(/^Ella asked on the website form, \w{3} /);
    expect(askedSaid(ASKED, "Ella", new Date(ASKED.at as string))).toMatch(
      /^Ella asked on the website form, \d+:43 [ap]m$/,
    );
    expect(askedSaid({ ...ASKED, via: "staff", at: null }, "Ella", NOW)).toBe("Ella asked");
  });
});

const answered = (data: unknown) => ({
  data,
  error: null,
  isPending: false,
  refetch: async () => undefined,
});
const refused = { data: undefined, error: { code: "forbidden" }, isPending: false };
const sending = (mutateAsync: (input: never) => Promise<unknown> = async () => ({})) => ({
  mutateAsync,
  isPending: false,
});

const CARD = {
  id: "crd_1",
  person: {
    id: "per_ella",
    name: "Ella Novak",
    firstName: "Ella",
    mobile: "0400 000 000",
    email: "ella@example.com",
    instagram: "@ella",
  },
  pipelineId: "pip_1",
  stepId: "booked",
  status: "open",
  ownerId: "usr_alex",
  source: "Website",
  note: "Prefers evenings",
  quietDays: 3,
  group: "pipelines.card:crd_1:1",
  createdAt: "2027-01-10T19:43:00.000Z",
  replied: false,
  about: null,
};
const THREAD = {
  person: { id: "per_ella", name: "Ella Novak", firstName: "Ella", number: "0400 000 000" },
  items: [
    {
      id: "txt_1",
      direction: "in",
      body: "See you there",
      status: "received",
      occurredAt: "2027-01-11T00:00:00.000Z",
    },
  ],
  earlierCursor: null,
  writer: null,
};
const coming = {
  id: "fol_1",
  kind: "text",
  words: "How was it?",
  held: true,
  dueAt: "2027-01-14T00:00:00.000Z",
  waitUntil: null,
};

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

type Props = ComponentProps<typeof CardSheet>;
async function open(
  more: Partial<Props> & { card?: object; hooks?: object; thread?: unknown } = {},
) {
  const { card, hooks, thread, ...props } = more;
  const pipelines = {
    useCard: () =>
      answered({
        card: { ...CARD, ...card },
        pipeline: "Enquiries",
        steps: STEPS,
        history: [{ id: "h1", words: "Moved to Trial booked", by: "Alex", at: CARD.createdAt }],
      }),
    useFollowUps: () => answered({ items: [coming] }),
    useMoves: () => answered({ items: MOVES }),
    useOffers: () => answered({ items: [] }),
    useRecordBriefs: () => answered({ items: [] }),
    useMoveCard: () => sending(),
    useUpdateCard: () => sending(),
    useLogContact: () => sending(),
    useSkipFollowUp: () => sending(),
    useStopFollowUps: () => sending(),
    useSendFollowUp: () => sending(),
    useRecordOffers: () => sending(),
    ...hooks,
  } as unknown as PipelinesHooks;
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      <CardSheet
        words={pipelinesWords({ "pipelines.freeClass": "Trial class" })}
        pipelines={pipelines}
        texts={
          {
            useThread: () => thread ?? answered(THREAD),
            useSendText: () => sending(),
          } as never
        }
        links={{ record: (o: string, id: string) => `/x/${o}/${id}`, screen: () => "" } as never}
        cardId="crd_1"
        staff={[{ id: "usr_alex", name: "Alex" }] as never}
        onClose={() => {}}
        onChanged={() => {}}
        onMoved={() => {}}
        {...props}
      />,
    ),
  );
}
const said = () => document.body.textContent ?? "";
const part = (name: string) =>
  document.body.querySelector(`[data-cos="part:pipelines.card.${name}"]`);
const press = async (words: string) => {
  const found = [...document.body.querySelectorAll<HTMLElement>("button, a")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent)?.trim() === words,
  );
  expect(found, words).toBeTruthy();
  await act(async () => found?.click());
};
const bookings = { useNextClasses: () => answered({ items: [CLASS] }) };
const forms = { useLastAsked: () => answered({ items: [ASKED] }) };

describe("the card's face", () => {
  it("says who looks after them, their step, class, question and texts", async () => {
    await open({ bookings, forms } as never);
    expect(said()).toContain("Looked after by Alex");
    expect(part("step")?.textContent).toContain("Trial booked · Step 3 of 4");
    expect(part("nextClass")?.textContent).toContain("6:00 pm · Strength");
    expect(part("nextClass")?.getAttribute("href")).toBe("/x/bookings.class/cls_1");
    expect(part("movesTo")?.textContent).toBe(
      "Moves to Came to trial when they come to their trial class",
    );
    expect(part("asked")?.textContent).toContain("“Do you have a beginners class?”");
    expect(part("texts")?.textContent).toContain("See you there");
    // The rest waits under Details.
    for (const words of ["History", "Coming up", "Last note", "Quiet"]) {
      expect(said()).not.toContain(words);
    }
  });

  it("works with neither pack installed, and says nothing of a class or a question", async () => {
    await open();
    expect(part("step")).toBeTruthy();
    expect(part("nextClass")).toBeNull();
    expect(part("asked")).toBeNull();
    expect(said()).not.toMatch(/class,|asked/);
  });

  it("says nothing of what somebody may not read, and the rest still works", async () => {
    await open({
      bookings: { useNextClasses: () => refused },
      forms: { useLastAsked: () => refused },
      hooks: { useMoves: () => refused },
      thread: refused,
    } as never);
    for (const name of ["nextClass", "asked", "movesTo", "texts"]) expect(part(name)).toBeNull();
    expect(part("step")?.textContent).toContain("Trial booked");
    expect(said()).not.toContain("could not be loaded");
  });

  it("never shows one person another's class or question", async () => {
    await open({
      bookings: { useNextClasses: () => answered({ items: [{ ...CLASS, personId: "per_sam" }] }) },
      forms: { useLastAsked: () => answered({ items: [{ ...ASKED, personId: "per_sam" }] }) },
    } as never);
    expect(part("nextClass")).toBeNull();
    expect(part("asked")).toBeNull();
  });

  it("at an ending says its name, no step number and no move to come", async () => {
    await open({ card: { stepId: "joined", status: "won" } } as never);
    expect(part("step")?.textContent).toContain("Joined");
    expect(part("step")?.textContent).not.toMatch(/Step \d/);
    expect(part("movesTo")).toBeNull();
  });

  it("offers only the ways there are to reach them, and writes down a call", async () => {
    const log = vi.fn(async () => ({}));
    await open({
      card: { person: { ...CARD.person, email: null } },
      hooks: { useLogContact: () => sending(log) },
    } as never);
    expect(part("reach")?.textContent).toBe("CallNoteDetails");
    expect(part("reach")?.querySelector("a")?.getAttribute("href")).toBe("tel:0400000000");
    await press("Call");
    expect(log).not.toHaveBeenCalled();
    await press("Log a call");
    expect(log).toHaveBeenCalledWith({ cardId: "crd_1", kind: "call" });
    expect(document.body.querySelector('[role="status"]')?.textContent).toBe("Call logged");
  });

  it("cuts a long question short until it is asked for", async () => {
    const words = "I have a sore knee. ".repeat(20).trim();
    await open({
      forms: { useLastAsked: () => answered({ items: [{ ...ASKED, words }] }) },
    } as never);
    expect(part("asked")?.querySelector("blockquote")?.className).toContain("line-clamp");
    await press("Show all");
    expect(part("asked")?.querySelector("blockquote")?.className).not.toContain("line-clamp");
  });
});

describe("the card's details", () => {
  it("holds everything else the card did, and goes back to the card", async () => {
    const skip = vi.fn(async () => ({}));
    const stop = vi.fn(async () => ({}));
    const send = vi.fn(async () => ({}));
    await open({
      hooks: {
        useSkipFollowUp: () => sending(skip),
        useStopFollowUps: () => sending(stop),
        useSendFollowUp: () => sending(send),
      },
    } as never);
    await press("Details");
    for (const words of [
      "Website · added",
      "Quiet 3 days",
      "0400 000 000",
      "ella@example.com",
      "@ella",
      "Log a message",
      "Looked after by",
      "Prefers evenings",
      "How was it?",
      "Moved to Trial booked",
      "Open Ella's page",
    ]) {
      expect(said(), words).toContain(words);
    }
    expect(part("texts")).toBeNull();
    await press("Send");
    expect(send).toHaveBeenCalledWith({ id: "fol_1" });
    await press("Skip");
    expect(skip).toHaveBeenCalledWith({ id: "fol_1" });
    await press("Stop follow-ups");
    expect(stop).toHaveBeenCalledWith({ group: CARD.group });
    await press("Back to the card");
    expect(part("texts")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Details");
  });

  it("Note opens it at the note", async () => {
    await open();
    await press("Note");
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
  });
});
