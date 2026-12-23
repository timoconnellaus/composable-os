// record.brief: what a screen says about a record it did not make (a card on a board). A quote
// answers its number, state, total and dates, with the title and stage of the job it is about; an
// extension's record its title and its state or stage. A record that is gone is left out. Against
// real Postgres.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type CustomerPrincipal, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("brief");
const JOB = `${ext}.job`;
const STEP = `${ext}.step`;
const VISIT = `${ext}.visit`;
const PLACE = `${ext}.place`;
const DUE = `${ext}.due`;

interface Brief {
  object: string;
  id: string;
  label: string;
  title: string | null;
  state: { value: string; label: string } | null;
  total: number | null;
  currency: string | null;
  tax: string | null;
  sentAt: string | null;
  validUntil: string | null;
  number: string | null;
  next: { label: string; startsAt: string; zone: string | null; who: string[] } | null;
  about: {
    object: string;
    id: string;
    title: string | null;
    state: unknown;
    as: string | null;
    paid: { total: number; currency: string; at: string | null } | null;
  } | null;
}

let admin: ActingUser;
let personId: string;
let stepId: string;

const make = async (object: string, values: Record<string, unknown>) =>
  ((await invokeByName("record.create", { object, values }, context(admin))) as { id: string }).id;
const brief = async (records: { object: string; id: string }[]) =>
  (
    (await invokeByName("record.brief", { records }, context(admin))) as {
      items: Brief[];
    }
  ).items;

beforeAll(async () => {
  admin = await createUser("admin");
  await invokeByName("order.settings.update", { currency: "AUD" }, context(admin));
  await reconcile(
    manifest(ext, {
      objects: {
        step: {
          label: "Step",
          plural: "Steps",
          titleField: "name",
          navigation: "settings",
          fields: {
            name: { type: "text", label: "Name", required: true },
            type: {
              type: "select",
              label: "Type",
              options: [
                { value: "open", label: "Open" },
                { value: "won", label: "Won" },
                { value: "lost", label: "Lost" },
              ],
            },
            position: { type: "number", label: "Position" },
          },
        },
        job: {
          label: "Job",
          plural: "Jobs",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            step: { type: "relation", label: "Step", to: STEP },
            // A field named as a quote's is, meaning something of the pack's own.
            total: { type: "number", label: "Total" },
            number: {
              type: "text",
              label: "Number",
              readOnly: true,
              numbered: { prefix: "J-", from: 1884 },
            },
          },
          brief: {
            number: "number",
            next: {
              object: VISIT,
              by: "job",
              starts: "starts",
              ends: "ends",
              zone: "zone",
              states: ["booked"],
              who: { object: PLACE, by: "visit", user: "staff", lead: "lead" },
            },
          },
          stages: { field: "step", stage: { type: "type", order: "position" } },
        },
        // Work that comes round again: about the next job of it, else the last.
        due: {
          label: "Due",
          plural: "Due",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            last: { type: "relation", label: "Last job", to: JOB },
            next: { type: "relation", label: "Next job", to: JOB },
          },
          brief: { about: ["next", "last"] },
        },
        place: {
          label: "Place",
          plural: "Places",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            visit: { type: "relation", label: "Visit", to: VISIT },
            staff: { type: "user", label: "Staff" },
            lead: { type: "boolean", label: "Leads" },
          },
        },
        visit: {
          label: "Visit",
          plural: "Visits",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            job: { type: "relation", label: "Job", to: JOB },
            starts: { type: "datetime", label: "Starts" },
            ends: { type: "datetime", label: "Ends" },
            zone: { type: "timezone", label: "Zone" },
            state: {
              type: "select",
              label: "State",
              default: "booked",
              options: [
                { value: "booked", label: "Booked in" },
                { value: "done", label: "Done" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "booked",
            moves: [{ from: "booked", to: "done", by: ["staff"] }],
          },
        },
      },
    } as never),
  );
  personId = (
    (await invokeByName("person.create", { givenName: "Ann" }, context(admin))) as { id: string }
  ).id;
  stepId = await make(STEP, { name: "To quote", type: "open", position: 1 });
});

