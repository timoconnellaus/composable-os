// Stage 54 step 4, first part: the Reviews pack against @composable-os/sdk/testing's in-memory
// host. Its manifest passes the contract checks with the rules the host enforces (the author's
// fields, consent as the state, publishing only when consented, private feedback restricted, one
// live ask per Person); every tool composes the host's operations; every automation takes only
// the steps it declares.
import { OpsCallError } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";
import { REFUSALS } from "../tools.ts";

const ASK = "reviews.ask";
const REVIEW = "reviews.review";
const BOOKING = "bookings.booking";
const CLASS_TYPE = "bookings.classtype";
const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

type Row = { id: string } & Record<string, unknown>;
type Rows = Record<string, Row[]>;
type Operations = NonNullable<Parameters<typeof createTestHost>[1]>["operations"];

const PEOPLE: Record<string, { emails: { email: string }[]; minor?: "marked" | "dependant" }> = {
  per_adult: { emails: [{ email: "adult@example.com" }] },
  per_other: { emails: [{ email: "other@example.com" }] },
  per_child: { emails: [{ email: "child@example.com" }], minor: "dependant" },
  per_marked: { emails: [{ email: "marked@example.com" }], minor: "marked" },
  per_noemail: { emails: [] },
};

function hostWith(
  records: Rows = {},
  settings: Record<string, unknown> = {},
  operations: Operations = {},
) {
  const calls: { operation: string; input: Record<string, unknown> }[] = [];
  const note =
    (operation: string, answer: (input: Record<string, unknown>) => unknown) =>
    (input: Record<string, unknown>) => {
      calls.push({ operation, input });
      return answer(input);
    };
  const person = (id: unknown) => {
    const found = PEOPLE[String(id)];
    if (!found) throw new OpsCallError("not_found", "No such person");
    return found;
  };
  const host = createTestHost(extension, {
    records,
    operations: {
      "person.get": note("person.get", (input) => ({
        id: input.id,
        emails: person(input.id).emails,
      })),
      "agreement.person": note("agreement.person", (input) => {
        const minor = person(input.personId).minor;
        return {
          personId: input.personId,
          minor: { marked: minor === "marked", dependant: minor === "dependant" },
        };
      }),
      "extensionSettings.list": () => ({ items: [{ extension: "reviews", values: settings }] }),
      ...operations,
    },
  });
  return { host, calls };
}

type Asked = {
  asked: { personId: string; askId: string }[];
  notAsked: { personId: string; reason: string; words: string }[];
};
type Links = { links: { label: string; url: string }[] };
type Feedback = { feedback: { reviewId: string; words: string | null }[] };

const asks = (host: ReturnType<typeof hostWith>["host"]) => [
  ...(host.records.get(ASK)?.values() ?? []),
];

