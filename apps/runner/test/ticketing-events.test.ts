// Stage 183: the Ticketing pack's tools and automations for events people book by name, in the real
// host: what a buyer is shown and books, "Tell me", the list at the door, a message to everyone
// going, and calling an event off. Money and rules are the host's (packages/core,
// events-for-members.test.ts).
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  jobsEventSink,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runTimedMovesDue,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, db, host, newCustomer, run, unique } from "./helpers.ts";
import { fastEngines, waitWithJobs } from "./jobs.ts";
import { packFiles } from "./pack-files.ts";

const PACKS = ["ticketing", "community"];
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((one) => !PACKS.includes(one.id)),
    ...PACKS.map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    PACKS.includes(id)
      ? host.commit({
          id,
          files: packFiles(id),
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};
const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const EVENT = "ticketing.event";
const TYPE = "ticketing.tickettype";
const TICKET = "ticketing.ticket";
const ASK = "ticketing.ask";
const DAY = 86_400_000;

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  blobs: blobStore(env),
  extensionHost: shippedHost,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
});
const customer = async (label: string) =>
  as((await newCustomer(staff(), label, { domain: "buyers.test" })).principal);
/** The host's minute, whose changes start automations as they do when it is live. */
const timedMoves = (options: { clock?: () => Date } = {}) =>
  runTimedMovesDue(db, { ...options, events: jobsEventSink(jobScopeOf(env)) });
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;

async function onSale(type: Record<string, unknown> = {}, event: Record<string, unknown> = {}) {
  const id = await create(EVENT, {
    name: unique("Barbecue"),
    timezone: "Australia/Sydney",
    startsAt: inDays(30),
    endsAt: inDays(30.1),
    ...event,
  });
  const typeId = await create(TYPE, { event: id, name: "Entry", price: 15, ...type });
  await run("record.update", { object: EVENT, id, values: { status: "on_sale" } }, staff());
  return { event: id, type: typeId };
}

interface Shown {
  most: Record<string, number | null>;
  cause: string | null;
  ticketTypes: {
    id: string;
    members: number | null;
    yours: number | null;
    opensAt: string | null;
    pullOut: { gives: string; part: number }[] | null;
    payWhat: unknown;
    asked: boolean;
  }[];
}
const shown = async (event: string, ctx: OutsideInvocationContext) =>
  (await run<{ events: Shown[] }>("x.ticketing.eventsOnSale", { event }, ctx)).events[0] as Shown;

async function book(
  ctx: OutsideInvocationContext,
  type: string,
  people: unknown[],
): Promise<{ id: string; total: number }> {
  const order = await run<{ id: string; total: number }>(
    "x.ticketing.orderStart",
    { lines: [{ ticketTypeId: type, people }] },
    ctx,
  );
  const { url } = await run<{ url: string }>(
    "order.checkout",
    { id: order.id, returnUrl: "https://gym.test/thanks" },
    ctx,
  );
  if (order.total) {
    await runner.gatekeeperFetch(
      "payments",
      new Request(url, {
        method: "POST",
        body: new URLSearchParams({ outcome: "pay" }),
        redirect: "manual",
      }),
    );
  }
  await waitWithJobs(
    async () =>
      expect((await run<{ state: string }>("order.get", { id: order.id }, staff())).state).toBe(
        "paid",
      ),
    { timeout: 20_000 },
  );
  return order;
}
const sentOf = async (kind: string) =>
  (
    await rawSql.all<{ status: string }>(
      "SELECT status FROM core_routine_mail WHERE kind = ?",
      `ticketing.${kind}`,
    )
  ).map((row) => row.status);

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await run("extension.install", { id: "ticketing", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  const connect = async (vendor: string, url: string) => {
    await run("integration.setVendor", { vendor, enabled: true }, staff());
    const { connection } = await run<{ connection: { id: string } }>(
      "connection.create",
      { vendor, scope: "org" },
      staff(),
    );
    await run("connection.bindResource", { id: connection.id, url }, staff());
    return connection.id;
  };
  await connect("payments", "payments://merchant/fake");
  const mail = await connect(
    "email-send",
    `email-send://sender/${encodeURIComponent("events@example.com")}`,
  );
  await run("routineMail.settings.update", { packs: { ticketing: true } }, staff());
  for (const name of ["canBookNow", "eventMessage", "eventCalledOff"]) {
    await run(
      "automation.bindConnection",
      { id: `ticketing.${name}`, slot: "mail", connectionId: mail },
      staff(),
    );
  }
}, 120_000);

