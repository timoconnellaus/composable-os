// Stage 103 step 1: the Pipelines pack in the test host. The host's own half (the follow-ups a
// step sends, who may be texted) is tested in packages/core; here `followUp.start` and
// `followUp.stop` are recorded, so each test says which card the pack told the host about.
import { createTestHost, type TestHostOptions } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";
import { cardGroupKey, FOLLOW_UP_AFTER, STARTERS, stepPlanKey } from "../starters.ts";
import { quietFor } from "../tools.ts";

type Row = { id: string } & Record<string, unknown>;

const PIPELINE: Row = { id: "pip_1", name: "Enquiries", position: 1 };
const STEPS: Row[] = [
  {
    id: "stp_new",
    name: "New",
    pipeline: "pip_1",
    position: 1,
    type: "open",
    movesOn: "hand",
    quietDays: 2,
  },
  {
    id: "stp_contacted",
    name: "Contacted",
    pipeline: "pip_1",
    position: 2,
    type: "open",
    movesOn: "hand",
    quietDays: 5,
  },
  {
    id: "stp_trial",
    name: "Trial booked",
    pipeline: "pip_1",
    position: 3,
    type: "open",
    movesOn: "trialBooked",
    quietDays: 0,
  },
  {
    id: "stp_came",
    name: "Came to trial",
    pipeline: "pip_1",
    position: 4,
    type: "open",
    movesOn: "trialAttended",
    quietDays: 3,
  },
  {
    id: "stp_joined",
    name: "Joined",
    pipeline: "pip_1",
    position: 101,
    type: "won",
    movesOn: "joined",
    quietDays: 0,
  },
  {
    id: "stp_notnow",
    name: "Not now",
    pipeline: "pip_1",
    position: 102,
    type: "lost",
    movesOn: "hand",
    quietDays: 0,
  },
];
const WIN_BACK: Row[] = [
  { id: "pip_2", name: "Win back", position: 2 },
  {
    id: "stp_ended",
    name: "Membership ended",
    pipeline: "pip_2",
    position: 1,
    type: "open",
    movesOn: "membershipEnded",
    quietDays: 0,
  },
  {
    id: "stp_back",
    name: "Back",
    pipeline: "pip_2",
    position: 101,
    type: "won",
    movesOn: "joined",
    quietDays: 0,
  },
];
const SOURCES: Row[] = [
  { id: "src_walkin", name: "Walk-in", how: "staff", start: "stp_new", position: 1 },
  { id: "src_referral", name: "Referral", how: "staff", start: null, position: 2 },
];
const NOAH: Row = {
  id: "per_noah",
  displayName: "Noah Kelly",
  givenName: "Noah",
  primaryEmail: "noah@example.com",
  primaryPhone: "0400 000 001",
};

