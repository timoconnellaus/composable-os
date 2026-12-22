// The bug review of 22 December 2026: each test here failed before its fix. They run against the
// SDK's test host with fakes that answer as the real host does where the bug needs it: lists come
// in pages, and a second progress row for one lesson is refused once the object says it is unique.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import courses from "../index.ts";
import type { Lesson, Outline } from "../outline.ts";

const STUDENT = { kind: "customer", customerId: "cus_1", personId: "per_student" } as const;
const PAST = "2020-01-01T00:00:00.000Z";
const FUTURE = "2999-01-01T00:00:00.000Z";

const lessons = (count: number): Lesson[] =>
  Array.from({ length: count }, (_, i) => ({
    kind: "text" as const,
    key: `l-${i + 1}`,
    title: `Lesson ${i + 1}`,
  }));
const outlineOf = (count: number): Outline => ({
  sections: [{ key: "all", title: "All", lessons: lessons(count) }],
});

type Row = Record<string, unknown> & { id: string };

function hostWith(
  options: { held?: string[]; lessons?: number; enrolments?: Row[]; progress?: Row[] } = {},
) {
  let host: TestHost;
  let made = 0;
  const rows = (object: string) =>
    [...(host.records.get(object)?.values() ?? [])].map((v) => ({
      object,
      id: String(v.id),
      values: v as Record<string, unknown>,
    }));
  // Pages as the host's lists do: `limit` rows, and a cursor while there are more.
  const page = (input: Record<string, unknown>) => {
    const filter = input.filter as
      | { field?: string; value?: unknown; and?: { field: string; value: unknown }[] }
      | undefined;
    const conditions =
      filter?.and ?? (filter?.field ? [filter as { field: string; value: unknown }] : []);
    const all = rows(String(input.object)).filter((r) =>
      conditions.every((c) => r.values[c.field] === c.value),
    );
    const from = input.cursor ? Number(input.cursor) : 0;
    const limit = Number(input.limit ?? 50);
    return {
      items: all.slice(from, from + limit),
      nextCursor: from + limit < all.length ? String(from + limit) : null,
      currency: "AUD",
    };
  };
  const one = (input: Record<string, unknown>) => {
    const found = rows(String(input.object)).find((r) => r.id === input.id);
    if (!found) throw Object.assign(new Error("not found"), { code: "not_found" });
    return found;
  };
  host = createTestHost(courses, {
    validate: { knownObjects: ["programs.program", "programs.assignment", "programs.session"] },
    records: {
      "courses.course": [
        {
          id: "rec_course",
          title: "Handstands 101",
          price: 99,
          outline: outlineOf(options.lessons ?? 3),
        },
      ],
      "courses.bundle": [
        { id: "rec_bundle", title: "Starter", courses: { items: ["rec_course"] }, price: 150 },
      ],
      "courses.enrolment": (options.enrolments ?? []) as never,
      "courses.progress": (options.progress ?? []) as never,
    },
    operations: {
      "public.list": page,
      "public.get": one,
      "my.list": page,
      "my.get": one,
      "my.create": (input) => {
        const object = String(input.object);
        const values: Record<string, unknown> = {
          holder: STUDENT.personId,
          ...(input.values as object),
        };
        // The host's answer to a second row under a declared rule (ADR 0502).
        const declared = (
          courses.objects as Record<string, { unique?: readonly { fields: readonly string[] }[] }>
        )[object.split(".")[1] ?? ""];
        for (const rule of declared?.unique ?? []) {
          const twin = rows(object).find((r) =>
            rule.fields.every((f) => r.values[f] === values[f]),
          );
          if (twin) {
            throw Object.assign(new Error("There is already one"), {
              code: "conflict",
              details: { rule: "unique", existing: twin.id },
            });
          }
        }
        made += 1;
        const id = `rec_new_${made}`;
        host.records.get(object)?.set(id, { ...values, id });
        return { id };
      },
      "my.update": (input) => {
        const store = host.records.get(String(input.object));
        const before = store?.get(String(input.id)) ?? {};
        store?.set(String(input.id), { ...before, ...(input.values as object) } as never);
        return {};
      },
      "access.check": (input) => ({
        held: (input.ids as string[]).filter((i) => options.held?.includes(i)),
      }),
      "order.start": () => ({ id: "ord_1", state: "pending", currency: "AUD", total: 15000 }),
    },
  });
  return host;
}

const progressOf = (host: TestHost) => [...(host.records.get("courses.progress")?.values() ?? [])];