describe("what a buyer is shown", () => {
  it("the price, the limits, and what giving a place up gives back", async () => {
    const { event, type } = await onSale({ memberPrice: 0 }, { cause: "Harbour Rescue" });
    const seen = await shown(event, await customer("looks"));
    expect(seen).toMatchObject({
      cause: "Harbour Rescue",
      most: { each: 1, booking: 6, guests: 5 },
    });
    expect(seen.ticketTypes).toEqual([
      expect.objectContaining({
        id: type,
        members: 0,
        yours: 1500,
        opensAt: null,
        payWhat: null,
        asked: false,
      }),
    ]);
    expect(seen.ticketTypes[0]?.pullOut?.map((step) => [step.gives, step.part])).toEqual([
      ["money", 100],
      ["credit", 100],
      ["nothing", 0],
    ]);
  });
});

describe("tell me", () => {
  const states = async (type: string) =>
    (
      await run<{ items: { values: { state: string } }[] }>(
        "record.list",
        { object: ASK, filter: { field: "tickettype", op: "eq", value: type } },
        staff(),
      )
    ).items.map((one) => one.values.state);

  it("is asked once, taken back, and told once when a place comes free", async () => {
    await using _fast = fastEngines();
    const { event, type } = await onSale({ places: 1, price: 0 });
    const going = await customer("going");
    const wants = await customer("wants");
    const order = await book(going, type, [{}]);
    const ask = (on = true) => run("x.ticketing.tellMe", { ticketTypeId: type, on }, wants);
    expect(await ask()).toEqual({ asked: true });
    expect(await ask()).toEqual({ asked: true });
    expect(await states(type)).toEqual(["waiting"]);
    expect((await shown(event, wants)).ticketTypes[0]?.asked).toBe(true);
    expect(await ask(false)).toEqual({ asked: false });
    expect(await states(type)).toEqual(["stopped"]);
    await ask();
    await timedMoves();
    expect((await states(type)).sort()).toEqual(["stopped", "waiting"]);
    // The one going gives their place up.
    const { people } = await run<{ people: { record: { id: string } }[] }>(
      "order.people",
      { orderId: order.id },
      going,
    );
    await run(
      "order.pullOut",
      {
        object: TICKET,
        id: people[0]?.record.id,
        expect: { gives: "nothing", amount: 0 },
      },
      going,
    );
    await timedMoves();
    expect((await states(type)).sort()).toEqual(["stopped", "told"]);
    await waitWithJobs(async () => expect(await sentOf("canBook")).toEqual(["sent"]), {
      timeout: 30_000,
    });
    await timedMoves();
    expect((await states(type)).sort()).toEqual(["stopped", "told"]);
  });

  it("waits for the day it goes on sale", async () => {
    const opens = inDays(3);
    const { type } = await onSale({ onSaleFrom: opens });
    await run("x.ticketing.tellMe", { ticketTypeId: type }, await customer("early"));
    expect(await states(type)).toEqual(["soon"]);
    await timedMoves();
    expect(await states(type)).toEqual(["soon"]);
    await timedMoves({ clock: () => new Date(Date.parse(opens) + 60_000) });
    expect(await states(type)).toEqual(["told"]);
  });
});