describe("the Reviews manifest", () => {
  it("passes the contract checks", () => {
    expect(hostWith().host.issues).toEqual([]);
  });

  it("keeps a review its author's, shown only with consent and a person's approval", () => {
    const review = extension.objects?.review;
    // The author's fields: refused to staff and every AI by the host (ADR 0810).
    expect(review?.customer?.write).toEqual([
      "rating",
      "words",
      "shownName",
      "contactMe",
      "privateFeedback",
      "state",
    ]);
    // Consent is the state, moved by the author alone; nobody on the staff moves a review.
    for (const move of review?.states?.moves ?? []) expect(move.by).toEqual(["customer"]);
    expect(review?.publishable?.publishIn).toEqual(["consented"]);
    expect(review?.public?.when).toEqual({ field: "state", in: ["consented"] });
    // The public never reads the Person, the ask, consent details or private feedback.
    expect(review?.public?.read).toEqual([
      "rating",
      "words",
      "shownName",
      "about",
      "date",
      "publishedAt",
    ]);
    expect(review?.fields.privateFeedback).toMatchObject({ restricted: "reviews:feedback" });
  });

  it("keeps private feedback to admins and whoever they choose, a person only", () => {
    expect(extension.restricted).toEqual(["reviews:feedback"]);
    expect(extension.grantable).toContain("reviews:feedback");
    expect(extension.tools?.feedback).toMatchObject({
      permission: "reviews:feedback",
      humanOnly: true,
      risk: "read",
    });
    expect(extension.tools?.withdrawFor).toMatchObject({ humanOnly: true });
    expect(extension.tools?.ask).toMatchObject({ personApproves: true });
  });

  it("opens only reads, and a customer's own withdrawal, outside the staff", () => {
    const open = Object.entries(extension.tools ?? {})
      .filter(([, tool]) => tool.audiences?.some((a: string) => a !== "staff"))
      .map(([name, tool]) => [name, tool.risk, tool.audiences]);
    expect(open).toEqual([
      ["links", "read", ["staff", "customer", "public"]],
      ["list", "read", ["staff", "customer", "public"]],
      ["withdraw", "write", ["customer"]],
    ]);
  });

  it("allows one live ask per Person, moved on only by the host", () => {
    const ask = extension.objects?.ask;
    expect(ask?.unique).toEqual([{ fields: ["person"], states: ["pending", "sent"] }]);
    const byStaff = ask?.states?.moves.filter((move) =>
      (move.by as readonly string[]).includes("staff"),
    );
    expect(byStaff?.map((move) => move.to)).toEqual(["cancelled"]);
  });
});

describe("ask", () => {
  it("asks an adult with an email address, and records who asked", async () => {
    const { host } = hostWith();
    const out = await host.runTool<Asked>("ask", { personIds: ["per_adult"], about: "Strength" });
    expect(out.notAsked).toEqual([]);
    expect(out.asked).toHaveLength(1);
    expect(asks(host)).toMatchObject([
      {
        person: "per_adult",
        moment: "by_hand",
        about: "Strength",
        askedBy: "usr_admin",
        state: "pending",
      },
    ]);
  });

  it("never asks a child, whether linked to a guardian or marked by staff", async () => {
    const { host } = hostWith();
    const out = await host.runTool<Asked>("ask", { personIds: ["per_child", "per_marked"] });
    expect(out.asked).toEqual([]);
    expect(out.notAsked).toEqual([
      { personId: "per_child", reason: "minor", words: REFUSALS.minor },
      { personId: "per_marked", reason: "minor", words: REFUSALS.minor },
    ]);
    expect(asks(host)).toEqual([]);
  });

  it("leaves out a Person with a live ask, one asked within the cool-down, and one with no email", async () => {
    const { host } = hostWith({
      [ASK]: [
        { id: "ask_live", person: "per_adult", state: "sent", askedAt: daysAgo(300) },
        { id: "ask_old", person: "per_other", state: "answered", askedAt: daysAgo(100) },
      ],
    });
    const out = await host.runTool<Asked>("ask", {
      personIds: ["per_adult", "per_other", "per_noemail", "per_gone"],
    });
    expect(out.asked).toEqual([]);
    expect(out.notAsked.map((n) => n.reason)).toEqual([
      "already_asked",
      "asked_recently",
      "no_email",
      "not_found",
    ]);
    expect(asks(host)).toHaveLength(2);
  });

  it("asks again once the cool-down has passed, and does not count a cancelled ask", async () => {
    const { host } = hostWith({
      [ASK]: [
        { id: "ask_old", person: "per_adult", state: "answered", askedAt: daysAgo(181) },
        { id: "ask_off", person: "per_other", state: "cancelled", askedAt: daysAgo(2) },
      ],
    });
    const out = await host.runTool<Asked>("ask", { personIds: ["per_adult", "per_other"] });
    expect(out.notAsked).toEqual([]);
    expect(out.asked).toHaveLength(2);
  });

  it("reads the cool-down from Settings", async () => {
    const { host } = hostWith(
      { [ASK]: [{ id: "ask_old", person: "per_adult", state: "expired", askedAt: daysAgo(40) }] },
      { cooldownDays: 30 },
    );
    const out = await host.runTool<Asked>("ask", { personIds: ["per_adult"] });
    expect(out.asked).toHaveLength(1);
  });

  it("asks one Person once when they are named twice", async () => {
    const { host } = hostWith();
    const out = await host.runTool<Asked>("ask", { personIds: ["per_adult", "per_adult"] });
    expect(out.asked).toHaveLength(1);
    expect(asks(host)).toHaveLength(1);
  });
});

