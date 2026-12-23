// @vitest-environment happy-dom
// A job's own page (stage 104 step 18): its quote's lines and total, sending it, booking the first
// visit once it is accepted, and where its card is on the pipelines.
import type { JobQuote, JobsHooks } from "@composable-os/pack-jobs/client";
import type { PipelinesHooks } from "@composable-os/pack-pipelines/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JobCustomer } from "../blocks/jobs-job/customer.tsx";
import { JobPipelines } from "../blocks/jobs-job/pipelines.tsx";
import { JobQuoteSection, quoteDates } from "../blocks/jobs-job/quote.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Quote = NonNullable<JobQuote["quote"]>;
const QUOTE: Quote = {
  quoteId: "qte_1",
  number: "Q-7",
  state: "draft",
  items: [
    { description: "Hot water system", quantity: 1, unit: "each", total: 82_500 },
    { description: "Labour", quantity: 2, unit: "hours", total: 6_500 },
  ],
  currency: "AUD",
  tax: "GST",
  total: 89_000,
  sentAt: null,
  acceptedAt: null,
  validUntil: "2026-03-16",
  version: 3,
  depositWarning: null,
} as unknown as Quote;
const SUPPLIED = {
  jobId: "job_1",
  create: {
    title: "Hot water",
    lines: [{ description: "Hot water system", quantity: 1, unit: "each", unitPrice: 75_000 }],
  },
  lineTotals: [75_000],
  netTotal: 75_000,
  current: null,
  inStep: null,
  sameCustomer: null,
};
const links = {
  screen: (key: string, record?: string) => `/s/jobs/${key}?record=${record}`,
  record: (object: string, id: string) => `/x/${object}/${id}`,
} as never;

let root: Root | null = null;
let box: HTMLElement;
async function mount(node: React.ReactNode) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root?.render(node));
}
afterEach(async () => {
  await act(async () => root?.unmount());
  box.remove();
});
const said = () => box.textContent ?? "";
const button = (name: string) =>
  [...box.querySelectorAll<HTMLElement>("button, a")].find((b) => b.textContent === name);
const press = (name: string) => act(async () => button(name)?.click());
const answered = (data: unknown) => ({ data, isPending: false, error: null });

/** The section's hooks over a held quote that a write changes, as the host's answers do. */
function office(start: Quote | null, over: Record<string, unknown> = {}) {
  let held: Quote | null = start;
  const answer = () => ({
    quote: held,
    quoteIds: held ? [held.quoteId] : [],
    jobAccepted: held?.state === "accepted",
  });
  const create = vi.fn(async () => {
    held = QUOTE;
    return {};
  });
  const send = vi.fn(async () => {
    held = { ...(held as Quote), state: "sent", sentAt: "2026-03-02T01:00:00.000Z", version: 4 };
    return { email: { status: "sent", reason: null } };
  });
  const jobs = {
    useJobQuote: () => ({ ...answered(answer()), refetch: async () => answered(answer()) }),
    useQuoteFor: () => ({
      ...answered(SUPPLIED),
      refetch: async () => answered(SUPPLIED),
    }),
    useCreateQuote: () => ({ mutateAsync: create }),
    useSendQuote: () => ({ mutateAsync: send }),
    useJobSummary: (id: string | null) => answered(id ? { status: "open", visits: [] } : undefined),
    useCurrency: () => answered({ baseCurrency: "AUD" }),
    ...over,
  } as unknown as JobsHooks;
  return { jobs, create, send };
}