describe("the gym's side", () => {
  interface Listed {
    people: { ticketId: string; name: string; toSign: boolean; cameAt: string | null }[];
    waiting: number;
  }

  it("lists who is coming by name, ticks them in, writes to them, and calls it off", async () => {
    await using _fast = fastEngines();
    const { event, type } = await onSale();
    const buyer = await customer("group");
    const order = await book(buyer, type, [{}, { name: "Sam Example" }]);
    const given = await create(TICKET, { event, tickettype: type });
    const list = () => run<Listed>("x.ticketing.whoIsComing", { eventId: event }, staff());
    const before = await list();
    expect(before.people).toHaveLength(3);
    const sam = before.people.find((one) => one.name === "Sam Example");
    expect(sam).toMatchObject({ toSign: true, cameAt: null });
    expect(await run("x.ticketing.checkIn", { ticketId: sam?.ticketId }, staff())).toMatchObject({
      accepted: true,
    });
    expect(
      (await list()).people.find((one) => one.ticketId === sam?.ticketId)?.cameAt,
    ).toBeTruthy();
    await run("x.ticketing.undoCheckIn", { ticketId: sam?.ticketId }, staff());

    await run(
      "x.ticketing.messageEveryone",
      { eventId: event, message: "Come in by the back gate." },
      staff(),
    );
    // Sam gave no address, so only the buyer has it.
    await waitWithJobs(async () => expect(await sentOf("eventMessage")).toContain("sent"), {
      timeout: 30_000,
    });

    // Called off once people are in: those ticked in are told, and paid back, like the rest.
    for (const ticketId of [sam?.ticketId, given]) {
      expect(await run("x.ticketing.checkIn", { ticketId }, staff())).toMatchObject({
        accepted: true,
      });
    }
    await run("x.ticketing.callOff", { eventId: event, reason: "It's too wet." }, staff());
    await waitWithJobs(
      async () => {
        const { items } = await run<{ items: { id: string; values: { state: string } }[] }>(
          "record.list",
          { object: TICKET, filter: { field: "event", op: "eq", value: event } },
          staff(),
        );
        expect(items.map((one) => one.values.state)).toEqual(["void", "void", "void"]);
        expect(items.map((one) => one.id)).toContain(given);
        expect(await sentOf("eventOff")).toContain("sent");
      },
      { timeout: 30_000 },
    );
    const back = await rawSql.all<{ gives: string; amount: number; why: string }>(
      "SELECT gives, amount, why FROM core_pull_out WHERE order_id = ?",
      order.id,
    );
    expect(back.map((row) => [row.gives, Number(row.amount), row.why])).toEqual([
      ["money", 1500, "called_off"],
      ["money", 1500, "called_off"],
    ]);
    expect((await list()).people).toEqual([]);
  });
});

describe("an event's group chat", () => {
  it("is whoever has a ticket, and a child's parent once they give their own up", async () => {
    await run("extension.install", { id: "community", shipped: true }, staff());
    await refreshSchemaRegistry(db.query);
    const priya = { ...(await customer("priya")), events: jobsEventSink(jobScopeOf(env)) };
    const parent = (priya.principal as CustomerPrincipal).personId;
    const { id: leo } = await run<{ id: string }>("person.create", { givenName: "Leo" }, staff());
    await run(
      "person.birthDate.set",
      { personId: leo, birthDate: `${new Date().getUTCFullYear() - 9}-01-01` },
      staff(),
    );
    await run("person.link.add", { guardianId: parent, dependantId: leo }, staff());
    const { event, type } = await onSale({ price: 0 });
    const group = await create("community.group", { name: "Fun day", people: "rule", event });
    const members = async () =>
      (
        await run<{ items: { values: Record<string, unknown> }[] }>(
          "record.list",
          { object: "community.member", filter: { field: "group", op: "eq", value: group } },
          staff(),
        )
      ).items.map(({ values }) => [values.person, values.state, values.forChild ?? null]);
    // A change to a record starts what follows it up to half a minute later.
    const becomes = (rows: unknown[]) =>
      waitWithJobs(async () => expect(await members()).toEqual(rows), { timeout: 45_000 });
    const ticket = async (order: { id: string }) =>
      (
        await run<{ people: { record: { id: string } }[] }>(
          "order.people",
          { orderId: order.id },
          priya,
        )
      ).people[0]?.record.id as string;
    const giveUp = async (id: string) => {
      const { gives, amount } = await run<{ gives: string; amount: number }>(
        "order.pullOutQuote",
        { object: TICKET, id },
        priya,
      );
      await run("order.pullOut", { object: TICKET, id, expect: { gives, amount } }, priya);
    };

    // Hers, then her son's on another order. She gives hers up and is there for him alone.
    const hers = await ticket(await book(priya, type, [{}]));
    await becomes([[parent, "in", null]]);
    await book(priya, type, [{ personId: leo }]);
    await giveUp(hers);
    await becomes([[parent, "in", [leo]]]);
  }, 120_000);
});
