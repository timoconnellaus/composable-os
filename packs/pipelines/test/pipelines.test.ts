// Stage 103 step 1: the Pipelines pack in the test host. The host's own half (the follow-ups a
// step sends, who may be texted) is tested in packages/core; here `followUp.start` and
// `followUp.stop` are recorded, so each test says which card the pack told the host about.
import { createTestHost, type TestHostOptions } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";
import { cardGroupKey, stepPlanKey } from "../starters.ts";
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
    movesOn: null,
    quietDays: 2,
  },
  {
    id: "stp_contacted",
    name: "Contacted",
    pipeline: "pip_1",
    position: 2,
    type: "open",
    movesOn: null,
    quietDays: 5,
  },
  {
    id: "stp_trial",
    name: "Trial booked",
    pipeline: "pip_1",
    position: 3,
    type: "open",
    movesOn: "mov_trialBooked",
    quietDays: 0,
  },
  {
    id: "stp_came",
    name: "Came to trial",
    pipeline: "pip_1",
    position: 4,
    type: "open",
    movesOn: "mov_trialAttended",
    quietDays: 3,
  },
  {
    id: "stp_joined",
    name: "Joined",
    pipeline: "pip_1",
    position: 101,
    type: "won",
    movesOn: "mov_joined",
    quietDays: 0,
  },
  {
    id: "stp_notnow",
    name: "Not now",
    pipeline: "pip_1",
    position: 102,
    type: "lost",
    movesOn: null,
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
    movesOn: "mov_membershipEnded",
    quietDays: 0,
  },
  {
    id: "stp_back",
    name: "Back",
    pipeline: "pip_2",
    position: 101,
    type: "won",
    movesOn: "mov_joined",
    quietDays: 0,
  },
];
// What moves a card, as a gym's setup makes them: the business's words and the signals behind.
const MOVES: Row[] = [
  {
    id: "mov_trialBooked",
    key: "trialBooked",
    name: "when they book a free trial class",
    signals: { items: ["bookings.booked"] },
    position: 1,
  },
  {
    id: "mov_trialAttended",
    key: "trialAttended",
    name: "when they come to their trial class",
    signals: { items: ["bookings.attended"] },
    position: 2,
  },
  {
    id: "mov_appointmentBooked",
    key: "appointmentBooked",
    name: "when they book an appointment",
    signals: { items: ["bookings.appointmentBooked"] },
    position: 3,
  },
  {
    id: "mov_joined",
    key: "joined",
    name: "when they start a membership or buy a pass",
    signals: { items: ["memberships.started", "memberships.passStarted"] },
    position: 4,
  },
  {
    id: "mov_membershipEnded",
    key: "membershipEnded",
    name: "when their membership ends",
    signals: { items: ["memberships.ended"] },
    position: 5,
  },
];
const SIGNAL_WORDS: Record<string, string> = {
  "bookings.booked": "Class booked",
  "bookings.attended": "Class attended",
  "bookings.appointmentBooked": "Appointment booked",
  "memberships.started": "Membership started",
  "memberships.passStarted": "Pass started",
  "memberships.ended": "Membership ended",
  "quotes.accepted": "Quote accepted",
  "work.serviceDue": "Service due",
  "work.serviceBooked": "Service booked",
};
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
  /** Set, the next `followUp.start` fails once. */
  const failStart = { next: false };
  let made = 0;
  const options: TestHostOptions = {
    records: {
      person: people,
      "pipelines.pipeline": [PIPELINE, WIN_BACK[0] as Row],
      "pipelines.step": [...STEPS, ...(WIN_BACK.slice(1) as Row[])],
      "pipelines.source": SOURCES,
      "pipelines.move": MOVES,
      ...extra,
    },
    operations: {
      "journey.signals": () => ({
        items: Object.entries(SIGNAL_WORDS).map(([id, label]) => ({
          id,
          label,
          description: null,
          pack: id.split(".")[0],
          startsOver: id === "work.serviceDue",
          sameRecord: id === "work.serviceBooked",
        })),
      }),
      "followUp.start": (input) => {
        if (failStart.next) {
          failStart.next = false;
          throw new Error("The host did not answer");
        }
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
    // A new person and their card in one batch, as the host makes them.
    "person.createWith": (input: Record<string, unknown>) => {
      made += 1;
      const person = { id: `per_new${made}`, ...(input.person as Record<string, unknown>) };
      test.records.get("person")?.set(person.id, person);
      const table = test.records.get("pipelines.card") ?? new Map<string, Row>();
      test.records.set("pipelines.card", table);
      const id = `crd_new${made}`;
      table.set(id, {
        id,
        person: person.id,
        status: "open",
        ...(input.values as Record<string, unknown>),
      });
      return { personId: person.id, id };
    },
  });
  return { test, followUps, activities, failStart };
}