describe("cancelAsk", () => {
  it("cancels a live ask", async () => {
    const { host } = hostWith({ [ASK]: [{ id: "ask_1", person: "per_adult", state: "pending" }] });
    const out = await host.runTool("cancelAsk", { askId: "ask_1" });
    expect(out).toEqual({ askId: "ask_1", state: "cancelled" });
  });
});

describe("links", () => {
  it("answers the review sites the business listed, secure addresses only", async () => {
    const { host } = hostWith(
      {},
      {
        link1Label: "Google",
        link1Url: "https://reviews.example/one",
        link2Label: "Not secure",
        link2Url: "http://reviews.example/two",
        link3Url: "https://reviews.example/three",
      },
    );
    const out = await host.runTool<Links>("links", {}, { caller: { kind: "public" } });
    expect(out.links).toEqual([
      { label: "Google", url: "https://reviews.example/one" },
      { label: "Leave a review", url: "https://reviews.example/three" },
    ]);
  });

  it("answers none when the business listed none", async () => {
    const { host } = hostWith();
    expect(await host.runTool("links", {})).toEqual({ links: [] });
  });
});

describe("list", () => {
  it("reads the published reviews through the host's public read, one page, and passes on only what is shown", async () => {
    const seen: Record<string, unknown>[] = [];
    const { host } = hostWith(
      {},
      {},
      {
        "content.list": (input) => {
          seen.push(input);
          return {
            items: [
              {
                id: "rev_1",
                values: {
                  rating: 5,
                  words: "Great coaches",
                  shownName: "Sam L.",
                  about: "Strength",
                  date: "2026-12-01T00:00:00.000Z",
                  // Never passed on, whatever the host answers.
                  person: "per_adult",
                },
              },
            ],
            nextCursor: "next",
          };
        },
      },
    );
    const out = await host.runTool(
      "list",
      { about: "Strength", limit: 10 },
      { caller: { kind: "public" } },
    );
    expect(seen).toEqual([
      { object: REVIEW, filter: { field: "about", op: "eq", value: "Strength" }, limit: 10 },
    ]);
    expect(out).toEqual({
      reviews: [
        {
          id: "rev_1",
          rating: 5,
          words: "Great coaches",
          shownName: "Sam L.",
          about: "Strength",
          date: "2026-12-01T00:00:00.000Z",
        },
      ],
      nextCursor: "next",
    });
  });

  it("refuses more than 50 a page", async () => {
    const { host } = hostWith({}, {}, { "content.list": () => ({ items: [], nextCursor: null }) });
    await expect(host.runTool("list", { limit: 51 })).rejects.toThrow();
  });
});

describe("withdraw and withdrawFor", () => {
  const review = (state: string): Rows => ({
    [REVIEW]: [{ id: "rev_1", person: "per_adult", rating: 5, state }],
  });

  it("lets the author withdraw their own review through the customer's write", async () => {
    const seen: Record<string, unknown>[] = [];
    const { host } = hostWith(
      review("consented"),
      {},
      {
        "my.update": (input) => {
          seen.push(input);
          return { id: input.id, values: { state: "withdrawn" } };
        },
      },
    );
    const out = await host.runTool(
      "withdraw",
      { reviewId: "rev_1" },
      { caller: { kind: "customer" } },
    );
    expect(seen).toEqual([{ object: REVIEW, id: "rev_1", values: { state: "withdrawn" } }]);
    expect(out).toEqual({ reviewId: "rev_1", state: "withdrawn" });
  });

  it("is a person's own act for staff, with the reason kept", async () => {
    expect(extension.tools?.withdrawFor).toMatchObject({
      humanOnly: true,
      permission: "reviews:ask",
    });
    const seen: Record<string, unknown>[] = [];
    const { host } = hostWith(
      review("consented"),
      {},
      {
        "record.update": (input) => {
          seen.push(input);
          return { id: input.id, values: { state: "withdrawn" } };
        },
      },
    );
    await host.runTool("withdrawFor", { reviewId: "rev_1", reason: "Asked at the front desk" });
    expect(seen).toEqual([
      {
        object: REVIEW,
        id: "rev_1",
        values: { state: "withdrawn", withdrawnReason: "Asked at the front desk" },
      },
    ]);
  });
});