describe("a job's customer", () => {
  const WORDS = "Can we text you service reminders and offers?";
  const words = {
    "pipelines.offers": "marketing",
    "pipelines.person": "customer",
    "pipelines.offersQuestion": WORDS,
    "pipelines.yes": "Yes",
  };
  /** The register's answer for one customer, which recording one changes. */
  function register(start: Record<string, unknown> | null) {
    let held = start;
    const record = vi.fn(async () => {
      held = { answer: "yes", from: "Asked by Sam", at: "2026-03-02T01:00:00.000Z" };
    });
    return {
      record,
      pipelines: {
        useOffers: () => ({
          ...answered({ items: held ? [held] : [] }),
          refetch: async () => ({}),
        }),
        useRecordOffers: () => ({ mutateAsync: record, isPending: false }),
      } as unknown as PipelinesHooks,
    };
  }
  const jobOf = (customer: string | null) =>
    ({ useJobSummary: () => answered({ customer }) }) as unknown as JobsHooks;

  it("shows the yes they gave when they booked: where, when and the words", async () => {
    const { pipelines } = register({
      answer: "yes",
      from: "A form",
      at: "2026-03-02T01:00:00.000Z",
      wording: WORDS,
    });
    await mount(
      <JobCustomer jobs={jobOf("per_1")} pipelines={pipelines} jobId="job_1" words={words} />,
    );
    expect(said()).toMatch(/MarketingYes · A form · Mon,? 2 Mar/);
    expect(said()).toContain(`Shown: “${WORDS}”`);
    expect(button("Record answer")).toBeUndefined();
  });

  it("records the answer of a customer who was never asked", async () => {
    const { pipelines, record } = register(null);
    await mount(
      <JobCustomer jobs={jobOf("per_1")} pipelines={pipelines} jobId="job_1" words={words} />,
    );
    expect(said()).toContain("Not asked");
    await press("Record answer");
    expect(document.body.textContent).toContain(`Ask the customer: “${WORDS}”`);
    const yes = [...document.body.querySelectorAll<HTMLElement>("[role=dialog] button")].find(
      (b) => b.textContent === "Yes",
    );
    await act(async () => yes?.click());
    expect(record).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(record.mock.calls[0])).toContain(WORDS);
  });

  it("says a job has no customer yet", async () => {
    await mount(
      <JobCustomer jobs={jobOf(null)} pipelines={register(null).pipelines} jobId="job_1" />,
    );
    expect(said()).toBe("No customer yet");
  });
});

