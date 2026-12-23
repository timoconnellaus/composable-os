// @vitest-environment happy-dom
// A job's own page (stage 104 step 18): its next step in the header (sending its quote, booking the
// first visit), its customer, quote, visits, invoices and photos, and its card on the pipelines.
import {
  type JobQuote,
  type JobsHooks,
  jobPhotoOf,
  visitLines,
} from "@composable-os/pack-jobs/client";
import type { PipelinesHooks } from "@composable-os/pack-pipelines/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JobCustomer } from "../blocks/jobs-job/customer.tsx";
import { JobHeader } from "../blocks/jobs-job/header.tsx";
import { JobInvoices } from "../blocks/jobs-job/invoices.tsx";
import { JobPhotos } from "../blocks/jobs-job/photos.tsx";
import { JobPipelines } from "../blocks/jobs-job/pipelines.tsx";
import { JobQuoteSection, quoteDates } from "../blocks/jobs-job/quote.tsx";
import { JobVisits } from "../blocks/jobs-job/visits.tsx";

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
const refresh = vi.fn(async () => {});
const links = {
  refresh,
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
  refresh.mockClear();
  await act(async () => root?.unmount());
  box.remove();
});
const said = () => box.textContent ?? "";
const button = (name: string) =>
  [...box.querySelectorAll<HTMLElement>("button, a")].find((b) => b.textContent === name);
const press = (name: string) => act(async () => button(name)?.click());
const answered = (data: unknown) => ({ data, isPending: false, error: null });

/** A job's quotes as the host lists them: the one that counts, and any others. */
const listed = (held: Quote | null, others: { quoteId: string; state: string }[] = []) => [
  ...(held ? [{ quoteId: held.quoteId, state: held.state }] : []),
  ...others,
];

