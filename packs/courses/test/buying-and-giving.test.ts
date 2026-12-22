// Selling a course and giving one away: what a buyer's order is started with, what is refused
// before the host is asked, what staff record when they give or end access, and who may call what.
// The price, the sale window and what a paid line grants are the host's (apps/runner tests them);
// these tests hold the tools to asking the host the right thing and adding no rule of their own.
import { describe, expect, it } from "vitest";
import courses from "../index.ts";
import { called, enrolment, inputOf, PUBLIC, STAFF, STUDENT, seam } from "./seam.ts";

interface Order {
  id: string;
  state: string;
  currency: string;
  total: number;
  token: string | null;
}

describe("buying", () => {
  it("a signed-in customer's order is one course, paid in full, as themselves", async () => {
    const host = seam();
    const order = await host.runTool<Order>("buy", { courseId: "rec_course" }, { caller: STUDENT });
    expect(order).toEqual({
      id: "ord_1",
      state: "pending",
      currency: "AUD",
      total: 9900,
      token: null,
    });
    // No price, no email and no person: the host prices it and knows who is signed in.
    expect(inputOf(host, "order.start")).toEqual({
      lines: [{ object: "courses.course", id: "rec_course", quantity: 1 }],
      pay: "full",
    });
  });

  it("a guest's order carries their email and what they agreed to, and answers with their key", async () => {
    const host = seam();
    const agreements = [{ versionId: "ver_terms", typedName: "Alex Guest" }];
    const order = await host.runTool<Order>(
      "buy",
      { bundleId: "rec_bundle", email: "  guest@example.test ", agreements },
      { caller: PUBLIC },
    );
    expect(order.token).toBe("tok_guest");
    expect(inputOf(host, "order.start")).toEqual({
      lines: [{ object: "courses.bundle", id: "rec_bundle", quantity: 1 }],
      pay: "full",
      email: "guest@example.test",
      agreements,
    });
    // A visitor holds nothing and has no rows of their own: nothing is asked about either.
    expect(called(host)).toEqual(["order.start"]);
  });

  it("a bundle the customer already holds is refused as one that does not exist", async () => {
    const host = seam({ enrolments: [enrolment("rec_e1", { bundle: "rec_bundle" })] });
    await expect(
      host.runTool("buy", { bundleId: "rec_bundle" }, { caller: STUDENT }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(called(host)).not.toContain("order.start");
  });

  it("a bundle can be bought again once its enrolment was refunded or ended", async () => {
    for (const status of ["void", "ended"]) {
      const host = seam({ enrolments: [enrolment("rec_e1", { bundle: "rec_bundle", status })] });
      const order = await host.runTool<Order>(
        "buy",
        { bundleId: "rec_bundle" },
        { caller: STUDENT },
      );
      expect(order.id).toBe("ord_1");
    }
  });

  it("holding another bundle does not stop this one being bought", async () => {
    const host = seam({ enrolments: [enrolment("rec_e1", { bundle: "rec_other_bundle" })] });
    const order = await host.runTool<Order>("buy", { bundleId: "rec_bundle" }, { caller: STUDENT });
    expect(order.id).toBe("ord_1");
  });

  it("a course already held is not charged for twice: no order is started", async () => {
    const host = seam({ held: ["rec_course"] });
    await expect(
      host.runTool("buy", { courseId: "rec_course" }, { caller: STUDENT }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(called(host)).toEqual(["access.check"]);
  });

  it("refuses a course and a bundle in one order, and neither", async () => {
    const host = seam();
    await expect(
      host.runTool("buy", { courseId: "rec_course", bundleId: "rec_bundle" }, { caller: STUDENT }),
    ).rejects.toThrow();
    await expect(host.runTool("buy", { email: "a@b.test" }, { caller: PUBLIC })).rejects.toThrow();
    expect(called(host)).toEqual([]);
  });

  it("passes on the host's refusal of a course not on sale yet, as the host worded it", async () => {
    const host = seam({
      operations: {
        "order.start": () => {
          throw Object.assign(new Error("Handstands 101 is not on sale yet"), {
            code: "invalid_input",
            details: { rule: "sale_window" },
          });
        },
      },
    });
    await expect(
      host.runTool("buy", { courseId: "rec_course" }, { caller: STUDENT }),
    ).rejects.toMatchObject({
      code: "invalid_input",
      message: "Handstands 101 is not on sale yet",
      details: { rule: "sale_window" },
    });
  });
});

describe("the catalogue", () => {
  interface Catalogue {
    courses: { id: string; price: number | null; lessons: number }[];
    bundles: { id: string; courses: string[]; price: number | null }[];
    themes: { id: string; name: string | null }[];
    currency: string | null;
  }

  it("asks the host for the theme and level a visitor picked", async () => {
    const host = seam();
    await host.runTool("catalogue", { theme: "rec_theme", level: 2 }, { caller: PUBLIC });
    const asked = host.calls.find(
      (c) => (c.input as { object?: string }).object === "courses.course",
    )?.input as { filter: unknown };
    expect(asked.filter).toEqual({
      and: [
        { field: "theme", op: "eq", value: "rec_theme" },
        { field: "level", op: "eq", value: 2 },
      ],
    });
    await expect(host.runTool("catalogue", { level: 4 }, { caller: PUBLIC })).rejects.toThrow();
  });

  it("only ever reads what the public may read: a draft cannot reach it", async () => {
    const host = seam();
    await host.runTool("catalogue", {}, { caller: STUDENT });
    await host.runTool("plans", {}, { caller: STUDENT });
    expect(new Set(called(host))).toEqual(new Set(["public.list"]));
  });

  it("shows a course with no outline and no price as it is: no lessons, no made-up price", async () => {
    const host = seam({ courses: [{ id: "rec_bare", title: "Bare" }] });
    const out = await host.runTool<Catalogue>("catalogue", {}, { caller: PUBLIC });
    expect(out.courses).toEqual([
      expect.objectContaining({ id: "rec_bare", price: null, lessons: 0, cover: null }),
    ]);
  });

  it("lists a bundle's courses as its published version names them", async () => {
    const host = seam({
      bundles: [{ id: "rec_b", title: "Odd", price: 10, courses: { items: ["rec_a", 7, null] } }],
    });
    const out = await host.runTool<Catalogue>("catalogue", {}, { caller: PUBLIC });
    expect(out.bundles[0]?.courses).toEqual(["rec_a"]);
  });

  it("offers the plans with their monthly price and free trial, none when there are none", async () => {
    const some = await seam({
      plans: [
        { id: "rec_m", title: "Monthly", price: 29, trialDays: 7, description: "Everything" },
        { id: "rec_n", title: "No trial", price: 19 },
      ],
    }).runTool<{ plans: Record<string, unknown>[]; currency: string }>(
      "plans",
      {},
      { caller: PUBLIC },
    );
    expect(some.plans).toEqual([
      { id: "rec_m", title: "Monthly", description: "Everything", price: 29, trialDays: 7 },
      { id: "rec_n", title: "No trial", description: null, price: 19, trialDays: null },
    ]);
    expect(some.currency).toBe("AUD");
    const none = await seam().runTool<{ plans: unknown[] }>("plans", {}, { caller: PUBLIC });
    expect(none.plans).toEqual([]);
  });
});

describe("staff giving and ending access", () => {
  const give = (host: ReturnType<typeof seam>, input: Record<string, unknown>) =>
    host.runTool<{ enrolmentId: string; status: string; source: string }>("enrol", input, {
      caller: STAFF,
    });
  const row = (host: ReturnType<typeof seam>, id: string) =>
    host.records.get("courses.enrolment")?.get(id) as Record<string, unknown>;

  it("records who gave it and why, from now, for as long as the course is offered", async () => {
    const host = seam();
    const before = Date.now();
    const out = await give(host, {
      personId: "per_student",
      courseId: "rec_course",
      reason: "  Competition prize ",
    });
    expect(out).toMatchObject({ status: "active", source: "staff" });
    const made = row(host, out.enrolmentId);
    expect(made).toMatchObject({
      holder: "per_student",
      course: "rec_course",
      source: "staff",
      reason: "Competition prize (Sam)",
    });
    expect(made).not.toHaveProperty("until");
    expect(made).not.toHaveProperty("bundle");
    // No order: nothing was paid.
    expect(made).not.toHaveProperty("order");
    expect(Date.parse(String(made.from))).toBeGreaterThanOrEqual(before);
  });

  it("gives a bundle until a date", async () => {
    const host = seam();
    const until = "2027-06-30T00:00:00+10:00";
    const out = await give(host, {
      personId: "per_student",
      bundleId: "rec_bundle",
      until,
      reason: "Trial term",
    });
    expect(row(host, out.enrolmentId)).toMatchObject({ bundle: "rec_bundle", until });
    expect(row(host, out.enrolmentId)).not.toHaveProperty("course");
  });

  it("gives each enrolment its own code, so two gifts never collide", async () => {
    const host = seam();
    const input = { personId: "per_student", courseId: "rec_course", reason: "Twice" };
    const a = await give(host, input);
    const b = await give(host, { ...input, personId: "per_other" });
    const codes = [row(host, a.enrolmentId).code, row(host, b.enrolmentId).code];
    expect(codes[0]).toMatch(/^staff-/);
    expect(codes[0]).not.toBe(codes[1]);
  });

  it("refuses a gift with no reason, a date that is not one, and a course with a bundle", async () => {
    const host = seam();
    const base = { personId: "per_student", courseId: "rec_course", reason: "Because" };
    for (const bad of [
      { ...base, reason: "  x " },
      { ...base, until: "next Friday" },
      { ...base, until: "2027-06-30" },
      { ...base, bundleId: "rec_bundle" },
      { personId: "per_student", reason: "Nothing named" },
    ]) {
      await expect(give(host, bad)).rejects.toThrow();
    }
    expect(host.records.get("courses.enrolment")?.size).toBe(0);
  });

  it("ends an imported enrolment with the reason, and says where it had come from", async () => {
    const host = seam({
      enrolments: [enrolment("rec_e1", { course: "rec_course", source: "import" })],
    });
    const out = await host.runTool(
      "endEnrolment",
      { enrolmentId: "rec_e1", reason: "Chargeback on the old platform" },
      { caller: STAFF },
    );
    expect(out).toEqual({ enrolmentId: "rec_e1", status: "ended", source: "import" });
    expect(row(host, "rec_e1")).toMatchObject({
      status: "ended",
      reason: "Chargeback on the old platform",
    });
  });

  it("does not end one twice, or touch one a refund has voided", async () => {
    for (const status of ["ended", "void"]) {
      const host = seam({
        enrolments: [
          enrolment("rec_e1", { course: "rec_course", source: "staff", status, reason: "First" }),
        ],
      });
      await expect(
        host.runTool(
          "endEnrolment",
          { enrolmentId: "rec_e1", reason: "Second" },
          { caller: STAFF },
        ),
      ).rejects.toMatchObject({ code: "conflict" });
      expect(row(host, "rec_e1")).toMatchObject({ status, reason: "First" });
    }
  });

  it("leaves a bought enrolment alone: it ends by a refund, and one with no source counts as bought", async () => {
    for (const source of ["purchase", undefined]) {
      const host = seam({
        enrolments: [
          { id: "rec_e1", holder: "per_student", course: "rec_course", status: "active", source },
        ],
      });
      await expect(
        host.runTool("endEnrolment", { enrolmentId: "rec_e1", reason: "Wrong" }, { caller: STAFF }),
      ).rejects.toMatchObject({ code: "invalid_input", details: { reason: "bought" } });
      expect(called(host)).not.toContain("record.update");
      expect(row(host, "rec_e1").status).toBe("active");
    }
  });

  it("is not found for an enrolment that does not exist", async () => {
    await expect(
      seam().runTool(
        "endEnrolment",
        { enrolmentId: "rec_nope", reason: "Gone" },
        { caller: STAFF },
      ),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("who may do what", () => {
  const tools = seam().manifest.tools;
  const audiences = (tool: string) => tools[tool]?.audiences ?? ["staff"];

  it("only staff give, end, count and draft; giving and ending need their own permission", () => {
    for (const tool of ["enrol", "endEnrolment", "stats", "draft"]) {
      expect(audiences(tool)).toEqual(["staff"]);
    }
    expect(tools.enrol?.permission).toBe("courses:enrol");
    expect(tools.endEnrolment?.permission).toBe("courses:enrol");
    expect(courses.grantable).toEqual(["courses:enrol"]);
  });

  it("a visitor browses and starts an order; everything about a student needs them signed in", () => {
    const open = Object.keys(tools).filter((t) => audiences(t).includes("public"));
    expect(open.sort()).toEqual(["buy", "catalogue", "course", "plans"]);
    for (const tool of ["progress", "myCourses", "startSession"]) {
      expect(audiences(tool)).toEqual(["customer"]);
    }
    expect(audiences("lesson").sort()).toEqual(["customer", "staff"]);
  });

  it("a student reads their own enrolments and changes none; progress is theirs only with access", () => {
    const { enrolment: e, progress: p } = courses.objects;
    expect(e?.customer).toMatchObject({ field: "holder", write: [] });
    // What staff wrote about why it was given or ended, and its order, are not the student's to read.
    expect(e?.customer?.read).not.toContain("reason");
    expect(e?.customer?.read).not.toContain("order");
    expect(e?.customer?.read).not.toContain("code");
    expect(p?.customer).toMatchObject({ field: "holder", requireAccess: ["course"] });
    // A student cannot hand a row to someone else or say it was imported.
    expect(p?.customer?.write).not.toContain("holder");
    expect(p?.customer?.write).not.toContain("source");
  });

  it("only staff end or reopen an enrolment, and only the host voids one, for good", () => {
    const moves = courses.objects.enrolment?.states?.moves ?? [];
    expect(courses.objects.enrolment?.states?.initial).toBe("active");
    for (const move of moves) expect(move.by).not.toContain("customer");
    const voiding = moves.filter((m) => m.to === "void");
    expect(voiding).toEqual([{ from: ["active", "ended"], to: "void", by: ["host"], final: true }]);
    expect(moves.some((m) => ([m.from].flat() as string[]).includes("void"))).toBe(false);
  });

  it("what is paid for grants one enrolment to the buyer, voided by a full refund", () => {
    const { course, bundle, plan } = courses.objects;
    expect(course?.sellable?.grants).toMatchObject({
      object: "enrolment",
      set: { holder: "order.person", course: "item", order: "order" },
      void: "void",
    });
    expect(bundle?.sellable?.grants).toMatchObject({
      object: "enrolment",
      set: { holder: "order.person", bundle: "item", order: "order" },
      void: "void",
    });
    // A plan is subscribed to, never put on an order: it grants no enrolment.
    expect(plan?.sellable).not.toHaveProperty("grants");
    // Access counts only an active enrolment inside its date, for the course or a bundle with it.
    expect(course?.access?.sources.slice(0, 2)).toEqual([
      { via: "courses.enrolment", field: "course", states: ["active"], until: "until" },
      {
        via: "courses.enrolment",
        field: "bundle",
        through: "courses",
        states: ["active"],
        until: "until",
      },
    ]);
  });

  it("the public reads a course's price and outline but nothing of who is enrolled", () => {
    const { enrolment: e, progress: p, course } = courses.objects;
    expect(e).not.toHaveProperty("public");
    expect(p).not.toHaveProperty("public");
    expect(course?.public?.read).toEqual(expect.arrayContaining(["price", "outline", "trailer"]));
  });
});