describe("record.brief", () => {
  it("answers a quote's number, state, total and dates, and the job it is about", async () => {
    const job = await make(JOB, { name: "Replace hot water system", step: stepId, total: 4 });
    const quote = (await invokeByName(
      "quote.create",
      {
        billTo: { personId },
        title: "Hot water",
        validUntil: "2099-01-31",
        about: { object: JOB, id: job },
        lines: [{ description: "Labour", quantity: 2, unitPrice: 9000 }],
      },
      context(admin),
    )) as { id: string; total: number; currency: string };
    const [one, ...rest] = await brief([
      { object: "quote", id: quote.id },
      { object: "quote", id: quote.id },
    ]);
    expect(rest).toEqual([]);
    expect(one).toMatchObject({
      object: "quote",
      id: quote.id,
      label: "Quote",
      // Its number, which a draft does not have yet.
      title: null,
      state: { value: "draft", label: "Draft" },
      total: quote.total,
      currency: quote.currency,
      tax: null,
      sentAt: null,
      validUntil: "2099-01-31",
      about: {
        object: JOB,
        id: job,
        label: "Job",
        title: "Replace hot water system",
        state: { value: stepId, label: "To quote" },
      },
    });
  });

  it("names the tax in a quote's total, and says only tax when there is more than one", async () => {
    await invokeByName(
      "invoice.settings.update",
      {
        taxRates: [
          { key: "gst", label: "GST", rate: 1000 },
          { key: "levy", label: "Levy", rate: 500 },
          { key: "none", label: "No tax", rate: 0 },
        ],
      },
      context(admin),
    );
    const quote = async (...taxes: string[]) =>
      (
        (await invokeByName(
          "quote.create",
          {
            billTo: { personId },
            lines: taxes.map((tax) => ({
              description: tax,
              quantity: 1,
              unitPrice: 1000,
              taxRate: tax,
            })),
          },
          context(admin),
        )) as { id: string }
      ).id;
    const ids = [
      await quote("gst", "gst", "none"),
      await quote("gst", "levy"),
      await quote("none"),
    ];
    const items = await brief(ids.map((id) => ({ object: "quote", id })));
    expect(ids.map((id) => items.find((i) => i.id === id)?.tax)).toEqual(["GST", "tax", null]);
  });

  it("answers any object's title and state, and none of a quote's facts for it", async () => {
    const job = await make(JOB, { name: "Fix the gate", total: 12 });
    const visit = await make(VISIT, { name: "First visit" });
    const items = await brief([
      { object: JOB, id: job },
      { object: VISIT, id: visit },
      { object: "person", id: personId },
    ]);
    expect(items.map((i) => [i.label, i.title, i.state?.label ?? null, i.total])).toEqual([
      ["Job", "Fix the gate", "To quote", null],
      ["Visit", "First visit", "Booked in", null],
      ["Person", "Ann", null, null],
    ]);
    expect(items.every((i) => i.about === null)).toBe(true);
  });

  it("says a job's number and its next visit not over yet, with who leads it first", async () => {
    const job = await make(JOB, { name: "Fix the tap" });
    const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    const visit = (name: string, from: number, state = "booked") =>
      make(VISIT, {
        name,
        job,
        starts: hours(from),
        ends: hours(from + 2),
        zone: "Australia/Sydney",
        state,
      });
    await visit("Over", -5);
    await visit("Later", 50);
    const now = await visit("On now", -1);
    const [mate, lead] = [await createUser("member"), await createUser("member")];
    await make(PLACE, { name: "a", visit: now, staff: mate.id });
    await make(PLACE, { name: "b", visit: now, staff: lead.id, lead: true });
    const [one] = await brief([{ object: JOB, id: job }]);
    expect(one?.number).toMatch(/^J-\d{4}$/);
    expect(one?.next).toMatchObject({
      label: "Visit",
      zone: "Australia/Sydney",
      who: [lead.name, mate.name],
    });
    expect(new Date(one?.next?.startsAt as string).getTime()).toBeLessThan(Date.now());
    const other = await make(JOB, { name: "No visit" });
    expect((await brief([{ object: JOB, id: other }]))[0]?.next).toBeNull();
    // One with no end is coming up until it starts.
    await make(VISIT, { name: "Started", job: other, starts: hours(-1), state: "booked" });
    expect((await brief([{ object: JOB, id: other }]))[0]?.next).toBeNull();
    await make(VISIT, { name: "Open end", job: other, starts: hours(3), state: "booked" });
    expect((await brief([{ object: JOB, id: other }]))[0]?.next?.label).toBe("Visit");
  });

  it("says the last job of work that is due and what was paid for it, then the next job", async () => {
    const last = await make(JOB, { name: "New hot water system" });
    const due = await make(DUE, { name: "Hot water service due", last });
    const pay = async (price: number) => {
      const draft = (await invokeByName(
        "invoice.create",
        {
          billTo: { personId, address: "1 Ring Street" },
          about: { object: JOB, id: last },
          lines: [{ description: "Work", quantity: 1, unitPrice: price }],
        },
        context(admin),
      )) as { id: string; version: number };
      const issued = (await invokeByName(
        "invoice.issue",
        { id: draft.id, version: draft.version },
        context(admin),
      )) as { version: number; total: number };
      await invokeByName(
        "invoice.recordPayment",
        {
          invoiceId: draft.id,
          amount: issued.total,
          kind: "transfer",
          receivedOn: new Date().toISOString().slice(0, 10),
          version: issued.version,
        },
        context(admin),
      );
      return issued.total;
    };
    expect((await brief([{ object: DUE, id: due }]))[0]?.about?.paid).toBeNull();
    const total = (await pay(200_000)) + (await pay(10_000));
    const [one] = await brief([{ object: DUE, id: due }]);
    expect(one).toMatchObject({
      title: "Hot water service due",
      total: null,
      about: {
        id: last,
        as: "Last job",
        title: "New hot water system",
        paid: { total, currency: "AUD", at: expect.any(String) },
      },
    });
    const next = await make(JOB, { name: "Service" });
    await invokeByName("record.update", { object: DUE, id: due, values: { next } }, context(admin));
    expect((await brief([{ object: DUE, id: due }]))[0]?.about).toMatchObject({
      id: next,
      as: "Next job",
      paid: null,
    });
    // A next job in the Trash says nothing: the last one is said again.
    await invokeByName("record.delete", { object: JOB, id: next }, context(admin));
    expect((await brief([{ object: DUE, id: due }]))[0]?.about).toMatchObject({
      id: last,
      as: "Last job",
      paid: { total },
    });
  });

  it("leaves out a record in the Trash, one that never was and an object not installed", async () => {
    const job = await make(JOB, { name: "Gone" });
    await invokeByName("record.delete", { object: JOB, id: job }, context(admin));
    expect(
      await brief([
        { object: JOB, id: job },
        { object: "quote", id: "quo_01NOSUCH000000000000000000" },
        { object: "nosuch.thing", id: "rec_01NOSUCH000000000000000000" },
      ]),
    ).toEqual([]);
  });

  it("is no operation to a customer", async () => {
    const me: CustomerPrincipal = { kind: "customer", customerId: `cus_${unique()}`, personId };
    const refused = await refusal(
      invokeByName(
        "record.brief",
        { records: [{ object: "person", id: personId }] },
        { principal: me, db },
      ),
    );
    expect(refused.code).toBe("unknown_operation");
  });
});