describe("feedback", () => {
  it("reads private feedback only through the host's restricted read", async () => {
    const seen: Record<string, unknown>[] = [];
    const { host } = hostWith(
      {},
      {},
      {
        "record.readRestricted": (input) => {
          seen.push(input);
          return {
            values: [
              { id: "rev_1", value: "The changing rooms were cold" },
              { id: "rev_2", value: null },
            ],
          };
        },
      },
    );
    const out = await host.runTool<Feedback>("feedback", { reviewIds: ["rev_1", "rev_2"] });
    expect(seen).toEqual([{ object: REVIEW, field: "privateFeedback", ids: ["rev_1", "rev_2"] }]);
    expect(out.feedback).toEqual([
      { reviewId: "rev_1", words: "The changing rooms were cold" },
      { reviewId: "rev_2", words: null },
    ]);
  });
});

describe("askAfterClasses", () => {
  const attended = (count: number, person = "per_adult"): Row[] =>
    Array.from({ length: count }, (_, n) => ({
      id: `bkg_${n + 1}`,
      person,
      classType: "ct_strength",
      state: "attended",
    }));
  const records = (count: number, person = "per_adult"): Rows => ({
    [BOOKING]: attended(count, person),
    [CLASS_TYPE]: [{ id: "ct_strength", name: "Strength" }],
  });

  it("waits for Bookings and starts on a booking marked attended", () => {
    const automation = extension.automations?.askAfterClasses;
    expect(automation?.onlyWith).toEqual(["bookings"]);
    expect(automation?.trigger).toEqual({
      type: "fieldChanged",
      object: BOOKING,
      field: "state",
      to: "attended",
    });
  });

  it("asks at the tenth attended class, about its class type", async () => {
    const { host } = hostWith(records(10));
    const run = await host.runAutomation("askAfterClasses", {
      record: { object: BOOKING, id: "bkg_10" },
    });
    expect(run.undeclared).toEqual([]);
    expect(run.steps.map((s) => s.name)).toEqual(["count", "ask"]);
    expect(asks(host)).toMatchObject([
      { person: "per_adult", moment: "classes", about: "Strength", state: "pending" },
    ]);
  });

  it("asks nobody at the ninth or the eleventh", async () => {
    for (const count of [9, 11]) {
      const { host } = hostWith(records(count));
      const run = await host.runAutomation("askAfterClasses", {
        record: { object: BOOKING, id: "bkg_1" },
      });
      expect(run.undeclared).toEqual([]);
      expect(asks(host)).toEqual([]);
    }
  });

  it("never asks a child, and asks nobody when Settings turn it off", async () => {
    const child = hostWith(records(10, "per_child"));
    const run = await child.host.runAutomation("askAfterClasses", {
      record: { object: BOOKING, id: "bkg_10" },
    });
    expect(run.undeclared).toEqual([]);
    expect(asks(child.host)).toEqual([]);

    const off = hostWith(records(10), { askAfterClasses: 0 });
    await off.host.runAutomation("askAfterClasses", { record: { object: BOOKING, id: "bkg_10" } });
    expect(asks(off.host)).toEqual([]);
  });

  it("uses the number in Settings", async () => {
    const { host } = hostWith(records(3), { askAfterClasses: 3 });
    await host.runAutomation("askAfterClasses", { record: { object: BOOKING, id: "bkg_3" } });
    expect(asks(host)).toHaveLength(1);
  });
});