function host(extra: Record<string, Row[]> = {}, people: Row[] = [NOAH]) {
  const followUps: { operation: string; input: Record<string, unknown> }[] = [];
  const activities: Record<string, unknown>[] = [];
  let made = 0;
  const options: TestHostOptions = {
    records: {
      person: people,
      "pipelines.pipeline": [PIPELINE, WIN_BACK[0] as Row],
      "pipelines.step": [...STEPS, ...(WIN_BACK.slice(1) as Row[])],
      "pipelines.source": SOURCES,
      ...extra,
    },
    operations: {
      "followUp.start": (input) => {
        followUps.push({ operation: "start", input });
        return { started: 1 };
      },
      "followUp.stop": (input) => {
        followUps.push({ operation: "stop", input });
        return { stopped: 0 };
      },
      "followUp.forGroups": (input) => ({
        groups: (input.groups as string[]).map((group) => ({
          group,
          next: followUps.some((f) => f.operation === "start" && f.input.group === group)
            ? { id: "fup_1", kind: "text", dueAt: "2026-12-23T00:00:00.000Z", held: false }
            : null,
          coming: 1,
          replied: false,
        })),
        people: [],
      }),
      "activity.log": (input) => {
        activities.push(input);
        return { id: `act_${activities.length}` };
      },
      "activity.listForRecord": (input) => ({
        items: activities
          .filter((a) => (a.links as { id: string }[]).some((l) => l.id === input.recordId))
          .map((a, i) => ({
            id: `act_${i}`,
            type: a.type,
            subject: a.subject ?? null,
            body: a.body ?? null,
            payload: {},
            occurredAt: "2026-12-22T00:00:00.000Z",
            authorName: "Admin",
          })),
      }),
    },
  };
  const test = createTestHost(extension, options);
  const personRows = () => [...(test.records.get("person")?.values() ?? [])];
  // People keep their own operations in the host, answered here as the host answers them.
  Object.assign(options.operations as object, {
    "person.list": (input: Record<string, unknown>) => {
      const filter = input.filter as { value: string[] };
      return { items: personRows().filter((p) => filter.value.includes(p.id)), nextCursor: null };
    },
    "person.get": (input: Record<string, unknown>) =>
      personRows().find((p) => p.id === input.id) ?? null,
    "person.create": (input: Record<string, unknown>) => {
      const emails = (input.emails as { email: string }[] | undefined) ?? [];
      const holder = personRows().find((p) => emails.some((e) => e.email === p.primaryEmail));
      if (holder) {
        const error = new Error("Email already belongs to another person") as Error & {
          code: string;
          details: unknown;
        };
        error.code = "conflict";
        error.details = { taken: [{ personId: holder.id }] };
        throw error;
      }
      made += 1;
      const row = { id: `per_new${made}`, displayName: String(input.givenName), ...input };
      test.records.get("person")?.set(row.id, row);
      return row;
    },
  });
  return { test, followUps, activities };
}

const cards = (h: ReturnType<typeof host>) => [
  ...(h.test.records.get("pipelines.card")?.values() ?? []),
];

