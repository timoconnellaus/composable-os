// The Pipelines forms under the one rule for a form's fields (ADR 1317), pressed as a person
// presses them, in a DOM (happy-dom under Node; test/vitest.dom.config.ts): the button is never
// held back for a missing field, a missed field says what it needs under itself, and nothing is
// sent until every required field is filled.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PipelinesBoard } from "../blocks/pipelines-board/board.tsx";
import { CardSheet } from "../blocks/pipelines-board/card-sheet.tsx";
import { EnquirySheet } from "../blocks/pipelines-board/enquiry-sheet.tsx";
import { FollowUpsLog } from "../blocks/pipelines-setup/follow-ups-log.tsx";
import { draftOf, PipelineEdit, templateDraft } from "../blocks/pipelines-setup/pipeline-edit.tsx";
import { Sources } from "../blocks/pipelines-setup/sources.tsx";
import {
  type BoardCard,
  briefWords,
  type FollowUpPlan,
  nextWords,
  PIPELINES_WORDS,
  type PipelinesHooks,
  paidWords,
  pipelinesWords,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answered = (data: unknown) => ({
  data,
  error: null,
  isPending: false,
  refetch: async () => undefined,
});
const sending = (mutateAsync: (input: never) => Promise<unknown>) => ({
  mutate() {},
  mutateAsync,
  data: undefined,
  isPending: false,
  error: null,
});

function hooks(send: (input: never) => Promise<unknown>) {
  return {
    useSources: () => answered({ items: [{ id: "src_walk", name: "Walk-in", how: "staff" }] }),
    usePipelines: () => answered({ items: [] }),
    useSaveSource: () => sending(send),
    useAddCard: () => sending(send),
    useRecordOffers: () => sending(async () => ({})),
  } as unknown as PipelinesHooks;
}

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
}