describe("askByHand", () => {
  it("is a button on a Person and a bulk action on a list", () => {
    expect(extension.automations?.askByHand.trigger).toEqual({
      type: "manual",
      object: "person",
      label: "Ask for a review",
      bulk: true,
    });
  });

  it("asks the Person, and not a second time", async () => {
    const { host } = hostWith({ person: [{ id: "per_adult" }] });
    const first = await host.runAutomation("askByHand", {
      record: { object: "person", id: "per_adult" },
    });
    expect(first.undeclared).toEqual([]);
    expect(asks(host)).toMatchObject([{ person: "per_adult", moment: "by_hand" }]);
    const second = await host.runAutomation("askByHand", {
      record: { object: "person", id: "per_adult" },
    });
    expect(second.undeclared).toEqual([]);
    expect(asks(host)).toHaveLength(1);
  });

  it("never asks a child", async () => {
    const { host } = hostWith({ person: [{ id: "per_child" }] });
    const run = await host.runAutomation("askByHand", {
      record: { object: "person", id: "per_child" },
    });
    expect(run.undeclared).toEqual([]);
    expect(asks(host)).toEqual([]);
  });
});

describe("unhappyAnswer", () => {
  const review = (rating: number): Rows => ({
    [REVIEW]: [
      { id: "rev_1", person: "per_adult", rating, words: "Sekritwords", state: "private" },
    ],
  });

  it("tells the admins and makes a task linked to the Person, with none of the review's words", async () => {
    const { host } = hostWith(review(2));
    const run = await host.runAutomation("unhappyAnswer", {
      record: { object: REVIEW, id: "rev_1" },
    });
    expect(run.undeclared).toEqual([]);
    expect(run.notifications).toHaveLength(1);
    expect(run.notifications[0]?.title).toBe("A review needs a follow-up");
    const tasks = [...(host.records.get("task")?.values() ?? [])];
    expect(tasks).toMatchObject([
      {
        title: "Follow up a review",
        assigneeId: null,
        links: [{ object: "person", id: "per_adult" }],
      },
    ]);
    expect(JSON.stringify([run.notifications, tasks])).not.toContain("Sekritwords");
  });

  it("does nothing for a rating above the one in Settings", async () => {
    const { host } = hostWith(review(4));
    const run = await host.runAutomation("unhappyAnswer", {
      record: { object: REVIEW, id: "rev_1" },
    });
    expect(run.undeclared).toEqual([]);
    expect(run.notifications).toEqual([]);
    expect([...(host.records.get("task")?.values() ?? [])]).toEqual([]);
  });

  it("follows up a 4-star review when Settings say so", async () => {
    const { host } = hostWith(review(4), { unhappyAtOrBelow: 4 });
    const run = await host.runAutomation("unhappyAnswer", {
      record: { object: REVIEW, id: "rev_1" },
    });
    expect(run.notifications).toHaveLength(1);
  });
});

describe("reviewsWaiting", () => {
  const rows: Row[] = [
    { id: "rev_1", person: "per_adult", rating: 5, state: "consented", publishState: "draft" },
    {
      id: "rev_2",
      person: "per_other",
      rating: 4,
      state: "consented",
      publishState: "unpublished",
    },
    { id: "rev_3", person: "per_other", rating: 5, state: "consented", publishState: "published" },
    { id: "rev_4", person: "per_other", rating: 5, state: "private", publishState: "draft" },
  ];

  it("tells the admins how many consented reviews wait for approval", async () => {
    const { host } = hostWith({ [REVIEW]: rows });
    const run = await host.runAutomation("reviewsWaiting", { period: "2026-12-22T08:00" });
    expect(run.undeclared).toEqual([]);
    expect(run.notifications).toHaveLength(1);
    expect(run.notifications[0]?.body).toBe(
      "2 reviews are waiting for a person to approve. Nothing is shown until then.",
    );
  });

  it("says nothing when none wait", async () => {
    const { host } = hostWith({ [REVIEW]: rows.slice(2) });
    const run = await host.runAutomation("reviewsWaiting", { period: "2026-12-22T08:00" });
    expect(run.undeclared).toEqual([]);
    expect(run.notifications).toEqual([]);
  });
});