describe("pipelines (test host)", () => {
  it("passes the contract checks", () => {
    const { test } = host();
    expect(test.issues).toEqual([]);
    expect(test.manifest.objects.card?.unique).toEqual([{ fields: ["person", "pipeline"] }]);
    expect(test.manifest.objects.card?.stages).toMatchObject({ field: "step", status: "status" });
  });

  it("ships starters whose follow-ups use only the offered delays", () => {
    const delays = new Set<number>(FOLLOW_UP_AFTER.map((d) => d.minutes));
    for (const starter of Object.values(STARTERS)) {
      expect(starter.steps.length).toBeGreaterThan(0);
      expect(starter.ends.length).toBeGreaterThan(0);
      for (const step of starter.steps) {
        for (const followUp of step.followUps ?? []) expect(delays.has(followUp.after)).toBe(true);
      }
    }
  });

  it("adds an enquiry for someone on file and starts the step's follow-ups", async () => {
    const h = host();
    const added = await h.test.runTool<{ cardId: string; cardCreated: boolean; step: string }>(
      "cardAdd",
      { personId: "per_noah", sourceId: "src_walkin", note: "Asked about mornings" },
    );
    expect(added).toMatchObject({ cardCreated: true, step: "New", personCreated: false });
    const [card] = cards(h);
    expect(card).toMatchObject({
      person: "per_noah",
      pipeline: "pip_1",
      step: "stp_new",
      status: "open",
      source: "src_walkin",
      note: "Asked about mornings",
      round: 1,
      owner: "usr_admin",
    });
    expect(h.followUps).toEqual([
      {
        operation: "start",
        input: expect.objectContaining({
          plan: stepPlanKey("stp_new"),
          group: cardGroupKey(added.cardId, 1),
          personId: "per_noah",
          label: "New",
          about: "Enquiries",
        }),
      },
    ]);
    expect(h.test.records.get("person")?.get("per_noah")?.["pipelines.sources"]).toEqual([
      "src_walkin",
    ]);
  });

  it("keeps one card per person on a pipeline: a second enquiry moves it", async () => {
    const h = host();
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_1" });
    const again = await h.test.runTool<{ cardCreated: boolean }>("cardAdd", {
      personId: "per_noah",
      stepId: "stp_contacted",
    });
    expect(again.cardCreated).toBe(false);
    expect(cards(h)).toHaveLength(1);
    expect(cards(h)[0]).toMatchObject({ step: "stp_contacted" });
  });

  it("takes whoever holds the email as the person", async () => {
    const h = host();
    const added = await h.test.runTool<{ personId: string; personCreated: boolean }>("cardAdd", {
      person: { firstName: "Noah", email: "noah@example.com" },
      sourceId: "src_referral",
    });
    // Referral starts nobody on a pipeline: the person is on file with their source only.
    expect(added).toMatchObject({ personId: "per_noah", personCreated: false, cardId: null });
    expect(cards(h)).toHaveLength(0);
  });

  it("refuses a new person with no way to reach them", async () => {
    const h = host();
    await expect(
      h.test.runTool("cardAdd", { person: { firstName: "Mia" }, pipelineId: "pip_1" }),
    ).rejects.toThrow(/one way to reach them/);
  });

  it("moves a card by hand, stops at an ending and starts a new round when it comes back", async () => {
    const h = host();
    const { cardId } = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_noah",
      pipelineId: "pip_1",
    });
    const moved = await h.test.runTool<{ from: string; moved: boolean }>("cardMove", {
      cardId,
      stepId: "stp_contacted",
    });
    expect(moved).toMatchObject({ from: "stp_new", moved: true });
    await h.test.runTool("cardMove", { cardId, stepId: "stp_notnow" });
    expect(cards(h)[0]).toMatchObject({ status: "lost", movedBy: "hand" });
    expect(cards(h)[0]?.closedAt).toBeTruthy();
    await h.test.runTool("cardMove", { cardId, stepId: "stp_new" });
    expect(cards(h)[0]).toMatchObject({ status: "open", round: 2, closedAt: null });
    expect(
      h.followUps.map((f) => [f.operation, f.input.group, f.input.plan ?? f.input.reason]),
    ).toEqual([
      ["start", cardGroupKey(cardId, 1), stepPlanKey("stp_new")],
      ["start", cardGroupKey(cardId, 1), stepPlanKey("stp_contacted")],
      ["stop", cardGroupKey(cardId, 1), "ended"],
      ["start", cardGroupKey(cardId, 2), stepPlanKey("stp_new")],
    ]);
    // Moving to the step it is on does nothing.
    const same = await h.test.runTool<{ moved: boolean }>("cardMove", {
      cardId,
      stepId: "stp_new",
    });
    expect(same.moved).toBe(false);
    expect(h.followUps).toHaveLength(4);
  });

  it("refuses a step of another pipeline", async () => {
    const h = host();
    const { cardId } = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_noah",
      pipelineId: "pip_1",
    });
    await expect(h.test.runTool("cardMove", { cardId, stepId: "stp_ended" })).rejects.toThrow(
      /another pipeline/,
    );
  });

  it("logs a call, keeps a note and shows both in the card's history", async () => {
    const h = host();
    const { cardId } = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_noah",
      pipelineId: "pip_1",
    });
    await h.test.runTool("contactLog", { cardId, kind: "call", words: "Left a voicemail" });
    await h.test.runTool("cardUpdate", { cardId, note: "Prefers evenings", ownerId: null });
    expect(cards(h)[0]).toMatchObject({
      lastContactKind: "call",
      note: "Prefers evenings",
      owner: null,
    });
    expect(cards(h)[0]?.lastContactAt).toBeTruthy();
    const read = await h.test.runTool<{
      card: { person: { name: string; mobile: string }; note: string };
      history: { kind: string; words: string }[];
      steps: unknown[];
    }>("card", { cardId });
    expect(read.card.person).toMatchObject({ name: "Noah Kelly", mobile: "0400 000 001" });
    expect(read.history.map((x) => [x.kind, x.words])).toEqual([
      ["call", "Called: Left a voicemail"],
      ["note", "Prefers evenings"],
    ]);
    expect(read.steps).toHaveLength(6);
  });

  it("reads the board: steps in order then endings, with every open card", async () => {
    const h = host();
    await h.test.runTool("cardAdd", { personId: "per_noah", sourceId: "src_walkin" });
    const board = await h.test.runTool<{
      pipelines: { name: string }[];
      pipeline: { steps: { name: string }[] };
      cards: { person: { name: string }; source: string; stepId: string }[];
    }>("board", {});
    expect(board.pipelines.map((p) => p.name)).toEqual(["Enquiries", "Win back"]);
    expect(board.pipeline.steps.map((s) => s.name)).toEqual([
      "New",
      "Contacted",
      "Trial booked",
      "Came to trial",
      "Joined",
      "Not now",
    ]);
    expect(board.cards).toEqual([
      expect.objectContaining({
        person: expect.objectContaining({ name: "Noah Kelly" }),
        source: "Walk-in",
        stepId: "stp_new",
        // What the host has lined up for it, and it reached its step just now: not quiet.
        next: expect.objectContaining({ kind: "text", held: false }),
        replied: false,
        quietDays: null,
      }),
    ]);
    const list = await h.test.runTool<{ items: { name: string; open: number }[] }>("pipelines", {});
    expect(list.items.map((p) => [p.name, p.open])).toEqual([
      ["Enquiries", 1],
      ["Win back", 0],
    ]);
  });

  it("saves a pipeline as a whole and refuses to remove a step cards are on", async () => {
    const h = host();
    const made = await h.test.runTool<{
      id: string;
      steps: { id: string; name: string; type: string }[];
    }>("pipelineSave", {
      name: "Online coaching",
      steps: [{ name: "Enquiry" }, { name: "Plan sent", quietDays: 3 }],
      ends: [{ name: "Signed up", type: "won", movesOn: "joined" }, { name: "Not a fit" }],
    });
    expect(made.steps.map((s) => [s.name, s.type])).toEqual([
      ["Enquiry", "open"],
      ["Plan sent", "open"],
      ["Signed up", "won"],
      ["Not a fit", "lost"],
    ]);
    const [enquiry, planSent, signedUp, notAFit] = made.steps;
    await h.test.runTool("cardAdd", { personId: "per_noah", stepId: enquiry?.id });
    const without = {
      id: made.id,
      name: "Online coaching",
      steps: [{ id: planSent?.id, name: "Plan sent", quietDays: 3 }],
      ends: [
        { id: signedUp?.id, name: "Signed up", type: "won", movesOn: "joined" },
        { id: notAFit?.id, name: "Not a fit" },
      ],
    };
    await expect(h.test.runTool("pipelineSave", without)).rejects.toThrow(
      /Move the cards on Enquiry/,
    );
    await h.test.runTool("cardMove", { cardId: cards(h)[0]?.id, stepId: planSent?.id });
    const saved = await h.test.runTool<{ steps: { name: string }[] }>("pipelineSave", without);
    expect(saved.steps.map((s) => s.name)).toEqual(["Plan sent", "Signed up", "Not a fit"]);
  });

  it("lists sources with where people start, and saves one", async () => {
    const h = host();
    const made = await h.test.runTool<{ id: string }>("sourceSave", { name: "Open day" });
    await h.test.runTool("sourceSave", { id: made.id, startStepId: "stp_new" });
    const list = await h.test.runTool<{
      items: { name: string; how: string; startStepId: string | null }[];
    }>("sources", {});
    expect(list.items.map((s) => [s.name, s.how, s.startStepId])).toEqual([
      ["Walk-in", "staff", "stp_new"],
      ["Referral", "staff", null],
      ["Open day", "staff", "stp_new"],
    ]);
  });

  it("works out a campaign's people from open cards only", async () => {
    const h = host({}, [NOAH, { id: "per_mia", displayName: "Mia Chen", givenName: "Mia" }]);
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_1" });
    const mia = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_mia",
      pipelineId: "pip_1",
    });
    await h.test.runTool("cardMove", { cardId: mia.cardId, stepId: "stp_notnow" });
    const found = await h.test.runTool<{ people: { name: string; about: string }[] }>("audience", {
      pipelineId: "pip_1",
    });
    expect(found.people).toEqual([
      expect.objectContaining({ name: "Noah Kelly", about: "Enquiries: New" }),
    ]);
  });

  it("marks a card quiet only after its step's days without contact", () => {
    const step = { quietDays: 2, type: "open" as const };
    const card = {
      stepSince: "2026-12-10T00:00:00.000Z",
      lastContactAt: null,
      status: "open" as const,
    };
    expect(quietFor(card, step, "2026-12-11T12:00:00.000Z")).toBeNull();
    expect(quietFor(card, step, "2026-12-13T00:00:00.000Z")).toMatchObject({ days: 3 });
    // A logged contact, a staff text or a reply each start the count again.
    expect(
      quietFor(
        { ...card, lastContactAt: "2026-12-12T00:00:00.000Z" },
        step,
        "2026-12-13T00:00:00.000Z",
      ),
    ).toBeNull();
    expect(
      quietFor(card, step, "2026-12-13T00:00:00.000Z", { lastReplyAt: "2026-12-12T09:00:00.000Z" }),
    ).toBeNull();
    // A step set to Never, and a card that ended, are never quiet.
    expect(quietFor(card, { quietDays: 0, type: "open" }, "2026-12-30T00:00:00.000Z")).toBeNull();
    expect(quietFor({ ...card, status: "lost" }, step, "2026-12-30T00:00:00.000Z")).toBeNull();
  });
});