/** The section's hooks over a held quote that a write changes, as the host's answers do. */
function office(start: Quote | null, over: Record<string, unknown> = {}) {
  let held: Quote | null = start;
  const answer = () => ({
    quote: held,
    quoteIds: held ? [held.quoteId] : [],
    quotes: listed(held),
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
  const jobOf = (customer: string | null, over: Record<string, unknown> = {}) =>
    ({
      useJobSummary: () =>
        answered({ customer, site: { name: "Home", address: "14 Marsh Lane, Leeds" }, ...over }),
      useContacts: () =>
        answered({
          contacts: [
            { personId: "per_2", name: "Ana Reyes", phone: "0400 000 002" },
            { personId: "per_1", name: "Wei Chen", phone: "0400 000 001" },
          ],
        }),
    }) as unknown as JobsHooks;

  it("says who the customer is, where the job is and their mobile", async () => {
    const { pipelines } = register(null);
    await mount(
      <JobCustomer jobs={jobOf("per_1")} pipelines={pipelines} jobId="job_1" words={words} />,
    );
    expect(said()).toContain("NameWei Chen");
    expect(said()).toContain("Address14 Marsh Lane, Leeds");
    expect(said()).toContain("Mobile0400 000 001");
    expect(said()).not.toContain("Ana Reyes");
  });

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

/** Draws the page again, as one query's new answer does for every part that reads it. */
const again = (jobs: JobsHooks) => act(async () => root?.render(<Page jobs={jobs} />));

/** The header over the quote's own section, as the job's page has them. */
function Page({ jobs }: { jobs: JobsHooks }) {
  return (
    <>
      <JobHeader jobs={jobs} jobId="job_1" links={links} />
      <JobQuoteSection jobs={jobs} jobId="job_1" links={links} />
    </>
  );
}

describe("a job's next step", () => {
  it("is written from the job's prices and sent with one press", async () => {
    const { jobs, create, send } = office(null);
    await mount(<Page jobs={jobs} />);
    expect(said()).toContain("Total before tax$750.00");
    await press("Send quote");
    expect(create).toHaveBeenCalledWith(SUPPLIED.create);
    expect(send).toHaveBeenCalledWith({ id: "qte_1", version: 3 });
    await again(jobs);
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
      ...answered({ quote: written ? over : null, quoteIds: [], quotes: [], jobAccepted: false }),
      refetch: async () => {
        if (!create.mock.calls.length) {
          return { data: { quote: null, quoteIds: [], quotes: [], jobAccepted: false } };
        }
        written = true;
        return {
          data: { quote: over, quoteIds: ["qte_1"], quotes: listed(over), jobAccepted: false },
        };
      },
    });
    await mount(<Page jobs={jobs} />);
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The quote is not sent yet. The deposit is over 10%.");
    await again(jobs);
    expect(said()).toContain("The deposit is over 10%.");
    await press("Send quote");
    expect(create).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a draft already written says its deposit in the header before it goes", async () => {
    const over = { ...QUOTE, depositWarning: { message: "The deposit is over 10%." } } as Quote;
    const { jobs, create, send } = office(over);
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The quote is not sent yet. The deposit is over 10%.");
    await press("Send quote");
    expect(create).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ id: "qte_1", version: 3 });
  });

  it("a draft changed since it was warned about is said again, and only that one is sent", async () => {
    const over = (version: number) =>
      ({ ...QUOTE, version, depositWarning: { message: "The deposit is over 10%." } }) as Quote;
    let held = over(3);
    const answer = () =>
      answered({ quote: held, quoteIds: ["qte_1"], quotes: listed(over), jobAccepted: false });
    const { jobs, send } = office(over(3), {
      useJobQuote: () => ({ ...answer(), refetch: async () => answer() }),
    });
    const draw = () =>
      act(async () => root?.render(<JobHeader jobs={jobs} jobId="job_1" links={links} />));
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    held = over(4);
    await draw();
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The deposit is over 10%.");
    await press("Send quote");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ id: "qte_1", version: 4 });
  });

  it("goes by what the host says of the draft now, not by the page's older answer", async () => {
    const now = (over: Record<string, unknown>) => ({
      useQuoteFor: () => ({
        ...answered({ ...SUPPLIED, inStep: true, sameCustomer: true }),
        refetch: async () => answered({ ...SUPPLIED, inStep: true, sameCustomer: true, ...over }),
      }),
    });
    const prices = office(QUOTE, now({ inStep: false }));
    await mount(<JobHeader jobs={prices.jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(prices.send).not.toHaveBeenCalled();
    expect(said()).toContain("The job's prices have changed since this quote was written.");
    await act(async () => root?.unmount());
    box.remove();
    const customer = office(QUOTE, now({ sameCustomer: false }));
    await mount(<JobHeader jobs={customer.jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    await press("Send quote");
    expect(customer.send).not.toHaveBeenCalled();
    expect(said()).toContain("The job's customer has changed since this quote was written.");
  });

  it("a draft whose job's prices have changed says so in the header before it goes", async () => {
    const late = { ...SUPPLIED, inStep: false };
    const { jobs, send } = office(QUOTE, {
      useQuoteFor: () => ({ ...answered(late), refetch: async () => answered(late) }),
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The job's prices have changed since this quote was written.");
    await press("Send quote");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a job whose customer has changed since the page opened sends nothing", async () => {
    const moved = { ...SUPPLIED, create: { ...SUPPLIED.create, billTo: { personId: "per_2" } } };
    const { jobs, create, send } = office(null, {
      useQuoteFor: () => ({ ...answered(SUPPLIED), refetch: async () => answered(moved) }),
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("This job has changed since you opened it.");
    // The page's panels are read again, so what is checked next is what stands.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a quote someone else has sent since the page opened is not sent twice", async () => {
    const { jobs, create, send } = office(null);
    const theirs = { ...QUOTE, state: "sent" } as Quote;
    (jobs as unknown as Record<string, unknown>).useJobQuote = () => ({
      ...answered({ quote: null, quoteIds: [], quotes: [], jobAccepted: false }),
      refetch: async () =>
        answered({
          quote: theirs,
          quoteIds: ["qte_1"],
          quotes: listed(theirs),
          jobAccepted: false,
        }),
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(create).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("Check the quote before you send it.");
  });

  it("a draft to the job's previous customer is not offered for sending", async () => {
    const { jobs } = office(QUOTE, {
      useQuoteFor: () => answered({ ...SUPPLIED, sameCustomer: false }),
    });
    await mount(<Page jobs={jobs} />);
    expect(said()).toContain("The job's customer has changed since this quote was written.");
    expect(button("Send quote")).toBeUndefined();
    expect(button("Open quote")).toBeDefined();
  });

  it("says why it did not go", async () => {
    const { jobs, send } = office(QUOTE);
    send.mockRejectedValueOnce(new Error("Publish the quote terms first."));
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(said()).toContain("Publish the quote terms first.");
    expect(box.querySelector("[role=status]")?.textContent).toBe("");
  });

  it("once accepted, offers the first visit for this job", async () => {
    const accepted = { ...QUOTE, state: "accepted", acceptedAt: "2026-03-03T01:00:00Z" } as Quote;
    const { jobs } = office(accepted);
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    expect(button("Book a visit")?.getAttribute("href")).toBe("/s/jobs/schedule?record=job_1");
    expect(button("Send quote")).toBeUndefined();
  });

  it("books a visit for a job that goes without a quote, until it has one", async () => {
    const byTheHour = {
      useQuoteFor: () => ({
        data: undefined,
        isPending: false,
        error: { message: "x", details: { rule: "not_quoted" } },
      }),
    };
    await mount(<JobHeader jobs={office(null, byTheHour).jobs} jobId="job_1" links={links} />);
    expect(button("Book a visit")?.getAttribute("href")).toBe("/s/jobs/schedule?record=job_1");
    const booked = (visits: unknown[], status = "open") =>
      office(null, { ...byTheHour, useJobSummary: () => answered({ status, visits }) }).jobs;
    const draw = (jobs: JobsHooks) =>
      act(async () => root?.render(<JobHeader jobs={jobs} jobId="job_1" links={links} />));
    await draw(booked([{ id: "vis_1", state: "booked" }]));
    expect(button("Book a visit")).toBeUndefined();
    await draw(booked([{ id: "vis_1", state: "cancelled" }]));
    expect(button("Book a visit")).toBeDefined();
    await draw(booked([], "closed"));
    expect(button("Book a visit")).toBeUndefined();
  });

  /** What the client throws when the host could not be reached. */
  const dropped = () => Object.assign(new Error("Could not reach"), { name: "NetworkError" });
  const UNKNOWN = "we don't know if the quote was sent";
  const EMAIL_UNKNOWN =
    "Quote sent, but we don't know if its email went. Check that the customer has it.";

  it("a send whose answer is lost is asked again as the same call, and says it went", async () => {
    const { jobs, send } = office(QUOTE);
    send.mockRejectedValueOnce(dropped());
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    const inputs = (send.mock.calls as unknown[][]).map((c) => c[0]);
    expect(inputs).toHaveLength(2);
    // The same object keeps the same key, which the host answers without sending twice.
    expect(inputs[1]).toBe(inputs[0]);
    expect(box.querySelector("[role=status]")?.textContent).toBe("Quote sent");
  });

  it("a send that went although no answer came says so, from the quote itself", async () => {
    const { jobs, send } = office(QUOTE);
    const went = send.getMockImplementation();
    send.mockImplementationOnce(async () => {
      await went?.();
      throw dropped();
    });
    send.mockRejectedValueOnce(dropped());
    // Asked once more, the host answers what the send did, its email with it.
    send.mockResolvedValueOnce({ email: { status: "not_sent", reason: "No email address." } });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    const inputs = (send.mock.calls as unknown[][]).map((c) => c[0]);
    expect(inputs[2]).toBe(inputs[0]);
    expect(box.querySelector("[role=status]")?.textContent).toBe(
      "Quote sent, but not by email. No email address.",
    );
    expect(said()).not.toContain(UNKNOWN);
    // The quote's own section and the pipelines have to be told.
    expect(refresh).toHaveBeenCalled();
  });

  it("a send that went is found although another draft is the job's quote now", async () => {
    const { at, draw, jobs, send } = line(QUOTE);
    send.mockImplementation(async () => {
      at.quote = { ...QUOTE, quoteId: "qte_2" } as Quote;
      at.others = [{ quoteId: "qte_1", state: "sent" }];
      throw dropped();
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    await draw();
    expect(said()).toContain(EMAIL_UNKNOWN);
    expect(said()).not.toContain("was not sent");
    // The other draft is not sent before it is said that the customer has one.
    send.mockClear();
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The customer already has another quote for this job.");
    await press("Send quote");
    expect((send.mock.calls as unknown[][])[0]?.[0]).toEqual({ id: "qte_2", version: 3 });
  });

  it("a second draft is said before either goes", async () => {
    const { at, jobs, send } = line(QUOTE);
    at.others = [{ quoteId: "qte_0", state: "draft" }];
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("This job has another quote that is not sent yet.");
  });

  it("a draft that revises the sent quote is no second quote", async () => {
    const { at, jobs, send } = line({ ...QUOTE, replaces: "qte_0" } as Quote);
    at.others = [{ quoteId: "qte_0", state: "sent" }];
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a lost answer is not forgotten when the next one is a refusal", async () => {
    const { at, draw, jobs, send } = line(QUOTE);
    send.mockRejectedValueOnce(dropped()).mockImplementationOnce(async () => {
      at.up = false;
      throw Object.assign(new Error("Too many requests"), { code: "rate_limited" });
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    await draw();
    expect(said()).toContain(UNKNOWN);
    expect(said()).not.toContain("was not sent");
  });

  it("a send said not to have gone that goes after all is no longer said to have failed", async () => {
    const { at, draw, jobs, send } = line(QUOTE);
    send.mockRejectedValue(dropped());
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    await draw();
    expect(said()).toContain("The quote was not sent.");
    // The host was still busy with the first call.
    at.quote = { ...QUOTE, state: "sent", version: 4 } as Quote;
    await jobs.useJobQuote("job_1").refetch();
    await draw();
    expect(said()).toBe(EMAIL_UNKNOWN);
  });

  it("still unsays it after another press while offline", async () => {
    const { at, draw, jobs, send } = line(QUOTE);
    send.mockRejectedValue(dropped());
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    at.up = false;
    await press("Send quote");
    await draw();
    expect(said()).toContain("The quote was not sent.");
    expect(send).toHaveBeenCalledTimes(2);
    at.up = true;
    at.quote = { ...QUOTE, state: "sent", version: 4 } as Quote;
    await jobs.useJobQuote("job_1").refetch();
    await draw();
    expect(said()).toBe(EMAIL_UNKNOWN);
  });

  it("a new quote that is written but cannot be read yet is said to be written", async () => {
    const { at, create, draw, jobs } = line({ ...QUOTE, state: "declined" } as Quote);
    create.mockImplementation(async () => {
      at.quote = { ...QUOTE, quoteId: "qte_2" } as Quote;
      at.up = false;
      return {};
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("New quote");
    await draw();
    expect(said()).toContain("The new quote is written, but we could not load it.");
    await press("New quote");
    expect(said()).toContain("The new quote is written, but we could not load it.");
    at.up = true;
    await press("New quote");
    await draw();
    expect(create).toHaveBeenCalledTimes(1);
    expect(said()).toBe("This job has a new quote. Check it before you send it.Send quote");
  });

  it("a quote someone else sent in between says so", async () => {
    const { at, jobs, send } = line(QUOTE);
    send.mockImplementationOnce(async () => {
      at.quote = { ...QUOTE, state: "sent", version: 4 } as Quote;
      throw Object.assign(new Error("Not a draft"), { code: "conflict" });
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(send).toHaveBeenCalledTimes(1);
    expect(said()).toContain("This quote has already been sent.");
  });

  it("a send that did not go says so, keeps its button, and goes as the same call", async () => {
    const { jobs, send } = office(QUOTE);
    send.mockRejectedValueOnce(dropped()).mockRejectedValueOnce(dropped());
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    expect(said()).toContain("The quote was not sent. We could not connect.");
    await press("Send quote");
    const inputs = (send.mock.calls as unknown[][]).map((c) => c[0]);
    expect(inputs).toHaveLength(3);
    expect(inputs[2]).toBe(inputs[0]);
    expect(box.querySelector("[role=status]")?.textContent).toBe("Quote sent");
  });

  /** A page whose connection can go: reads fail and keep their last answer, as the client does. */
  function line(start: Quote | null) {
    const at = {
      up: true,
      quote: start,
      others: [] as { quoteId: string; state: string }[],
    };
    const answer = () => ({
      quote: at.quote,
      quoteIds: [],
      quotes: listed(at.quote, at.others),
      jobAccepted: false,
    });
    let shown = answer();
    const failed = () => (at.up ? null : dropped());
    const made = office(start, {
      useJobQuote: () => ({
        data: shown,
        isPending: false,
        error: failed(),
        refetch: async () => {
          if (at.up) shown = answer();
          return { data: shown, error: failed() };
        },
      }),
      useQuoteFor: () => ({
        data: SUPPLIED,
        isPending: false,
        error: failed(),
        refetch: async () => ({ data: SUPPLIED, error: failed() }),
      }),
    });
    const draw = () =>
      act(async () => root?.render(<JobHeader jobs={made.jobs} jobId="job_1" links={links} />));
    return { at, draw, ...made };
  }

  it("says when nobody can tell whether it went, and the next press never sends it twice", async () => {
    const { at, draw, jobs, send } = line(QUOTE);
    send.mockImplementation(async () => {
      if (at.up) at.quote = { ...QUOTE, state: "sent", version: 4 } as Quote;
      at.up = false;
      throw dropped();
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    await draw();
    expect(said()).toContain(UNKNOWN);
    expect(button("Send quote")).toBeDefined();
    // Still no connection: nothing is sent, and it is still said.
    await press("Send quote");
    expect(said()).toContain(UNKNOWN);
    expect(send).toHaveBeenCalledTimes(2);
    at.up = true;
    // The same call, which the host answers as it did the first time.
    send.mockResolvedValueOnce({ email: { status: "sent", reason: null } });
    await press("Send quote");
    await draw();
    const inputs = (send.mock.calls as unknown[][]).map((c) => c[0]);
    expect(inputs).toHaveLength(3);
    expect(inputs[2]).toBe(inputs[0]);
    expect(box.querySelector("[role=status]")?.textContent).toBe("Quote sent");
    expect(said()).not.toContain(UNKNOWN);
    expect(button("Send quote")).toBeUndefined();
  });

  it("says it went once the page has read the quote again by itself", async () => {
    const { at, create, draw, jobs, send } = line(QUOTE);
    send.mockImplementation(async () => {
      at.quote = { ...QUOTE, state: "sent", version: 4 } as Quote;
      at.up = false;
      throw dropped();
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    at.up = true;
    await jobs.useJobQuote("job_1").refetch();
    await draw();
    expect(said()).toBe(EMAIL_UNKNOWN);
    // The customer says no: a new quote is written, and nothing more is said of the old one.
    at.quote = { ...QUOTE, state: "declined", version: 5 } as Quote;
    await jobs.useJobQuote("job_1").refetch();
    await draw();
    expect(said()).toBe("New quote");
    create.mockImplementationOnce(async () => {
      at.quote = { ...QUOTE, quoteId: "qte_2" } as Quote;
      return {};
    });
    await press("New quote");
    await draw();
    expect(said()).toBe("New quote written. Check it before you send it.Send quote");
  });

  it("does not wait for ever on a read the browser holds back while offline", async () => {
    const { jobs, send } = office(QUOTE);
    const online = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    (jobs as unknown as Record<string, unknown>).useJobQuote = () => ({
      ...answered({ quote: QUOTE, quoteIds: [], quotes: [], jobAccepted: false }),
      refetch: () => new Promise(() => {}),
    });
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("Send quote");
    online.mockRestore();
    expect(send).not.toHaveBeenCalled();
    expect(said()).toContain("The quote was not sent. We could not connect.");
    expect(button("Send quote")?.hasAttribute("disabled")).toBe(false);
  });

  it.each(["declined", "expired", "withdrawn"])(
    "after a quote is %s, a new one is written and nothing is sent",
    async (state) => {
      const { jobs, create, send } = office({ ...QUOTE, quoteId: "qte_0", state } as Quote);
      await mount(<Page jobs={jobs} />);
      expect(button("Send quote")).toBeUndefined();
      await press("New quote");
      await again(jobs);
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith(SUPPLIED.create);
      expect(send).not.toHaveBeenCalled();
      expect(said()).toContain("New quote written. Check it before you send it.");
      expect(said()).toContain("Not sent yet");
      expect(button("New quote")).toBeUndefined();
      expect(button("Send quote")).toBeDefined();
    },
  );

  it("a new quote whose answer is lost is written once", async () => {
    const { jobs, create } = office({ ...QUOTE, quoteId: "qte_0", state: "declined" } as Quote);
    const made = create.getMockImplementation();
    create.mockImplementationOnce(async () => {
      await made?.();
      throw dropped();
    });
    create.mockRejectedValueOnce(dropped());
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("New quote");
    const inputs = (create.mock.calls as unknown[][]).map((c) => c[0]);
    expect(inputs[1]).toBe(inputs[0]);
    expect(said()).toContain("This job has a new quote. Check it before you send it.");
    expect(refresh).toHaveBeenCalled();
  });

  it("does not say a new quote is written when its draft is no longer there", async () => {
    const { jobs, create } = office({ ...QUOTE, quoteId: "qte_0", state: "declined" } as Quote);
    // The host answers a repeated call as it did the first time.
    create.mockResolvedValueOnce({});
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    await press("New quote");
    expect(said()).toContain("The new quote was not written. Press New quote to try again.");
    await press("New quote");
    expect(said()).toContain("New quote written.");
  });

  it("offers no new quote when the host would refuse one, and says why", async () => {
    const { jobs } = office({ ...QUOTE, state: "declined" } as Quote, {
      useQuoteFor: () => ({
        data: undefined,
        isPending: false,
        error: { message: "x", details: { rule: "lost" } },
      }),
    });
    await mount(<Page jobs={jobs} />);
    expect(button("New quote")).toBeUndefined();
    expect(said()).toContain("This job is lost.");
  });

  it("offers nothing while a sent quote waits for its answer", async () => {
    const { jobs } = office({ ...QUOTE, state: "sent" } as Quote);
    await mount(<JobHeader jobs={jobs} jobId="job_1" links={links} />);
    expect(box.querySelectorAll("button, a")).toHaveLength(0);
  });
});

describe("a job's quote", () => {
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

describe("a job's visits", () => {
  const visit = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    title: "Hot water",
    state: "booked",
    starts: "2026-03-02T08:00:00.000Z",
    zone: "UTC",
    crew: [
      { staff: "usr_2", lead: false, state: "booked" },
      { staff: "usr_1", lead: true, state: "booked" },
      { staff: "usr_3", lead: false, state: "declined" },
    ],
    ...over,
  });
  const names = new Map([
    ["usr_1", "Dale Nguyen"],
    ["usr_2", "Liam Kelly"],
    ["usr_3", "Sam Okafor"],
  ]);
  const read = (visits: unknown[], moreVisits = false) =>
    visitLines({ visits, moreVisits } as never, names);

  it("says when each is and who goes, whoever leads first", () => {
    const { lines, more } = read([visit("vis_1"), visit("vis_2", { state: "cancelled" })]);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.words).toMatch(/^Mon,? 2 Mar, 8(:00)? am · Dale Nguyen, Liam Kelly$/);
    expect(more).toBeNull();
  });

  it("shows the ones still to come before the ones done, and says how many are left", () => {
    const { lines, more } = read([visit("vis_1", { state: "done" }), visit("vis_2")]);
    expect(lines.map((l) => l.id)).toEqual(["vis_2"]);
    expect(more).toBe("And 1 more");
    expect(read([visit("vis_1", { state: "done" })]).lines[0]?.words).toMatch(/ · done$/);
    expect(read([visit("vis_1")], true).more).toBe("And more");
  });

  it("starts at the next one when more are open than fit", () => {
    const open = Array.from({ length: 9 }, (_, i) =>
      visit(`vis_${i + 1}`, {
        starts: `2026-03-0${i + 1}T08:00:00.000Z`,
        ends: `2026-03-0${i + 1}T09:00:00.000Z`,
      }),
    );
    const ids = (now: string) =>
      visitLines({ visits: open, moreVisits: false } as never, names, Date.parse(now)).lines.map(
        (l) => l.id,
      );
    expect(ids("2026-03-01T00:00:00Z")[0]).toBe("vis_1");
    expect(ids("2026-03-03T08:30:00Z")[0]).toBe("vis_3");
    // Near the end the list stays full, with the next one in it.
    expect(ids("2026-03-08T00:00:00Z")).toEqual(["vis_5", "vis_6", "vis_7", "vis_8", "vis_9"]);
  });

  it("counts a crew still on site past the visit's end as now, but not one left unmarked", () => {
    const visits = Array.from({ length: 8 }, (_, i) =>
      visit(`vis_${i + 1}`, {
        state: i < 2 ? "on_site" : "booked",
        starts: `2026-03-0${i + 1}T01:00:00.000Z`,
        ends: `2026-03-0${i + 1}T03:00:00.000Z`,
      }),
    );
    const { lines } = visitLines(
      { visits, moreVisits: false } as never,
      new Map(),
      Date.parse("2026-03-02T05:00:00.000Z"),
    );
    expect(lines[0]?.id).toBe("vis_2");
  });

  it("says a job has none", async () => {
    const jobs = {
      useJobSummary: () => answered({ visits: [], moreVisits: false }),
      useStaff: () => answered({ items: [] }),
    } as unknown as JobsHooks;
    await mount(<JobVisits jobs={jobs} jobId="job_1" />);
    expect(said()).toBe("No visits booked");
  });
});

describe("a job's photos", () => {
  const photo = {
    id: "pho_1",
    title: "Photo",
    values: {
      picture: "file 1",
      takenAt: "2026-03-02T09:10:00.000Z",
      takenByName: "Dale Nguyen",
      timeIs: "sent",
    },
  } as never;

  it("each says who took it and when, and opens at its full size", async () => {
    expect(jobPhotoOf(photo).words).toMatch(/^Dale Nguyen · sent Mon,? 2 Mar/);
    const jobs = {
      useJobPhotos: () => answered({ items: [photo], nextCursor: null }),
    } as unknown as JobsHooks;
    await mount(<JobPhotos jobs={jobs} jobId="job_1" />);
    expect(box.querySelector("a")?.getAttribute("href")).toMatch(/\/file%201$/);
    expect(said()).toContain("Dale Nguyen");
  });

  it("says a job has none", async () => {
    const jobs = {
      useJobPhotos: () => answered({ items: [], nextCursor: null }),
    } as unknown as JobsHooks;
    await mount(<JobPhotos jobs={jobs} jobId="job_1" />);
    expect(said()).toBe("No photos yet");
  });
});

describe("a job's invoices", () => {
  const invoice = (id: string, values: Record<string, unknown>) => ({ id, title: id, values });
  const over = (items: unknown[]) =>
    ({ useJobInvoices: () => answered({ items, nextCursor: null }) }) as unknown as JobsHooks;

  it("each says its state, what is owed by when and its total, and opens", async () => {
    await mount(
      <JobInvoices
        jobs={over([
          invoice("inv_2", {
            number: null,
            state: "draft",
            kind: "standard",
            dueOn: null,
            total: 80_100,
            currency: "AUD",
          }),
          invoice("inv_1", {
            number: "INV-0031",
            state: "sent",
            kind: "deposit",
            dueOn: "2026-03-16",
            total: 8_900,
            currency: "AUD",
          }),
        ])}
        jobId="job_1"
        links={links}
      />,
    );
    const rows = [...box.querySelectorAll("tbody tr")].map((r) => r.textContent);
    expect(rows[0]).toBe("Draft invoiceDraft$801.00");
    expect(rows[1]).toMatch(/^INV-0031 \(deposit\)SentMon,? 16 Mar\$89\.00$/);
    expect(button("INV-0031 (deposit)")?.getAttribute("href")).toBe("/x/invoice/inv_1");
  });

  it("says a job has none", async () => {
    await mount(<JobInvoices jobs={over([])} jobId="job_1" links={links} />);
    expect(said()).toBe("No invoices yet");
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