/** Something a pack says happened to Noah, as the host tells the pack. */
const happened = (h: ReturnType<typeof host>, signal: string, record = "rec_1") =>
  h.test.runAutomation("signalled", {
    record: { object: "person", id: "per_noah" },
    signal: { id: signal, record: { object: `${signal.split(".")[0]}.thing`, id: record } },
  });

const cards = (h: ReturnType<typeof host>) => [
  ...(h.test.records.get("pipelines.card")?.values() ?? []),
];

describe("pipelines (test host)", () => {
  it("passes the contract checks", () => {
    const { test } = host();
    expect(test.issues).toEqual([]);
    expect(test.manifest.objects.card?.unique).toEqual([
      { fields: ["person", "pipeline"], whenEmpty: "recordKey" },
      { fields: ["pipeline", "recordKey"] },
    ]);
    expect(test.manifest.objects.card?.stages).toMatchObject({ field: "step", status: "status" });
  });

  it("names no other pack: no object, signal or word of one kind of business", () => {
    const { test } = host();
    const text = JSON.stringify(test.manifest);
    for (const word of ["bookings.", "memberships.", "trial", "gym", "class booked"]) {
      expect(text.toLowerCase()).not.toContain(word);
    }
    expect(Object.keys(test.manifest.automations ?? {})).toEqual([
      "cardAdded",
      "cardMoved",
      "cardRemoved",
      "signalled",
    ]);
    expect(test.manifest.objects.source?.seed).toBeUndefined();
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
          // Someone already on file: the step's first text needs their yes.
          enquiry: false,
        }),
      },
    ]);
    expect(h.test.records.get("person")?.get("per_noah")?.["pipelines.sources"]).toEqual([
      "src_walkin",
    ]);
  });

  it("says a card is the person's own enquiry only for a new person staff add, in its first round", async () => {
    const h = host();
    const added = await h.test.runTool<{ cardId: string; personCreated: boolean }>("cardAdd", {
      person: { firstName: "Mia", mobile: "0400 000 001" },
      pipelineId: "pip_1",
    });
    expect(added.personCreated).toBe(true);
    expect(h.followUps.at(-1)).toMatchObject({
      operation: "start",
      input: { group: cardGroupKey(added.cardId, 1), enquiry: true },
    });
    // It ends and comes back: a new round, which is not their enquiry again.
    await h.test.runTool("cardMove", { cardId: added.cardId, stepId: "stp_notnow" });
    await h.test.runTool("cardMove", { cardId: added.cardId, stepId: "stp_new" });
    expect(h.followUps.at(-1)).toMatchObject({
      operation: "start",
      input: { group: cardGroupKey(added.cardId, 2), enquiry: false },
    });
    // Not a person calling: no text without a yes.
    const byItself = host();
    await byItself.test.runTool(
      "cardAdd",
      { person: { firstName: "Mia", mobile: "0400 000 002" }, pipelineId: "pip_1" },
      { caller: { kind: "automation", automation: "pipelines.signalled" } as never },
    );
    expect(byItself.followUps.at(-1)).toMatchObject({ input: { enquiry: false } });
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
      ends: [{ name: "Signed up", type: "won", movesOn: "mov_joined" }, { name: "Not a fit" }],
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
        { id: signedUp?.id, name: "Signed up", type: "won", movesOn: "mov_joined" },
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

  it("removes a step by itself, never from under a card", async () => {
    const h = host();
    const made = await h.test.runTool<{ id: string; steps: { id: string; name: string }[] }>(
      "pipelineSave",
      {
        name: "Repairs",
        steps: [{ name: "Asked" }, { name: "Quoted" }],
        ends: [{ name: "No go" }],
      },
    );
    const [asked, quoted] = made.steps;
    await h.test.runTool("cardAdd", { personId: "per_noah", stepId: asked?.id });
    await expect(h.test.runTool("stepRemove", { stepId: asked?.id })).rejects.toThrow(
      /Move the cards on Asked/,
    );
    expect(await h.test.runTool("stepRemove", { stepId: quoted?.id })).toEqual({
      removed: true,
      moved: 0,
    });
    const after = await h.test.runTool<{ items: { id: string; steps: { name: string }[] }[] }>(
      "pipelines",
      {},
    );
    expect(after.items.find((p) => p.id === made.id)?.steps.map((s) => s.name)).toEqual([
      "Asked",
      "No go",
    ]);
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
          movedBy: "itself",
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
    const h = host();
    const { cardId } = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_noah",
      pipelineId: "pip_1",
    });
    const run = await happened(h, "bookings.booked");
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({
      step: "stp_trial",
      movedBy: "itself",
      movedWhy: "Class booked",
    });
    // Ticked off at the class: on to Came to trial.
    await happened(h, "bookings.attended");
    expect(cards(h)[0]).toMatchObject({ step: "stp_came", movedWhy: "Class attended" });
    // A second booking does not take the card back to Trial booked.
    await happened(h, "bookings.booked", "rec_2");
    expect(cards(h)[0]).toMatchObject({ id: cardId, step: "stp_came" });
  });

  it("a card a signal made is not the person's enquiry: its first text needs a yes", async () => {
    const h = host();
    await happened(h, "memberships.ended");
    expect(cards(h)).toHaveLength(1);
    expect(h.followUps.at(-1)).toMatchObject({
      operation: "start",
      input: { plan: stepPlanKey("stp_ended"), enquiry: false },
    });
  });

  it("a signal that lost the race to another never takes the card back", async () => {
    const h = host();
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_1" });
    // Between this run reading the card on New and writing it, another run (the check-in at
    // the class) moves it on to Came to trial.
    const table = h.test.records.get("pipelines.card") as Map<string, Row>;
    const values = table.values.bind(table);
    let reads = 0;
    table.values = () => {
      const seen = [...values()];
      reads += 1;
      if (reads === 1) {
        const card = seen[0] as Row;
        table.set(card.id, { ...card, step: "stp_came", movedWhy: "Class attended" });
      }
      return seen[Symbol.iterator]() as ReturnType<typeof values>;
    };
    const run = await happened(h, "bookings.booked");
    expect(run.error).toBeNull();
    expect(reads).toBeGreaterThanOrEqual(2);
    expect(cards(h)[0]).toMatchObject({ step: "stp_came", movedWhy: "Class attended" });
  });

  it("deleting a card stops everything lined up for it", async () => {
    const h = host();
    const { cardId } = await h.test.runTool<{ cardId: string }>("cardAdd", {
      personId: "per_noah",
      pipelineId: "pip_1",
    });
    const run = await h.test.runAutomation("cardRemoved", {
      record: { object: "pipelines.card", id: cardId },
      change: { action: "deleted", diff: {} },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(h.followUps.at(-1)).toEqual({
      operation: "stop",
      input: {
        record: { object: "pipelines.card", id: cardId },
        reason: "ended",
        detail: "Card deleted",
      },
    });
  });

  it("a booking starts no card for someone with none", async () => {
    const h = host();
    await happened(h, "bookings.booked");
    expect(cards(h)).toHaveLength(0);
  });

  it("a membership ends the enquiry as Joined, and its ending starts a win-back card", async () => {
    const h = host();
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_1" });
    const joined = await happened(h, "memberships.started");
    expect(joined.error).toBeNull();
    expect(joined.undeclared).toEqual([]);
    expect(cards(h)).toHaveLength(1);
    expect(cards(h)[0]).toMatchObject({ step: "stp_joined", status: "won", movedBy: "itself" });
    expect(h.followUps.at(-1)).toMatchObject({ operation: "stop" });

    const ended = await happened(h, "memberships.ended");
    expect(ended.error).toBeNull();
    expect(ended.undeclared).toEqual([]);
    const winBack = cards(h).find((c) => c.pipeline === "pip_2");
    expect(winBack).toMatchObject({ step: "stp_ended", movedWhy: "Membership ended", round: 1 });
    // The enquiry that ended as Joined stays ended.
    expect(cards(h).find((c) => c.pipeline === "pip_1")).toMatchObject({ step: "stp_joined" });
  });

  it("a pass and an appointment move a card too", async () => {
    const h = host();
    await h.test.runTool("pipelineSave", {
      id: "pip_2",
      name: "Win back",
      steps: [
        { id: "stp_ended", name: "Membership ended", movesOn: "mov_membershipEnded" },
        { name: "Call booked", movesOn: "mov_appointmentBooked" },
      ],
      ends: [{ id: "stp_back", name: "Back", type: "won", movesOn: "mov_joined" }],
    });
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_2" });
    const booked = await happened(h, "bookings.appointmentBooked");
    expect(booked.error).toBeNull();
    expect(booked.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({ movedWhy: "Appointment booked" });
    const pass = await happened(h, "memberships.passStarted");
    expect(pass.error).toBeNull();
    expect(pass.undeclared).toEqual([]);
    expect(cards(h)[0]).toMatchObject({ step: "stp_back", status: "won" });
  });

  it("a business adds what moves a card from a signal another pack declares, and removes it", async () => {
    const h = host();
    // Nothing waits for a quote yet: the signal moves nothing.
    await h.test.runTool("cardAdd", { personId: "per_noah", pipelineId: "pip_1" });
    await happened(h, "quotes.accepted");
    expect(cards(h)[0]).toMatchObject({ step: "stp_new" });
    const made = await h.test.runTool<{ id: string }>("moveSave", {
      name: "when they accept a quote",
      signals: ["quotes.accepted"],
    });
    await expect(
      h.test.runTool("moveSave", { name: "x", signals: ["Not A Signal"] }),
    ).rejects.toThrow();
    const pipeline = await h.test.runTool<{ steps: { id: string; name: string }[] }>(
      "pipelineSave",
      {
        name: "Quotes",
        steps: [{ name: "Quote sent" }, { name: "Accepted", movesOn: made.id }],
        ends: [{ name: "Lost" }],
      },
    );
    await h.test.runTool("cardAdd", { personId: "per_noah", stepId: pipeline.steps[0]?.id });
    const run = await happened(h, "quotes.accepted");
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(cards(h).find((c) => c.step === pipeline.steps[1]?.id)).toMatchObject({
      movedBy: "itself",
      movedWhy: "Quote accepted",
    });
    const listed = await h.test.runTool<{ items: { name: string; signals: string[] }[] }>(
      "moves",
      {},
    );
    expect(listed.items.at(-1)).toMatchObject({
      name: "when they accept a quote",
      signals: ["quotes.accepted"],
    });
    // In use by a step: not removed until the step names another.
    await expect(h.test.runTool("moveRemove", { id: made.id })).rejects.toThrow(/Accepted uses it/);
    await h.test.runTool("pipelineSave", {
      id: (pipeline as unknown as { id: string }).id,
      name: "Quotes",
      steps: pipeline.steps.slice(0, 2).map((s) => ({ id: s.id, name: s.name })),
      ends: [{ id: pipeline.steps[2]?.id, name: "Lost" }],
    });
    expect(await h.test.runTool("moveRemove", { id: made.id })).toEqual({ removed: true });
  });

  it("lists the templates a product's setup made, for a pipeline to start from", async () => {
    const h = host({
      "pipelines.template": [
        {
          id: "tpl_1",
          name: "Quotes",
          position: 1,
          outline: {
            steps: [
              {
                name: "Quote sent",
                ownMatter: true,
                followUps: [{ after: 2880, kind: "text", words: "Did you get our quote?" }],
              },
              { name: "Accepted", move: "quoteAccepted" },
            ],
            ends: [{ name: "Lost", type: "lost" }],
          },
        },
      ],
    });
    const list = await h.test.runTool<{ items: unknown[] }>("templates", {});
    expect(list.items).toMatchObject([
      {
        id: "tpl_1",
        name: "Quotes",
        steps: [{ name: "Quote sent", ownMatter: true }, { move: "quoteAccepted" }],
        ends: [{ name: "Lost", type: "lost" }],
      },
    ]);
  });
});

// A board that starts at a finished job and has a later step for the next service, which waits for
// the same signal by a move of its own: a customer who was never on the board starts there.
describe("a board whose first steps wait for the same thing (test host)", () => {
  const PAST: Record<string, Row[]> = {
    "pipelines.pipeline": [{ id: "pip_p", name: "Past customers", position: 1 }],
    "pipelines.step": [
      ["stp_done", "Job done", 1, "open", "mov_in"],
      ["stp_due", "Service due", 2, "open", "mov_due"],
      ["stp_again", "Booked again", 101, "won", "mov_booked"],
    ].map(([id, name, position, type, movesOn]) => ({
      id: id as string,
      name,
      pipeline: "pip_p",
      position,
      type,
      movesOn,
      quietDays: 0,
    })),
    "pipelines.move": [
      ["mov_in", ["invoice.paid", "work.serviceDue"]],
      ["mov_due", ["work.serviceDue"]],
      ["mov_booked", ["work.serviceBooked"]],
    ].map(([id, items], i) => ({
      id: id as string,
      key: id,
      name: id,
      signals: { items },
      position: i + 1,
    })),
    "pipelines.source": [],
  };
  const tell = (h: ReturnType<typeof host>, id: string, words?: string) =>
    h.test.runAutomation("signalled", {
      record: { object: "person", id: "per_noah" },
      signal: { id, record: { object: "work.service", id: "srv_1" }, ...(words ? { words } : {}) },
    });

  it("starts a customer with no card on the step the signal names, in the record's own words", async () => {
    const h = host(PAST);
    const run = await tell(h, "work.serviceDue", "Hot water service due");
    expect(run.error).toBeNull();
    expect(cards(h)).toEqual([
      expect.objectContaining({ step: "stp_due", movedWhy: "Hot water service due" }),
    ]);
    // What the step's texts are about: the service, which their blanks are filled from.
    expect(h.followUps.find((f) => f.operation === "start")?.input).toMatchObject({
      subject: { object: "work.service", id: "srv_1" },
      enquiry: false,
    });
  });

  it("another service starts the step over for a card already on it; the same one told twice does not", async () => {
    const h = host(PAST);
    await tell(h, "work.serviceDue", "Hot water service due");
    const due = (id: string) =>
      h.test.runAutomation("signalled", {
        record: { object: "person", id: "per_noah" },
        signal: {
          id: "work.serviceDue",
          record: { object: "work.service", id },
          words: "Gutter clean due",
        },
      });
    expect((await due("srv_2")).error).toBeNull();
    expect(cards(h)).toEqual([
      expect.objectContaining({
        step: "stp_due",
        status: "open",
        aboutId: "srv_2",
        movedWhy: "Gutter clean due",
      }),
    ]);
    const starts = () => h.followUps.filter((f) => f.operation === "start");
    expect(starts()).toHaveLength(2);
    expect(starts()[1]?.input).toMatchObject({ subject: { object: "work.service", id: "srv_2" } });
    const group = starts()[1]?.input.group;
    await due("srv_2");
    expect(
      new Set(
        starts()
          .slice(1)
          .map((f) => f.input.group),
      ),
    ).toEqual(new Set([group]));
    expect(cards(h)).toHaveLength(1);
  });

  it("a paid job starts them on the first step; the service moves that card on; then it comes back", async () => {
    const h = host(PAST);
    await tell(h, "invoice.paid");
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_done", status: "open" })]);
    await tell(h, "work.serviceDue");
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_due" })]);
    await tell(h, "work.serviceBooked");
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_again", status: "won" })]);
    await tell(h, "work.serviceDue");
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_due", status: "open" })]);
  });

  it("a booking for one service leaves a card another service brought where it is", async () => {
    const h = host(PAST);
    await tell(h, "work.serviceDue", "Hot water service due");
    const booked = (id: string) =>
      h.test.runAutomation("signalled", {
        record: { object: "person", id: "per_noah" },
        signal: { id: "work.serviceBooked", record: { object: "work.service", id } },
      });
    expect((await booked("srv_2")).error).toBeNull();
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_due", status: "open" })]);
    expect(h.followUps.filter((f) => f.operation === "stop")).toHaveLength(0);
    await booked("srv_1");
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_again", status: "won" })]);
  });

  it("a card moved back by hand has no service behind it, so its texts name none", async () => {
    const h = host(PAST);
    await tell(h, "work.serviceDue");
    await tell(h, "work.serviceBooked");
    const [card] = cards(h);
    await h.test.runTool("cardMove", { cardId: card?.id, stepId: "stp_due" });
    const starts = h.followUps.filter((f) => f.operation === "start");
    expect(starts).toHaveLength(2);
    expect(starts[1]?.input).toMatchObject({ subject: null });
  });

  it("two steps that wait for the same things start a new person on the first", async () => {
    const h = host({
      ...PAST,
      "pipelines.move": (PAST["pipelines.move"] ?? []).map((m) => ({
        ...m,
        signals: { items: ["work.serviceDue"] },
      })),
    });
    await tell(h, "work.serviceDue");
    expect(cards(h)).toEqual([expect.objectContaining({ step: "stp_done" })]);
  });

  it("a booking alone puts nobody on the board", async () => {
    const h = host(PAST);
    await tell(h, "work.serviceBooked");
    expect(cards(h)).toEqual([]);
  });
});

// A pipeline with a card for each quote: one customer may have several, and each quote moves its own.
describe("a card for each record (test host)", () => {
  const QUOTES: Record<string, Row[]> = {
    "pipelines.pipeline": [{ id: "pip_q", name: "Quotes", position: 1, oneCardFor: "record" }],
    "pipelines.step": [
      ["stp_sent", "Quote sent", 1, "open", "mov_sent"],
      ["stp_followed", "Followed up", 2, "open", null],
      ["stp_yes", "Accepted", 101, "won", "mov_yes"],
      ["stp_no", "Declined", 102, "lost", "mov_no"],
    ].map(([id, name, position, type, movesOn]) => ({
      id: id as string,
      name,
      pipeline: "pip_q",
      position,
      type,
      movesOn,
      quietDays: 0,
    })),
    "pipelines.move": [
      ["mov_sent", "when a quote is sent", "quote.sent"],
      ["mov_yes", "when the customer accepts the quote", "quote.accepted"],
      ["mov_no", "when the customer declines the quote", "quote.declined"],
    ].map(([id, name, signal], i) => ({
      id: id as string,
      key: id,
      name,
      signals: { items: [signal] },
      position: i + 1,
    })),
    "pipelines.source": [],
  };
  const quote = (h: ReturnType<typeof host>, signal: string, id: string, replaces?: string) =>
    h.test.runAutomation("signalled", {
      record: { object: "person", id: "per_noah" },
      signal: {
        id: signal,
        record: { object: "quote", id, ...(replaces ? { replaces } : {}) },
      },
    });

  it("adds a card for each quote sent, and an answer moves only its own", async () => {
    const h = host(QUOTES);
    for (const id of ["qte_1", "qte_2"]) {
      const run = await quote(h, "quote.sent", id);
      expect(run.error).toBeNull();
      expect(run.undeclared).toEqual([]);
    }
    expect(cards(h)).toHaveLength(2);
    // Sent twice (a retry) is the same card.
    await quote(h, "quote.sent", "qte_1");
    expect(cards(h)).toHaveLength(2);
    await quote(h, "quote.accepted", "qte_2");
    const board = await h.test.runTool<{
      pipeline: { oneCardFor: string };
      cards: { stepId: string; about: { object: string; id: string } }[];
    }>("board", { pipelineId: "pip_q" });
    expect(board.pipeline.oneCardFor).toBe("record");
    expect(cards(h).map((c) => [c.aboutId, c.step, c.status])).toEqual([
      ["qte_1", "stp_sent", "open"],
      ["qte_2", "stp_yes", "won"],
    ]);
    expect(board.cards.find((c) => c.stepId === "stp_sent")?.about).toEqual({
      object: "quote",
      id: "qte_1",
    });
  });

  it("says where a quote's card is, live, and the board opens on it from its link", async () => {
    const h = host(QUOTES);
    await quote(h, "quote.sent", "qte_1");
    await quote(h, "quote.sent", "qte_2");
    const found = await h.test.runTool<{ items: Row[] }>("cardsAbout", {
      records: [
        { object: "quote", id: "qte_2" },
        { object: "quote", id: "qte_9" },
      ],
    });
    const card = cards(h).find((c) => c.aboutId === "qte_2") as Row;
    expect(found.items).toMatchObject([
      {
        id: card.id,
        pipelineId: "pip_q",
        pipeline: "Quotes",
        step: "Quote sent",
        status: "open",
        about: { object: "quote", id: "qte_2" },
      },
    ]);
    type Opened = { pipeline: { id: string }; openCard: string | null };
    expect(await h.test.runTool<Opened>("board", { pipelineId: card.id as string })).toMatchObject({
      pipeline: { id: "pip_q" },
      openCard: card.id,
    });
    expect((await h.test.runTool<Opened>("board", { pipelineId: "pip_q" })).openCard).toBeNull();
  });

  it("a quote with no card is not started by its answer", async () => {
    const h = host(QUOTES);
    await quote(h, "quote.accepted", "qte_9");
    expect(cards(h)).toEqual([]);
  });

  it("a revised quote keeps its card, which starts over with its follow-ups", async () => {
    const h = host(QUOTES);
    await quote(h, "quote.sent", "qte_1");
    const first = cards(h)[0] as Row;
    await h.test.runTool("cardMove", { cardId: first.id, stepId: "stp_followed" });
    h.followUps.length = 0;
    await quote(h, "quote.sent", "qte_2", "qte_1");
    expect(cards(h)).toHaveLength(1);
    expect(cards(h)[0]).toMatchObject({
      id: first.id,
      step: "stp_sent",
      round: 2,
      aboutId: "qte_2",
      recordKey: "quote:qte_2",
    });
    expect(h.followUps.filter((f) => f.operation === "start")).toHaveLength(1);
    // Revised again while still on that step: the follow-ups start again too.
    h.followUps.length = 0;
    const again = await quote(h, "quote.sent", "qte_3", "qte_2");
    expect(again.error).toBeNull();
    expect(cards(h)[0]).toMatchObject({ id: first.id, step: "stp_sent", round: 3 });
    expect(h.followUps.filter((f) => f.operation === "start")).toHaveLength(1);
    // The old quote moves nothing now.
    await quote(h, "quote.declined", "qte_1");
    expect(cards(h)[0]).toMatchObject({ step: "stp_sent" });
  });

  it("lines up a revised quote's follow-ups on a second try when the first failed there", async () => {
    const h = host(QUOTES);
    await quote(h, "quote.sent", "qte_1");
    h.followUps.length = 0;
    h.failStart.next = true;
    expect((await quote(h, "quote.sent", "qte_2", "qte_1")).error).not.toBeNull();
    expect(h.followUps).toEqual([]);
    expect((await quote(h, "quote.sent", "qte_2", "qte_1")).error).toBeNull();
    expect(h.followUps).toMatchObject([
      { operation: "start", input: { group: expect.stringMatching(/:2$/) } },
    ]);
    // Again finds it lined up already.
    await quote(h, "quote.sent", "qte_2", "qte_1");
    expect(h.followUps).toHaveLength(1);
  });

  it("no source starts there, and what it has a card for is not changed", async () => {
    const h = host(QUOTES);
    await expect(
      h.test.runTool("sourceSave", { name: "Website", startStepId: "stp_sent" }),
    ).rejects.toThrow(/Cards on Quotes are added by themselves/);
    await expect(
      h.test.runTool("pipelineSave", {
        id: "pip_q",
        name: "Quotes",
        oneCardFor: "person",
        steps: [{ id: "stp_sent", name: "Quote sent" }],
        ends: [{ id: "stp_yes", name: "Accepted", type: "won" }],
      }),
    ).rejects.toThrow(/chosen when it is made/);
  });

  it("takes no card added by hand", async () => {
    const h = host(QUOTES);
    await expect(
      h.test.runTool("cardAdd", { personId: "per_noah", stepId: "stp_sent" }),
    ).rejects.toThrow(/Cards on Quotes are added by themselves/);
  });

  it("removes a step and moves its cards, an ending's only to an ending", async () => {
    const h = host(QUOTES);
    await quote(h, "quote.sent", "qte_1");
    await quote(h, "quote.sent", "qte_2");
    await quote(h, "quote.declined", "qte_2");
    await expect(
      h.test.runTool("stepRemove", { stepId: "stp_no", moveCardsTo: "stp_followed" }),
    ).rejects.toThrow(/another ending/);
    expect(
      await h.test.runTool("stepRemove", { stepId: "stp_sent", moveCardsTo: "stp_followed" }),
    ).toEqual({ removed: true, moved: 1 });
    expect(cards(h).find((c) => c.aboutId === "qte_1")).toMatchObject({
      step: "stp_followed",
      movedBy: "hand",
    });
  });
});