const button = (words: string, last = false) => {
  const found = [...document.body.querySelectorAll("button")].filter(
    (b) => b.textContent?.trim() === words,
  );
  return last ? found.at(-1) : found[0];
};
async function press(element: Element | null | undefined) {
  expect(element, "the button").toBeTruthy();
  await act(async () => {
    (element as HTMLElement).click();
  });
}
/** Type into a field the way a person does: the value, then the event React listens to. */
async function type(input: Element | null | undefined, value: string) {
  expect(input, "the field").toBeTruthy();
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const field = (label: string) => {
  const found = [...document.body.querySelectorAll("label")].find(
    (l) => l.textContent?.replace(/\s+/g, " ").trim() === label,
  );
  return found?.closest('[data-slot="field"]') ?? null;
};
const said = () => document.body.textContent ?? "";

describe("adding a source", () => {
  it("asks for the name under the field and saves nothing until it is given", async () => {
    const save = vi.fn(async () => ({}));
    await mount(<Sources pipelines={hooks(save)} />);
    await press(button("Add source"));
    const add = button("Add source", true);
    expect(add?.hasAttribute("disabled")).toBe(false);

    await press(add);
    expect(save).not.toHaveBeenCalled();
    expect(field("Name")?.textContent).toContain("Add a name");

    await type(field("Name")?.querySelector("input"), "Open day");
    await press(button("Add source", true));
    expect(save).toHaveBeenCalledWith({ name: "Open day" });
  });
});

describe("adding an enquiry", () => {
  const sheet = (add: (input: never) => Promise<unknown>) => (
    <EnquirySheet
      words={PIPELINES_WORDS}
      pipelines={hooks(add)}
      pipelineId="rec_pipeline"
      firstStep="New"
      onClose={() => {}}
      onAdded={() => {}}
    />
  );

  it("marks only the optional fields", async () => {
    await mount(sheet(async () => ({})));
    expect(field("First name")).toBeTruthy();
    expect(field("Last name (optional)")).toBeTruthy();
    expect(field("Email (optional)")).toBeTruthy();
    expect(field("Source")).toBeTruthy();
    expect(said()).not.toContain("required");
  });

  it("says what each missed field needs and adds no card", async () => {
    const add = vi.fn(async () => ({}));
    await mount(sheet(add));
    const submit = button("Add to New");
    expect(submit?.hasAttribute("disabled")).toBe(false);

    await press(submit);
    expect(add).not.toHaveBeenCalled();
    expect(field("First name")?.textContent).toContain("Add a first name");
    expect(field("Mobile")?.textContent).toContain("Add one way to reach them");
    expect(field("Source")?.textContent).toContain("Choose where they came from");
  });

  it("takes an email as the one way to reach them", async () => {
    const add = vi.fn(async () => ({}));
    await mount(sheet(add));
    await press(button("Add to New"));
    await type(field("Email (optional)")?.querySelector("input"), "aroha@example.com");
    expect(field("Mobile")?.textContent).not.toContain("Add one way to reach them");
    // The source is still missing, so nothing is added yet.
    await press(button("Add to New"));
    expect(add).not.toHaveBeenCalled();
  });
});

/** A trade's own words over the pack's, as its product gives them. */
const TRADE = pipelinesWords({
  "pipelines.person": "customer",
  "pipelines.people": "customers",
  "pipelines.offers": "marketing",
  "pipelines.yes": "Yes",
  "pipelines.no": "No",
});

const QUOTES = {
  id: "pip_quotes",
  name: "Quotes",
  newCardsGoTo: null,
  oneCardFor: "record" as const,
  steps: [
    { id: "stp_sent", name: "Quote sent", type: "open", position: 1, movesOn: null, quietDays: 3 },
    { id: "stp_up", name: "Followed up", type: "open", position: 2, movesOn: null, quietDays: 5 },
    {
      id: "stp_ask",
      name: "Wants changes",
      type: "open",
      position: 3,
      movesOn: null,
      quietDays: 0,
    },
    { id: "stp_yes", name: "Accepted", type: "won", position: 101, movesOn: null, quietDays: 0 },
    { id: "stp_no", name: "Declined", type: "lost", position: 102, movesOn: null, quietDays: 0 },
  ] as const,
};
const PIPELINE = { ...QUOTES, steps: QUOTES.steps.map((s) => ({ ...s })) };

const CARD: BoardCard = {
  id: "crd_1",
  person: {
    id: "per_1",
    name: "Ruby Chen",
    firstName: "Ruby",
    mobile: "0400 000 000",
    email: null,
    instagram: null,
  },
  pipelineId: "pip_quotes",
  stepId: "stp_sent",
  status: "open",
  ownerId: null,
  sourceId: null,
  source: null,
  note: null,
  stepSince: "2026-03-01T09:00:00.000Z",
  movedBy: "itself",
  movedWhy: "Quote sent",
  lastContactAt: null,
  group: "pipelines.card:crd_1:1",
  createdAt: "2026-03-01T09:00:00.000Z",
  next: null,
  replied: false,
  quietDays: null,
  about: { object: "quote", id: "quo_1" },
};
const BRIEF = {
  object: "quote",
  id: "quo_1",
  label: "Quote",
  title: null,
  state: { value: "sent", label: "Sent" },
  total: 89000,
  currency: "AUD",
  tax: "GST",
  sentAt: "2026-03-01T09:00:00.000Z",
  acceptedAt: null,
  validUntil: "2026-03-15",
  dueOn: null,
  about: {
    object: "jobs.job",
    id: "job_1",
    label: "Job",
    title: "Replace hot water system",
    state: { value: "s1", label: "Quote sent" },
    number: "J-1884",
    next: {
      label: "Visit",
      startsAt: "2026-03-08T21:00:00.000Z",
      zone: "Australia/Sydney",
      who: ["Dale Nguyen"],
    },
    as: null,
    paid: null,
  },
  number: null,
  next: null,
};

describe("a board with a card for each quote", () => {
  const board = {
    useBoard: () =>
      answered({
        pipelines: [{ id: "pip_quotes", name: "Quotes" }],
        pipeline: PIPELINE,
        cards: [CARD],
        openCard: null,
        more: false,
        now: "2026-03-03T09:00:00.000Z",
      }),
    useStaff: () => answered({ items: [] }),
    useMoveCard: () => sending(async () => ({})),
    useRecordBriefs: (records: unknown[]) => answered({ items: records.length ? [BRIEF] : [] }),
  } as unknown as PipelinesHooks;

  it("says what the job is and what the quote comes to, and adds no card by hand", async () => {
    await mount(<PipelinesBoard pipelines={board} texts={{} as never} />);
    expect(said()).toContain("Replace hot water system");
    expect(said()).toContain("$890.00 · 2 days");
    expect(button("New enquiry")).toBeUndefined();
  });

  it("opens the job from the card", async () => {
    const card = {
      ...board,
      useCard: () =>
        answered({ card: CARD, pipeline: "Quotes", steps: PIPELINE.steps, history: [] }),
      useFollowUps: () => answered({ items: [], more: false }),
      useOffers: () => answered({ items: [] }),
      useUpdateCard: () => sending(async () => ({})),
      useLogContact: () => sending(async () => ({})),
      useSkipFollowUp: () => sending(async () => ({})),
      useStopFollowUps: () => sending(async () => ({})),
      useSendFollowUp: () => sending(async () => ({})),
      useRecordOffers: () => sending(async () => ({})),
      useMoves: () => answered({ items: [] }),
    } as unknown as PipelinesHooks;
    await mount(
      <CardSheet
        words={TRADE}
        pipelines={card}
        texts={
          {
            useThread: () => ({ ...answered(undefined), error: { code: "forbidden" } }),
          } as never
        }
        links={{ record: (o: string, id: string) => `/x/${o}/${id}`, screen: () => "" } as never}
        cardId="crd_1"
        staff={[]}
        onClose={() => {}}
        onChanged={() => {}}
        onMoved={() => {}}
      />,
    );
    expect(said()).toContain("Quote $890.00 including GST · sent");
    expect(said()).toContain("Job J-1884");
    expect(said()).toContain("Visit Mon 9 Mar, 8:00 am · Dale Nguyen");
    const open = [...document.body.querySelectorAll("a")].find((a) => a.textContent === "Open job");
    expect(open?.getAttribute("href")).toBe("/x/jobs.job/job_1");
    await press(button("Details"));
    expect(said()).toContain("Nothing coming up");
    expect(said()).toContain("Marketing");
    await press(button("Record answer"));
    expect(button("Yes")).toBeTruthy();
    expect(button("No")).toBeTruthy();
  });
});

describe("a follow-up's words and a reply on the board", () => {
  const item = {
    id: "fup_1",
    kind: "text",
    words: "Hi {first name}, thanks for getting in touch with {business name}.",
    personId: "per_1",
    personName: "Ruby Chen",
    firstName: "Ruby",
    label: "New",
    about: "Quotes",
    dueAt: "2026-03-04T09:00:00.000Z",
    waitUntil: null,
    status: "due",
    held: false,
    reason: null,
  };
  const pipelines = (card: Partial<BoardCard>) =>
    ({
      useBoard: () =>
        answered({
          pipelines: [{ id: "pip_quotes", name: "Quotes" }],
          pipeline: PIPELINE,
          cards: [{ ...CARD, ...card }],
          openCard: null,
          more: false,
          now: "2026-03-03T09:00:00.000Z",
        }),
      useStaff: () => answered({ items: [] }),
      useRecordBriefs: () => answered({ items: [] }),
      useCard: () =>
        answered({ card: CARD, pipeline: "Quotes", steps: PIPELINE.steps, history: [] }),
      useFollowUps: () => answered({ items: [item], more: false }),
      useOffers: () => answered({ items: [] }),
      useMoveCard: () => sending(async () => ({})),
      useUpdateCard: () => sending(async () => ({})),
      useLogContact: () => sending(async () => ({})),
      useSkipFollowUp: () => sending(async () => ({})),
      useStopFollowUps: () => sending(async () => ({})),
      useSendFollowUp: () => sending(async () => ({})),
      useRecordOffers: () => sending(async () => ({})),
      useMoves: () => answered({ items: [] }),
    }) as unknown as PipelinesHooks;

  it("puts the person's first name in what is coming up, on the card and in the list", async () => {
    await mount(
      <CardSheet
        words={TRADE}
        pipelines={pipelines({})}
        texts={
          {
            useThread: () => ({ ...answered(undefined), error: { code: "forbidden" } }),
          } as never
        }
        cardId="crd_1"
        staff={[]}
        onClose={() => {}}
        onChanged={() => {}}
        onMoved={() => {}}
      />,
    );
    await press(button("Details"));
    expect(said()).toContain("Hi Ruby, thanks for getting in touch");
    expect(said()).not.toContain("{first name}");
    act(() => root?.unmount());
    await mount(<FollowUpsLog pipelines={pipelines({})} />);
    expect(said()).toContain("Hi Ruby, thanks for getting in touch");
    expect(said()).not.toContain("{first name}");
  });

  it("never draws a reply in the colour of an error, and keeps a quiet card in it", async () => {
    const line = (words: string) =>
      [...document.body.querySelectorAll("span")].find((s) => s.textContent === words)?.className;
    await mount(<PipelinesBoard pipelines={pipelines({ replied: true })} texts={{} as never} />);
    expect(line("Replied")).toContain("text-foreground");
    expect(line("Replied")).not.toContain("text-destructive");
    act(() => root?.unmount());
    await mount(
      <PipelinesBoard pipelines={pipelines({ replied: true, quietDays: 5 })} texts={{} as never} />,
    );
    expect(line("Quiet 5 days")).toContain("text-destructive");
  });
});

describe("a card for work that is due again", () => {
  const facts = { object: "jobs.job", id: "job_1", label: "Job", number: "J-1204", next: null };
  const about = {
    ...facts,
    title: "Replace hot water system",
    state: { value: "s9", label: "Paid" },
    as: "Last job",
    paid: { total: 231000, currency: "AUD", at: "2025-12-09T02:00:00.000Z" },
  };
  it("says the last job and what was paid, then the next job's visit", () => {
    const due = { ...BRIEF, label: "Service due", total: null, tax: null, about } as never;
    expect(briefWords(due)).toBe("");
    expect(paidWords(due)).toBe("$2,310.00 · paid Tue 9 Dec 2025");
    expect(nextWords(about)).toBe("");
  });
});

describe("the follow-ups that did not go", () => {
  it("says why in the business's own words", async () => {
    const item = (id: string, reason: string, why: string, from: string | null = null) => ({
      id,
      kind: "text",
      words: "Your yearly service is due",
      personId: id,
      personName: id,
      firstName: id,
      label: "Service due",
      settledAt: null,
      held: false,
      reason,
      why,
      from,
    });
    const log = {
      useFollowUps: () =>
        answered({
          items: [
            item("a", "said_no", "Said no to offers by text", "“Book a plumber” form"),
            item("b", "no_consent", "Not asked about offers by text"),
            item("c", "no_number", "No mobile number"),
          ],
          more: false,
        }),
      useSendFollowUp: () => sending(async () => ({})),
      useSkipFollowUp: () => sending(async () => ({})),
    } as unknown as PipelinesHooks;
    await mount(
      <FollowUpsLog
        pipelines={log}
        words={{ "pipelines.offers": "marketing", "pipelines.person": "customer" }}
      />,
    );
    const tab = [...document.body.querySelectorAll('[role="tab"]')].find(
      (t) => t.textContent === "Not sent",
    );
    await act(async () => {
      tab?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    });
    expect(said()).toContain("Customer");
    expect(said()).toContain("Said no to marketing · “Book a plumber” form");
    expect(said()).toContain("Not asked about marketing");
    expect(said()).toContain("No mobile number");
  });
});

describe("what a card's quote or invoice says", () => {
  const facts = {
    object: "quote",
    id: "quo_1",
    label: "Quote",
    title: "Q-1",
    state: { value: "sent", label: "Sent" },
    total: 89000,
    currency: "AUD",
    tax: "GST",
    sentAt: "2026-12-09T00:00:00Z",
    acceptedAt: null,
    validUntil: "2026-12-23",
    dueOn: null,
    number: null,
    next: null,
    about: null,
  };
  it("says how long it stands while it waits, and what became of it once it is settled", () => {
    expect(briefWords(facts)).toMatch(/^Quote \$890\.00 including GST · sent .+ · valid until .+$/);
    const declined = briefWords({ ...facts, state: { value: "declined", label: "Declined" } });
    expect(declined).toMatch(/ · declined$/);
    expect(declined).not.toContain("valid until");
  });
});

describe("changing a pipeline", () => {
  const plan: FollowUpPlan = {
    key: "pipelines.step:stp_sent",
    stopOnReply: true,
    marketing: false,
    updatedAt: null,
    items: [{ id: "f1", after: 4320, kind: "text", words: "Any questions about the quote?" }],
  };
  function setUp(savePlan = vi.fn(async (_: unknown) => ({}))) {
    const savePipeline = vi.fn(async (input: { steps: { id?: string; name: string }[] }) => ({
      ...PIPELINE,
      steps: [
        ...input.steps.map((s, i) => ({
          id: s.id ?? `stp_new_${i}`,
          name: s.name,
          type: "open" as const,
          position: i + 1,
          movesOn: null,
          quietDays: 0,
        })),
        ...PIPELINE.steps.filter((s) => s.type !== "open"),
      ],
    }));
    const removeStep = vi.fn(async (_: unknown) => ({ removed: true, moved: 1 }));
    const pipelines = {
      useStaff: () => answered({ items: [] }),
      useMoves: () =>
        answered({
          items: [
            { id: "mov_due", key: null, name: "when a service is due", signals: ["work.due"] },
          ],
        }),
      useSignals: () =>
        answered({
          items: [
            {
              id: "work.due",
              label: "Service due",
              description: null,
              pack: "work",
              blanks: [{ key: "type of service", group: "The service due" }],
            },
          ],
        }),
      useSavePipeline: () => sending(savePipeline as never),
      useRemoveStep: () => sending(removeStep as never),
      useSaveFollowUpPlan: () => sending(savePlan as never),
      useFollowUpPlan: (key: string | null) =>
        key === "pipelines.step:stp_sent" || key === "pipelines.step:stp_ask"
          ? answered(plan)
          : answered({ ...plan, items: [] }),
      useFollowUpPreview: () => answered(undefined),
    } as unknown as PipelinesHooks;
    return { pipelines, savePipeline, removeStep, savePlan };
  }
  const edit = (pipelines: PipelinesHooks, draft = draftOf(PIPELINE), onSaved = () => {}) => (
    <PipelineEdit
      pipelines={pipelines}
      texts={{} as never}
      words={TRADE}
      draft={draft}
      taken={[]}
      onSteps={{ stp_ask: 1 }}
      onBack={() => {}}
      onSaved={onSaved}
    />
  );
  const tab = async (name: string) => {
    const found = [...document.body.querySelectorAll('[role="tab"]')].find(
      (t) => t.textContent === name,
    );
    await act(async () => {
      found?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    });
  };
  const labelled = (label: string) => document.body.querySelector(`[aria-label="${label}"]`);

  it("asks where a step's cards go before it is taken out, and moves them with the save", async () => {
    const { pipelines, removeStep, savePipeline } = setUp();
    await mount(edit(pipelines));
    await press(labelled("Remove Wants changes"));
    expect(said()).toContain("Remove Wants changes?");
    expect(said()).toContain("1 card is on this step. Its 1 follow-up will stop.");
    await press(button("Remove step"));
    expect(removeStep).not.toHaveBeenCalled();
    await press(button("Save pipeline"));
    expect(removeStep).toHaveBeenCalledWith({ stepId: "stp_ask", moveCardsTo: "stp_sent" });
    expect(savePipeline.mock.calls[0]?.[0].steps.map((s) => s.name)).toEqual([
      "Quote sent",
      "Followed up",
    ]);
  });

  it("takes out a step with no cards at once", async () => {
    const { pipelines, removeStep } = setUp();
    await mount(edit(pipelines));
    await press(labelled("Remove Followed up"));
    expect(said()).not.toContain("Remove Followed up?");
    await press(button("Save pipeline"));
    expect(removeStep).toHaveBeenCalledWith({ stepId: "stp_up" });
  });

  it("holds a changed follow-up until the pipeline is saved, with the steps", async () => {
    const { pipelines, savePlan, savePipeline } = setUp();
    await mount(edit(pipelines));
    await tab("Follow-ups");
    expect(said()).toContain("Goes to every customer on this step");
    await press(labelled("Stop when the customer replies"));
    expect(savePlan).not.toHaveBeenCalled();
    expect(said()).toContain("Not saved");
    await press(button("Save pipeline"));
    expect(savePipeline).toHaveBeenCalledTimes(1);
    expect(savePlan).toHaveBeenCalledWith({
      key: "pipelines.step:stp_sent",
      items: plan.items,
      stopOnReply: false,
      marketing: false,
    });
    expect(said()).toContain("Saved");
  });

  for (const [step, movesOn] of [
    ["offers what the record that brings cards to a step can put in its text", "mov_due"],
    ["offers no other record's details on a step nothing brings cards to", null],
  ] as const) {
    it(step, async () => {
      const { pipelines } = setUp();
      const steps = PIPELINE.steps.map((s, i) => (i === 0 ? { ...s, movesOn } : s));
      await mount(edit(pipelines, draftOf({ ...PIPELINE, steps })));
      await tab("Follow-ups");
      await press(button("Add follow-up"));
      await press(labelled("Add a detail"));
      expect(said()).toContain("First name");
      expect(said().includes("Type of service")).toBe(movesOn !== null);
    });
  }

  it("never says a text on a board of records goes without a yes as an enquiry's does", async () => {
    const { pipelines } = setUp();
    const first = {
      ...plan,
      marketing: true,
      items: [{ id: "f1", after: 0, kind: "text" as const, words: "Your quote is on its way" }],
    };
    await mount(edit({ ...pipelines, useFollowUpPlan: () => answered(first) } as never));
    await tab("Follow-ups");
    expect(said()).toContain("Text. Only to customers who said yes to marketing");
    expect(said()).toContain("These texts are offers. They go only to customers who said yes.");
    expect(said()).not.toContain("new enquiry");
  });

  it("does not make a second pipeline when only the follow-ups could not be saved", async () => {
    const refuse = vi.fn(async (_: unknown) => {
      throw { code: "forbidden", message: "" };
    });
    const { pipelines, savePipeline } = setUp(refuse as never);
    const draft = templateDraft(
      {
        id: "tpl_1",
        name: "Quotes",
        oneCardFor: "record",
        steps: [{ name: "Quote sent", followUps: [{ after: 1440, kind: "task", words: "Call" }] }],
        ends: [{ name: "Accepted", type: "won" }],
      } as never,
      [],
      [],
    );
    await mount(edit(pipelines, draft));
    await press(button("Save pipeline"));
    expect(savePipeline.mock.calls[0]?.[0]).toMatchObject({ oneCardFor: "record" });
    expect(said()).toContain("The steps are saved. Only an admin can change the follow-ups.");
    await press(button("Save pipeline"));
    expect(savePipeline.mock.calls[1]?.[0]).toMatchObject({ id: "pip_quotes" });
    expect(refuse).toHaveBeenCalledTimes(2);
  });

  it("puts a step back when the host would not remove it, and reads the list again", async () => {
    const { pipelines, savePipeline } = setUp();
    const refuse = vi.fn(async (_: unknown) => {
      throw { code: "conflict", message: "Move the cards on Followed up to another step first" };
    });
    const onSaved = vi.fn();
    await mount(
      edit(
        { ...pipelines, useRemoveStep: () => ({ mutateAsync: refuse }) } as never,
        undefined,
        onSaved,
      ),
    );
    await press(labelled("Remove Followed up"));
    expect(labelled("Remove Followed up")).toBeNull();
    await press(button("Save pipeline"));
    expect(said()).toContain("Move the cards on Followed up to another step first");
    expect(labelled("Remove Followed up")).not.toBeNull();
    expect(savePipeline).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });

  it("holds the page still while a save is on its way, and sends a saved plan once", async () => {
    const { pipelines, savePlan, savePipeline } = setUp();
    let answer = () => {};
    const slow = {
      ...pipelines,
      useSaveFollowUpPlan: () => ({
        mutateAsync: async (input: never) => {
          await new Promise<void>((done) => {
            answer = done;
          });
          return savePlan(input);
        },
      }),
    };
    await mount(edit(slow as never));
    await tab("Follow-ups");
    await press(labelled("Stop when the customer replies"));
    await press(button("Save pipeline"));
    expect(labelled("Step 1")?.closest("fieldset")?.disabled).toBe(true);
    await act(async () => answer());
    expect(labelled("Step 1")?.closest("fieldset")?.disabled).toBe(false);
    await tab("Steps");
    await press(labelled("Move Followed up up"));
    await press(button("Save pipeline"));
    expect(savePipeline).toHaveBeenCalledTimes(2);
    expect(savePlan).toHaveBeenCalledTimes(1);
  });

  it("puts a refused step after the ones before it that stay, and says one was removed", async () => {
    const { pipelines } = setUp();
    const four = draftOf(PIPELINE);
    const row = four.steps[0];
    if (!row) throw new Error("no step");
    four.steps = ["A", "B", "C", "D"].map((name) => ({
      ...row,
      key: name,
      id: `stp_${name}`,
      name,
    }));
    const refuse = vi.fn(async ({ stepId }: { stepId: string }) => {
      if (stepId === "stp_B") throw { code: "conflict", message: "Say where the cards go" };
      return {};
    });
    await mount(
      edit({ ...pipelines, useRemoveStep: () => ({ mutateAsync: refuse }) } as never, four),
    );
    await press(labelled("Remove A"));
    await press(labelled("Remove B"));
    await press(button("Save pipeline"));
    const names = [...document.body.querySelectorAll<HTMLInputElement>("input")].map(
      (i) => i.value,
    );
    expect(names.filter((n) => /^[A-D]$/.test(n))).toEqual(["B", "C", "D"]);
    expect(said()).toContain("A step is removed. Say where the cards go");
  });
});