describe("pipelines automations (test host)", () => {
  it("cardAdded lines up the follow-ups of a card made outside the tools, once", async () => {
    const h = host({
      "pipelines.card": [
        { id: "crd_1", person: "per_noah", pipeline: "pip_1", step: "stp_new", status: "open" },
      ],
    });
    const run = await h.test.runAutomation("cardAdded", {
      record: { object: "pipelines.card", id: "crd_1" },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(h.followUps).toHaveLength(1);
    expect(cards(h)[0]?.stepSince).toBeTruthy();
    await h.test.runAutomation("cardAdded", { record: { object: "pipelines.card", id: "crd_1" } });
    expect(h.followUps).toHaveLength(1);
  });

  it("cardMoved follows a move made on the record itself", async () => {
    const h = host({
      "pipelines.card": [
        {
          id: "crd_1",
          person: "per_noah",
          pipeline: "pip_1",
          step: "stp_contacted",
          status: "open",
          stepSince: "2026-12-01T00:00:00.000Z",
          followedStep: "stp_new:1",
          round: 1,
          movedBy: "trialBooked",
        },
      ],
    });
    const run = await h.test.runAutomation("cardMoved", {
      record: { object: "pipelines.card", id: "crd_1" },
      change: {
        action: "updated",
        diff: { step: { before: "stp_new", after: "stp_contacted" } },
      },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({ movedBy: "hand", followedStep: "stp_contacted:1" });
    expect(cards(h)[0]?.stepSince).not.toBe("2026-12-01T00:00:00.000Z");
    expect(h.followUps).toEqual([
      {
        operation: "start",
        input: expect.objectContaining({ plan: stepPlanKey("stp_contacted") }),
      },
    ]);
  });

  it("a class booking moves a card forward to the trial step, never back", async () => {
    const h = host({
      "bookings.booking": [{ id: "bkg_1", person: "per_noah", state: "booked" }],
    });
    const { cardId } = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_noah",
      pipelineId: "pip_1",
    });
    const run = await h.test.runAutomation("classBooked", {
      record: { object: "bookings.booking", id: "bkg_1" },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({
      step: "stp_trial",
      movedBy: "trialBooked",
      movedWhy: "Booked a class",
    });
    // Ticked off at the class: on to Came to trial.
    h.test.records
      .get("bookings.booking")
      ?.set("bkg_1", { id: "bkg_1", person: "per_noah", state: "attended" });
    await h.test.runAutomation("classAttended", {
      record: { object: "bookings.booking", id: "bkg_1" },
    });
    expect(cards(h)[0]).toMatchObject({ step: "stp_came", movedBy: "trialAttended" });
    // A second booking does not take the card back to Trial booked.
    h.test.records
      .get("bookings.booking")
      ?.set("bkg_2", { id: "bkg_2", person: "per_noah", state: "booked" });
    await h.test.runAutomation("classBooked", {
      record: { object: "bookings.booking", id: "bkg_2" },
    });
    expect(cards(h)[0]).toMatchObject({ id: cardId, step: "stp_came" });
  });

  it("a booking starts no card for someone with none", async () => {
    const h = host({
      "bookings.booking": [{ id: "bkg_1", person: "per_noah", state: "booked" }],
    });
    await h.test.runAutomation("classBooked", {
      record: { object: "bookings.booking", id: "bkg_1" },
    });
    expect(cards(h)).toHaveLength(0);
  });

  it("a membership ends the enquiry as Joined, and its ending starts a win-back card", async () => {
    const h = host({
      "memberships.membership": [{ id: "mem_1", person: "per_noah", status: "active" }],
    });
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_1" });
    const joined = await h.test.runAutomation("membershipStarted", {
      record: { object: "memberships.membership", id: "mem_1" },
    });
    expect(joined.error).toBeNull();
    expect(joined.undeclared).toEqual([]);
    expect(cards(h)).toHaveLength(1);
    expect(cards(h)[0]).toMatchObject({ step: "stp_joined", status: "won", movedBy: "joined" });
    expect(h.followUps.at(-1)).toMatchObject({ operation: "stop" });

    const ended = await h.test.runAutomation("membershipEnded", {
      record: { object: "memberships.membership", id: "mem_1" },
      change: { action: "updated", diff: { status: { before: "active", after: "ended" } } },
    });
    expect(ended.error).toBeNull();
    expect(ended.undeclared).toEqual([]);
    const winBack = cards(h).find((c) => c.pipeline === "pip_2");
    expect(winBack).toMatchObject({ step: "stp_ended", movedBy: "membershipEnded", round: 1 });
    // The enquiry that ended as Joined stays ended.
    expect(cards(h).find((c) => c.pipeline === "pip_1")).toMatchObject({ step: "stp_joined" });
  });

  it("a pass and an appointment move a card too", async () => {
    const h = host({
      "memberships.pass": [{ id: "pas_1", person: "per_noah", status: "active" }],
      "bookings.appointment": [{ id: "apt_1", person: "per_noah", state: "booked" }],
    });
    await h.test.runTool("pipelineSave", {
      id: "pip_2",
      name: "Win back",
      steps: [
        { id: "stp_ended", name: "Membership ended", movesOn: "membershipEnded" },
        { name: "Call booked", movesOn: "appointmentBooked" },
      ],
      ends: [{ id: "stp_back", name: "Back", type: "won", movesOn: "joined" }],
    });
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_2" });
    const booked = await h.test.runAutomation("appointmentBooked", {
      record: { object: "bookings.appointment", id: "apt_1" },
    });
    expect(booked.error).toBeNull();
    expect(booked.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({ movedBy: "appointmentBooked" });
    const pass = await h.test.runAutomation("passBought", {
      record: { object: "memberships.pass", id: "pas_1" },
    });
    expect(pass.error).toBeNull();
    expect(pass.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({ step: "stp_back", status: "won" });
  });
});