describe("progress: one row per student per lesson", () => {
  it("the manifest says a student has one progress row per lesson of a course", () => {
    expect(courses.objects.progress?.unique).toEqual([
      { fields: ["holder", "course", "lessonKey"] },
    ]);
  });

  it("two first writes at once leave one row, and the lesson done", async () => {
    const host = hostWith({ held: ["rec_course"] });
    // The player's last position and its "done" arrive together: both find no row yet.
    const [a, b] = await Promise.all([
      host.runTool<{ state: string }>(
        "progress",
        { courseId: "rec_course", lessonKey: "l-1", position: 30 },
        { caller: STUDENT },
      ),
      host.runTool<{ state: string }>(
        "progress",
        { courseId: "rec_course", lessonKey: "l-1", state: "done" },
        { caller: STUDENT },
      ),
    ]);
    expect([a.state, b.state]).toContain("done");
    expect(progressOf(host)).toHaveLength(1);
    expect(progressOf(host)[0]).toMatchObject({ lessonKey: "l-1", state: "done" });
  });

  it("a course of more than 200 lessons: a row past the first page is updated and counted", async () => {
    const progress = lessons(230).map((l, i) => ({
      id: `rec_p${i + 1}`,
      holder: STUDENT.personId,
      course: "rec_course",
      lessonKey: l.key,
      state: i === 229 ? "started" : "done",
    }));
    const host = hostWith({ held: ["rec_course"], lessons: 230, progress });
    const out = await host.runTool<{ done: number; counted: number; complete: boolean }>(
      "progress",
      { courseId: "rec_course", lessonKey: "l-230", state: "done" },
      { caller: STUDENT },
    );
    expect(out).toMatchObject({ done: 230, counted: 230, complete: true });
    expect(progressOf(host)).toHaveLength(230);
    expect(host.calls.some((c) => c.operation === "my.create")).toBe(false);
  });
});

describe("enrolments that give nothing now", () => {
  const enrolment = (values: Record<string, unknown>): Row => ({
    id: `rec_e_${String(values.source)}_${String(values.status)}`,
    holder: STUDENT.personId,
    ...values,
  });

  it("buy: a bundle given until a date that has passed can be bought", async () => {
    const host = hostWith({
      enrolments: [
        enrolment({ bundle: "rec_bundle", source: "staff", status: "active", until: PAST }),
      ],
    });
    const order = await host.runTool<{ id: string }>(
      "buy",
      { bundleId: "rec_bundle" },
      { caller: STUDENT },
    );
    expect(order.id).toBe("ord_1");
  });

  it("buy: a bundle still held is refused, behind any number of refunded ones", async () => {
    const refunded = Array.from({ length: 6 }, (_, i) => ({
      ...enrolment({ bundle: "rec_bundle", source: "purchase", status: "void" }),
      id: `rec_void_${i}`,
    }));
    const host = hostWith({
      enrolments: [
        ...refunded,
        enrolment({ bundle: "rec_bundle", source: "purchase", status: "active", until: FUTURE }),
      ],
    });
    await expect(
      host.runTool("buy", { bundleId: "rec_bundle" }, { caller: STUDENT }),
    ).rejects.toThrow(/No courses.bundle/);
  });

  it("myCourses: a refunded purchase does not explain a course held through a subscription", async () => {
    const host = hostWith({
      held: ["rec_course"],
      enrolments: [
        enrolment({ course: "rec_course", source: "purchase", status: "void" }),
        enrolment({ course: "rec_course", source: "import", status: "ended", completed: true }),
        enrolment({ course: "rec_course", source: "staff", status: "active", until: PAST }),
      ],
    });
    const out = await host.runTool<{ courses: { id: string; why: string; complete: boolean }[] }>(
      "myCourses",
      {},
      { caller: STUDENT },
    );
    expect(out.courses).toEqual([
      expect.objectContaining({ id: "rec_course", why: "subscription", complete: false }),
    ]);
  });

  it("myCourses: the enrolment that gives access now names why, not an older ended one", async () => {
    const host = hostWith({
      held: ["rec_course"],
      enrolments: [
        enrolment({ course: "rec_course", source: "staff", status: "ended" }),
        enrolment({ course: "rec_course", source: "purchase", status: "active" }),
      ],
    });
    const out = await host.runTool<{ courses: { why: string }[] }>(
      "myCourses",
      {},
      { caller: STUDENT },
    );
    expect(out.courses.map((c) => c.why)).toEqual(["bought"]);
  });
});
