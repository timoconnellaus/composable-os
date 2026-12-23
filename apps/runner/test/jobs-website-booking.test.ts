// Stage 104 step 18: a customer books on the website. The Forms, Jobs and Pipelines packs as
// shipped, on real Postgres and the real automations; Cloudflare's Turnstile is a stand-in.
//   - the booking form makes a job at the first stage of its pipeline, for the customer, with what
//     they typed and where it came from;
//   - the job's site is made from the address, once: a second booking there uses the same one;
//   - their yes or no to marketing is on the register, with the words they were shown.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  memoryEventSink,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  TURNSTILE_VERIFY_URL,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { automationHost } from "../src/automations/host.ts";
import { dispatch, runWorkflows } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const SHIPPED = {
  forms: packFiles("forms"),
  pipelines: packFiles("pipelines"),
  jobs: packFiles("jobs"),
};
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in SHIPPED)),
    ...Object.keys(SHIPPED).map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    id in SHIPPED
      ? host.commit({
          id,
          files: SHIPPED[id as keyof typeof SHIPPED],
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
const run = <T>(name: string, input: unknown) =>
  invokeByName(name, input, {
    actor: "human",
    user: admin,
    origin: { surface: "ui" },
    db,
    extensionHost: shippedHost,
    automationHost: automationHost(env),
  } satisfies InvocationContext) as Promise<T>;

/** A visitor's call from the website, with the automations it starts run to the end. */
async function visitor<T>(name: string, input: unknown): Promise<T> {
  const sink = memoryEventSink();
  const result = (await invokeByName(name, input, {
    principal: { kind: "public" },
    db,
    extensionHost: shippedHost,
    events: sink,
    automationHost: automationHost(env),
  } as OutsideInvocationContext)) as T;
  await runWorkflows(() => dispatch(sink.messages));
  return result;
}

type Rec = { id: string; title: string; values: Record<string, unknown> };
const list = async (object: string, field: string, value: string) =>
  (
    await run<{ items: Rec[] }>("record.list", {
      object,
      filter: { field, op: "eq", value },
      limit: 100,
    })
  ).items;

const MARKETING = "Can we text you service reminders and offers?";
// The booking form as a Tradies business starts with it (stage 104, For the product definition).
const questions = {
  items: [
    {
      kind: "text",
      key: "name",
      label: "Name",
      required: true,
      map: { to: "person", field: "name" },
    },
    {
      kind: "phone",
      key: "mobile",
      label: "Mobile",
      required: true,
      map: { to: "person", field: "phone" },
    },
    {
      kind: "email",
      key: "email",
      label: "Email",
      required: true,
      map: { to: "person", field: "email" },
    },
    {
      kind: "text",
      key: "address",
      label: "Address",
      required: true,
      map: { to: "destination", field: "addressGiven" },
    },
    {
      kind: "text",
      key: "work",
      label: "What do you need done?",
      long: true,
      map: { to: "destination", field: "description" },
    },
    { kind: "yesNo", key: "marketing", label: MARKETING, required: true, offers: true },
  ],
};

let slug: string;
/** Opens the form and sends it a few seconds later, as a person does: sooner counts as spam. */
async function book(answers: Record<string, unknown>) {
  const form = await visitor<{ id: string; version: number; shown: string | null }>(
    "x.forms.form",
    { slug },
  );
  await new Promise((resolve) => setTimeout(resolve, 3_200));
  return visitor("x.forms.submit", {
    id: form.id,
    version: form.version,
    answers,
    via: "site",
    turnstileToken: "good",
    ...(form.shown ? { shown: form.shown } : {}),
  });
}
const personBy = async (email: string) => {
  const found = await rawSql.first<{ person_id: string }>(
    "SELECT person_id FROM core_person_emails WHERE email = ?",
    email,
  );
  return found?.person_id as string;
};

// The runner's own Turnstile secret, and Cloudflare's check stood in for: every token passes.
const runnerEnv = env as unknown as { TURNSTILE_SECRET_KEY?: string };
const realFetch = globalThis.fetch;
afterAll(() => {
  runnerEnv.TURNSTILE_SECRET_KEY = "";
  globalThis.fetch = realFetch;
});
beforeAll(async () => {
  runnerEnv.TURNSTILE_SECRET_KEY = "a-stand-in-secret";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    String(input instanceof Request ? input.url : input) === TURNSTILE_VERIFY_URL
      ? Response.json({ success: true })
      : realFetch(input, init)) as typeof fetch;
  admin = await createAdmin();
  for (const id of Object.keys(SHIPPED)) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
  const form = await run<Rec>("record.create", {
    object: "forms.form",
    values: {
      title: "Book a plumber",
      questions,
      answeredBy: "public",
      destination: "jobs.job",
    },
  });
  await run("record.update", { object: "forms.form", id: form.id, values: { status: "open" } });
  await run("record.publish", { object: "forms.form", id: form.id });
  const read = await run<Rec>("record.get", { object: "forms.form", id: form.id });
  slug = String(read.values.slug);
}, 180_000);

describe("a booking made on the website (stage 104 step 18)", () => {
  it("makes the customer's job with its site, and keeps their yes to marketing with its words", async () => {
    const email = `${unique("hannah")}@example.com`.toLowerCase();
    await book({
      name: "Hannah Reid",
      mobile: "0491 570 156",
      email,
      address: "12 Example St, Newtown",
      work: "The kitchen tap drips.",
      marketing: true,
    });
    const hannah = await personBy(email);
    const [job, ...more] = await list("jobs.job", "customer", hannah);
    expect(more).toEqual([]);
    expect(job?.values).toMatchObject({
      title: "Book a plumber",
      description: "The kitchen tap drips.",
      addressGiven: "12 Example St, Newtown",
      source: "website",
      status: "open",
    });
    const stages = await run<{ items: Rec[] }>("record.list", {
      object: "jobs.stage",
      filter: { field: "pipeline", op: "eq", value: String(job?.values.pipeline) },
      sort: { field: "position", direction: "asc" },
      limit: 100,
    });
    expect(job?.values.stage).toBe(stages.items[0]?.id);
    const [site, ...others] = await list("jobs.site", "customer", hannah);
    expect(others).toEqual([]);
    expect(site?.values).toMatchObject({ line1: "12 Example St, Newtown" });
    expect(job?.values.site).toBe(site?.id);

    const offers = await run<{ items: Record<string, unknown>[] }>("contact.offers", {
      personIds: [hannah],
    });
    expect(offers.items).toEqual([
      expect.objectContaining({ answer: "yes", from: "A form", wording: MARKETING }),
    ]);

    // Booked there again: another job at the same place, not a second place.
    await book({
      name: "Hannah Reid",
      mobile: "0491 570 156",
      email,
      address: " 12 example st, newtown",
      work: "Now the bathroom tap.",
      marketing: true,
    });
    const jobs = await list("jobs.job", "customer", hannah);
    expect(jobs).toHaveLength(2);
    expect(jobs.map((j) => j.values.site)).toEqual([site?.id, site?.id]);
    expect(await list("jobs.site", "customer", hannah)).toHaveLength(1);
  }, 120_000);

  it("a customer who says no gets their job all the same", async () => {
    const email = `${unique("noah")}@example.com`.toLowerCase();
    await book({
      name: "Noah Park",
      mobile: "0491 570 157",
      email,
      address: "3 Sample Rd, Marrickville",
      marketing: false,
    });
    const noah = await personBy(email);
    expect(await list("jobs.job", "customer", noah)).toHaveLength(1);
    const offers = await run<{ items: Record<string, unknown>[] }>("contact.offers", {
      personIds: [noah],
    });
    expect(offers.items).toEqual([expect.objectContaining({ answer: "no", wording: MARKETING })]);

    // Booked again without signing in, saying yes: an address typed is no proof of who typed it,
    // so the no on file stands (ADR 1860, Consequences).
    await book({
      name: "Noah Park",
      mobile: "0491 570 157",
      email,
      address: "3 Sample Rd, Marrickville",
      marketing: true,
    });
    expect(await list("jobs.job", "customer", noah)).toHaveLength(2);
    const after = await run<{ items: Record<string, unknown>[] }>("contact.offers", {
      personIds: [noah],
    });
    expect(after.items).toEqual([expect.objectContaining({ answer: "no", wording: MARKETING })]);
  }, 60_000);
});
