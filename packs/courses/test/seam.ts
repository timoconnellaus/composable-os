// A test host for the Courses tools whose host operations answer as the seam does for these tests:
// a customer reads a course with its lessons' material only when they hold access (a free preview
// excepted), `access.check` answers from the list the test gives, and their own rows (`my.*`) are
// the store's. The rules themselves are the host's and are tested against it in
// apps/runner/test/courses.test.ts; this is the smallest stand-in that lets a tool be asked what a
// student, a visitor and staff would ask it.
import { redactDocument } from "@composable-os/sdk";
import { createTestHost, type TestHost, type TestHostOptions } from "@composable-os/sdk/testing";
import courses from "../index.ts";
import type { Outline } from "../outline.ts";
import { OUTLINE_BESIDE_PROGRAMS } from "./outline-schema.ts";

export const STAFF = { kind: "staff", userId: "usr_admin", name: "Sam" } as const;
export const STUDENT = { kind: "customer", customerId: "cus_1", personId: "per_student" } as const;
export const PUBLIC = { kind: "public" } as const;

export const KNOWN = {
  knownObjects: ["programs.program", "programs.assignment", "programs.session"],
};

/** A course of two sections: a free preview, a video, a page, a session and a download. */
export const outline: Outline = {
  sections: [
    {
      key: "start",
      title: "Start here",
      lessons: [
        {
          kind: "video",
          key: "welcome",
          title: "Welcome",
          preview: true,
          duration: 3,
          video: { media: "med_preview" },
        },
        {
          kind: "video",
          key: "wrists",
          title: "Wrists",
          duration: 8,
          video: { media: "med_wrists", poster: "med_poster" },
        },
        {
          kind: "text",
          key: "notes",
          title: "Notes",
          body: { blocks: [{ type: "paragraph", content: [{ type: "text", text: "Read me" }] }] },
        },
      ],
    },
    {
      key: "train",
      title: "Train",
      lessons: [
        {
          kind: "session",
          key: "day-1",
          title: "Day one",
          program: "rec_program",
          week: 1,
          session: 0,
        },
        { kind: "download", key: "sheet", title: "Worksheet", file: "med_sheet" },
      ],
    },
  ],
};

type Row = Record<string, unknown> & { id: string };

export interface SeamOptions {
  /** The courses the host says the student holds access to. */
  held?: string[];
  courses?: Row[];
  bundles?: Row[];
  /** Bundles that are no longer published: the student's enrolment names one, the public reads none. */
  unpublishedBundles?: string[];
  enrolments?: Row[];
  progress?: Row[];
  plans?: Row[];
  programs?: Row[];
  sessions?: Row[];
  ai?: TestHostOptions["ai"];
  operations?: TestHostOptions["operations"];
}

export const COURSE_ROW: Row = {
  id: "rec_course",
  title: "Handstands 101",
  slug: "handstands-101",
  theme: "rec_theme",
  level: 1,
  price: 99,
  outline,
};

/** The Courses pack on a test host that answers as the seam would. */
export function seam(options: SeamOptions = {}): TestHost {
  let host: TestHost;
  let made = 0;
  const holds = (courseId: string) => options.held?.includes(courseId) ?? false;
  const rows = (object: string) =>
    [...(host.records.get(object)?.values() ?? [])].map((v) => {
      const { id, ...values } = v;
      return { object, id: String(id), values: values as Record<string, unknown> };
    });
  /** A course as a customer or a visitor reads it: holders' parts only for a holder. */
  const asRead = (row: ReturnType<typeof rows>[number]) =>
    row.object === "courses.course" && row.values.outline
      ? {
          ...row,
          values: {
            ...row.values,
            outline: redactDocument(OUTLINE_BESIDE_PROGRAMS, row.values.outline, {
              holder: holds(row.id),
            }),
          },
        }
      : row;
  const filtered = (input: Record<string, unknown>) => {
    const filter = input.filter as
      | { field?: string; value?: unknown; and?: { field: string; value: unknown }[] }
      | undefined;
    const conditions =
      filter?.and ?? (filter?.field ? [filter as { field: string; value: unknown }] : []);
    return rows(String(input.object))
      .filter((r) => conditions.every((c) => r.values[c.field] === c.value))
      .map(asRead);
  };
  const page = (input: Record<string, unknown>) => ({
    items: filtered(input),
    nextCursor: null,
    currency: "AUD",
  });
  const one = (input: Record<string, unknown>) => {
    const found = rows(String(input.object)).find((r) => r.id === input.id);
    if (!found || options.unpublishedBundles?.includes(found.id)) {
      throw Object.assign(new Error("not found"), { code: "not_found" });
    }
    return asRead(found);
  };
  host = createTestHost(courses, {
    validate: KNOWN,
    ...(options.ai ? { ai: options.ai } : {}),
    records: {
      "courses.theme": [{ id: "rec_theme", name: "Handstands", order: 1 }],
      "courses.course": (options.courses ?? [COURSE_ROW]) as never,
      "courses.bundle": (options.bundles ?? [
        {
          id: "rec_bundle",
          title: "Starter",
          courses: { items: ["rec_course", "rec_other"] },
          price: 150,
        },
      ]) as never,
      "courses.enrolment": (options.enrolments ?? []) as never,
      "courses.progress": (options.progress ?? []) as never,
      "courses.plan": (options.plans ?? []) as never,
      "programs.program": (options.programs ?? []) as never,
      "programs.session": (options.sessions ?? []) as never,
      "programs.assignment": [],
    },
    operations: {
      "public.list": page,
      "public.get": one,
      "my.list": page,
      "my.get": one,
      "my.create": (input) => {
        made += 1;
        const id = `rec_made${made}`;
        host.records.get(String(input.object))?.set(id, { id, ...(input.values as object) });
        return { id };
      },
      "my.update": (input) => {
        const store = host.records.get(String(input.object));
        const before = store?.get(String(input.id));
        if (!before) throw Object.assign(new Error("not found"), { code: "not_found" });
        store?.set(String(input.id), { ...before, ...(input.values as object) });
        return {};
      },
      "access.check": (input) => ({ held: (input.ids as string[]).filter(holds) }),
      "order.start": (input) => ({
        id: "ord_1",
        state: "pending",
        currency: "AUD",
        total: 9900,
        token: input.email ? "tok_guest" : null,
      }),
      "media.list": () => ({ items: [], nextCursor: null }),
      "query.sql": () => ({ rows: [] }),
      "settings.get": () => ({ timezone: "UTC" }),
      ...options.operations,
    },
  });
  return host;
}

/** The operations a tool called, in order. */
export const called = (host: TestHost) => host.calls.map((c) => c.operation);

/** The input of the first call of an operation. */
export const inputOf = (host: TestHost, operation: string) =>
  host.calls.find((c) => c.operation === operation)?.input as Record<string, unknown> | undefined;

/** A progress row of the student's. */
export const progressRow = (lessonKey: string, state: "started" | "done", more: object = {}) => ({
  id: `rec_p_${lessonKey}`,
  holder: "per_student",
  course: "rec_course",
  lessonKey,
  state,
  ...more,
});

/** An active enrolment of the student's. */
export const enrolment = (id: string, values: Record<string, unknown>) => ({
  id,
  holder: "per_student",
  status: "active",
  source: "purchase",
  ...values,
});