describe("a job's quote", () => {
  it("is written from the job's prices and sent with one press", async () => {
    const { jobs, create, send } = office(null);
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    expect(said()).toContain("Total before tax$750.00");
    await press("Send quote");
    expect(create).toHaveBeenCalledWith(SUPPLIED.create);
    expect(send).toHaveBeenCalledWith({ id: "qte_1", version: 3 });
    expect(said()).toContain("Total including GST$890.00");
    expect(said()).toContain("Labour 2 hours");
    expect(said()).toMatch(/Sent Mon,? 2 Mar · valid until Mon,? 16 Mar/);
    expect(box.querySelector("[role=status]")?.textContent).toBe("Quote sent");
    expect(button("Send quote")).toBeUndefined();
  });

  it("a deposit over the limit is said before the quote goes, and the next press sends it", async () => {
    const over = { ...QUOTE, depositWarning: { message: "The deposit is over 10%." } } as Quote;
    const { jobs, create, send } = office(null);
    create.mockImplementationOnce(async () => ({}));
    let written = false;
    (jobs as unknown as Record<string, unknown>).useJobQuote = () => ({
      ...answered({ quote: written ? over : null, quoteIds: [], jobAccepted: false }),
      refetch: async () => {
        if (!create.mock.calls.length) {
          return { data: { quote: null, quoteIds: [], jobAccepted: false } };
        }
        written = true;
        return { data: { quote: over, quoteIds: ["qte_1"], jobAccepted: false } };
      },
    });
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The deposit is over 10%.");
    await press("Send quote");
    expect(create).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a job whose customer has changed since the page opened sends nothing", async () => {
    const moved = { ...SUPPLIED, create: { ...SUPPLIED.create, billTo: { personId: "per_2" } } };
    const { jobs, create, send } = office(null, {
      useQuoteFor: () => ({ ...answered(SUPPLIED), refetch: async () => answered(moved) }),
    });
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("This job has changed since you opened it.");
  });

  it("a quote someone else has sent since the page opened is not sent twice", async () => {
    const { jobs, create, send } = office(null);
    const theirs = { ...QUOTE, state: "sent" } as Quote;
    (jobs as unknown as Record<string, unknown>).useJobQuote = () => ({
      ...answered({ quote: null, quoteIds: [], jobAccepted: false }),
      refetch: async () => answered({ quote: theirs, quoteIds: ["qte_1"], jobAccepted: false }),
    });
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("Check the quote before you send it.");
  });

  it("a draft to the job's previous customer is not offered for sending", async () => {
    const { jobs } = office(QUOTE, {
      useQuoteFor: () => answered({ ...SUPPLIED, sameCustomer: false }),
    });
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    expect(said()).toContain("The job's customer has changed since this quote was written.");
    expect(button("Send quote")).toBeUndefined();
    expect(button("Open quote")).toBeDefined();
  });

  it("says why it did not go", async () => {
    const { jobs, send } = office(QUOTE);
    send.mockRejectedValueOnce(new Error("Publish the quote terms first."));
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(said()).toContain("Publish the quote terms first.");
    expect(box.querySelector("[role=status]")?.textContent).toBe("");
  });

  it("once accepted, offers the first visit for this job", async () => {
    const accepted = { ...QUOTE, state: "accepted", acceptedAt: "2026-03-03T01:00:00Z" } as Quote;
    const { jobs } = office(accepted);
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    expect(button("Book a visit")?.getAttribute("href")).toBe("/s/jobs/schedule?record=job_1");
    expect(button("Send quote")).toBeUndefined();
  });

  it("says why there is nothing to send", async () => {
    const { jobs } = office(null, {
      useQuoteFor: () => ({
        data: undefined,
        isPending: false,
        error: { message: "x", details: { rule: "no_lines" } },
      }),
    });
    await mount(<JobQuoteSection jobs={jobs} jobId="job_1" links={links} />);
    expect(said()).toBe("Nothing to quote yet. Add a price to the job first.");
  });

  it("dates a quote by what became of it", () => {
    expect(quoteDates(QUOTE)).toMatch(/^Not sent yet · valid until Mon,? 16 Mar$/);
    expect(
      quoteDates({ ...QUOTE, state: "declined", sentAt: "2026-03-02T01:00:00Z" } as Quote),
    ).toMatch(/^Sent Mon,? 2 Mar · declined$/);
  });
});

describe("a job on the pipelines", () => {
  const { jobs } = office(QUOTE);
  const pipelines = (items: unknown[]) => {
    const asked = vi.fn(() => answered({ items, now: "2026-03-04T09:00:00.000Z" }));
    return {
      asked,
      hooks: {
        useCardsAbout: asked,
        useStaff: () => answered({ items: [{ id: "usr_1", name: "Tess Moran" }] }),
      } as unknown as PipelinesHooks,
    };
  };

  it("says where its quote's card is and who has it, and links to it", async () => {
    const { asked, hooks } = pipelines([
      {
        id: "crd_1",
        pipelineId: "pip_1",
        pipeline: "Quotes",
        step: "Quote sent",
        status: "open",
        stepSince: "2026-03-02T09:00:00.000Z",
        ownerId: "usr_1",
        about: { object: "quote", id: "qte_1" },
      },
    ]);
    await mount(<JobPipelines jobs={jobs} pipelines={hooks} jobId="job_1" links={links} />);
    expect(asked).toHaveBeenCalledWith([
      { object: "jobs.job", id: "job_1" },
      { object: "quote", id: "qte_1" },
    ]);
    expect(said()).toContain("Quote sent · ");
    expect(said()).toContain("Looked after byTess Moran");
    expect(button("Open card")?.getAttribute("href")).toBe("/x/pipelines.card/crd_1");
  });

  it("says so when it has no card", async () => {
    await mount(
      <JobPipelines jobs={jobs} pipelines={pipelines([]).hooks} jobId="job_1" links={links} />,
    );
    expect(said()).toBe("Not on a pipeline yet");
  });
});
