// The pack's client entry: the words a member reads about their subscription, trial and offer,
// when a playing video asks for a new token, the course builder's edits of an outline, and which
// hooks each kind of client app is given. All of it is display and plain functions: what a member
// may watch or is charged is the host's.
import { validateDocument } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import {
  COURSES_HOOKS_CALL,
  type ContinuationOffer,
  type CourseSubscription,
  createCoursesHooks,
  hostMediaUrl,
  isLive,
  lessonKindsOf,
  mediaPath,
  newKey,
  noTrialWords,
  offerFor,
  offerWords,
  outlineEdits,
  PLAYBACK_REFRESH_BEFORE_MS,
  refreshInMs,
  subscriptionStatus,
} from "../client/index.ts";
import { lessonsOf, OUTLINE_SCHEMA, type Outline } from "../outline.ts";
import { OUTLINE_BESIDE_PROGRAMS } from "./outline-schema.ts";
import { outline } from "./seam.ts";

const sub = (over: Partial<CourseSubscription>): CourseSubscription => ({
  id: "sub_1",
  state: "active",
  planObject: "courses.plan",
  planId: "rec_plan",
  planTitle: "Every course",
  amount: 2900,
  currency: "AUD",
  interval: "month",
  intervalCount: 1,
  trialEnd: null,
  currentPeriodEnd: "2027-01-15T00:00:00Z",
  cancelAtPeriodEnd: false,
  cancelAt: null,
  endedAt: null,
  actionUrl: null,
  createdAt: "2026-12-15T00:00:00Z",
  ...over,
});

describe("the kinds of lesson the builder offers", () => {
  const has = (schema: unknown) => ({
    objects: [{ fields: [{ name: "outline", options: { document: { schema } } }] }],
  });

  it("are the host's own schema's: a training session only while Programs is on", () => {
    expect(lessonKindsOf(has(OUTLINE_BESIDE_PROGRAMS))).toContain("session");
    expect(lessonKindsOf(has(OUTLINE_SCHEMA))).toEqual(["video", "text", "download"]);
    expect(lessonKindsOf({ objects: [] })).toBeNull();
  });
});

describe("what a member is told about their subscription", () => {
  it("says when the next charge is, or when it ends once they have cancelled", () => {
    expect(subscriptionStatus(sub({}))).toBe("Active: next charge on 15 Jan 2027");
    expect(subscriptionStatus(sub({ cancelAtPeriodEnd: true }))).toBe(
      "Active until 15 Jan 2027, then it ends",
    );
    // An end date set by the business, not the period's end.
    expect(subscriptionStatus(sub({ cancelAt: "2027-03-01T00:00:00Z" }))).toBe(
      "Active until 1 Mar 2027, then it ends",
    );
  });

  it("says a trial is free until its end and then charged, or that nothing will be charged if cancelled", () => {
    const trial = sub({ state: "trialing", trialEnd: "2026-12-22T00:00:00Z" });
    expect(subscriptionStatus(trial)).toBe("Free until 22 Dec 2026, then charged each month");
    expect(subscriptionStatus({ ...trial, cancelAtPeriodEnd: true })).toBe(
      "Free, ending on 15 Jan 2027: nothing will be charged",
    );
    // Free time with no trial date (a continuation): until the period ends.
    expect(subscriptionStatus(sub({ state: "trialing", interval: "year" }))).toBe(
      "Free until 15 Jan 2027, then charged each year",
    );
  });

  it("tells a member with a failed payment whether it needs them or will be tried again", () => {
    expect(subscriptionStatus(sub({ state: "past_due" }))).toBe(
      "A payment failed: the payment provider will try again",
    );
    expect(
      subscriptionStatus(sub({ state: "past_due", actionUrl: "https://pay.example.test/c" })),
    ).toBe("A payment needs you to confirm it");
    expect(subscriptionStatus(sub({ state: "unpaid" }))).toBe(
      "Unpaid: update your card to keep watching",
    );
  });

  it("has words for every other state, with the day it ended when the host gives one", () => {
    expect(subscriptionStatus(sub({ state: "paused" }))).toBe("Paused");
    expect(subscriptionStatus(sub({ state: "incomplete" }))).toBe("Waiting for its first payment");
    expect(subscriptionStatus(sub({ state: "expired" }))).toBe(
      "Never started: its first payment did not go through",
    );
    expect(subscriptionStatus(sub({ state: "ended" }))).toBe("Ended");
    expect(subscriptionStatus(sub({ state: "ended", endedAt: "2026-11-30T00:00:00Z" }))).toBe(
      "Ended on 30 Nov 2026",
    );
  });

  it("offers cancel, resume and pay on every subscription but one that ended or never started", () => {
    const states: CourseSubscription["state"][] = [
      "incomplete",
      "expired",
      "trialing",
      "active",
      "past_due",
      "unpaid",
      "paused",
      "ended",
    ];
    expect(states.filter((state) => isLive(sub({ state })))).toEqual([
      "incomplete",
      "trialing",
      "active",
      "past_due",
      "unpaid",
      "paused",
    ]);
  });
});

describe("what a member is told about a trial or an offer", () => {
  it("says why no free trial was given, and always that this one is paid from today", () => {
    const reasons = [
      "sign_in",
      "used",
      "permission",
      "held",
      "unconfirmed",
      "continuation",
    ] as const;
    const words = reasons.map(noTrialWords);
    expect(new Set(words).size).toBe(reasons.length);
    for (const w of words) expect(w).toMatch(/from today/);
    expect(noTrialWords("used")).toBe(
      "You have had your free trial on this plan, so this one is paid from today.",
    );
  });

  const offer = (over: Partial<ContinuationOffer> = {}): ContinuationOffer => ({
    id: "off_1",
    planObject: "courses.plan",
    planId: "rec_plan",
    freeUntil: "2027-02-10T00:00:00Z",
    chargedNow: false,
    askUs: false,
    ...over,
  });

  it("finds the member's offer for a course plan, and not one for another plan or product", () => {
    const offers = [
      offer({ id: "off_gym", planObject: "memberships.plan" }),
      offer({ id: "off_other", planId: "rec_other" }),
      offer(),
    ];
    expect(offerFor(offers, "rec_plan")?.id).toBe("off_1");
    expect(offerFor(offers, "rec_missing")).toBeUndefined();
    expect(offerFor(undefined, "rec_plan")).toBeUndefined();
  });

  it("says nothing is charged until the paid-up date, unless it is too soon or the plan is gone", () => {
    expect(offerWords(offer())).toBe(
      "Your subscription with us is paid up to 10 Feb 2027. Continue it here: nothing is charged until then.",
    );
    expect(offerWords(offer({ chargedNow: true }))).toMatch(/charged from today/);
    const ask = offerWords(offer({ askUs: true, chargedNow: true }));
    expect(ask).toMatch(/ask us/);
    expect(ask).toMatch(/nothing is charged before then/);
    expect(ask).not.toMatch(/charged from today/);
  });
});

describe("keeping a video playing", () => {
  const now = Date.parse("2026-12-22T08:00:00Z");
  const inMinutes = (m: number) => new Date(now + m * 60_000).toISOString();

  it("asks for a new token five minutes before the old one expires", () => {
    expect(PLAYBACK_REFRESH_BEFORE_MS).toBe(300_000);
    expect(refreshInMs(inMinutes(60), now)).toBe(55 * 60_000);
  });

  it("never asks more often than every ten seconds, even for a token about to expire or a bad date", () => {
    expect(refreshInMs(inMinutes(5), now)).toBe(10_000);
    expect(refreshInMs(inMinutes(-30), now)).toBe(10_000);
    expect(refreshInMs("not a date", now)).toBe(10_000);
  });
});

describe("where pictures are asked for", () => {
  it("on the site's own media route, at a whole width", () => {
    expect(mediaPath("med_1")).toBe("/api/media/med_1");
    expect(mediaPath("med_1", 640.4)).toBe("/api/media/med_1?w=640");
    expect(mediaPath("a/b c", 320, "https://site.example.test/")).toBe(
      "https://site.example.test/api/media/a%2Fb%20c?w=320",
    );
  });

  it("on the host for a phone, whatever slashes its address ends with", () => {
    const url = hostMediaUrl("https://host.example.test//");
    expect(url("med_1", 300)).toBe("https://host.example.test/api/v1/media/med_1?w=300");
    expect(url("med_1", 0)).toBe("https://host.example.test/api/v1/media/med_1");
  });
});

describe("the course builder's edits", () => {
  const keys = (o: Outline) => lessonsOf(o).map((l) => `${l.section}/${l.key}`);

  it("makes a key from a title that the host accepts and nothing else in the course uses", () => {
    expect(newKey("Wrist Prep!", new Set())).toBe("wrist-prep");
    expect(newKey("Wrist prep", new Set(["wrist-prep", "wrist-prep-2"]))).toBe("wrist-prep-3");
    expect(newKey("¡¡¡", new Set())).toBe("lesson");
    expect(newKey("x".repeat(80), new Set()).length).toBeLessThanOrEqual(40);
    // A lesson is not given a section's key, or the other way round.
    const withSection = outlineEdits.addLesson(outline, "start", "text", "Train");
    expect(keys(withSection)).toContain("start/train-2");
    const section = outlineEdits.addSection(outline, "Welcome");
    expect(section.sections.at(-1)).toEqual({ key: "welcome-2", title: "Welcome", lessons: [] });
  });

  it("never changes the outline it was given", () => {
    const before = structuredClone(outline);
    outlineEdits.addSection(outline, "More");
    outlineEdits.renameSection(outline, "start", "Begin");
    outlineEdits.removeSection(outline, "start");
    outlineEdits.addLesson(outline, "start", "video", "New");
    outlineEdits.updateLesson(outline, "wrists", { title: "Wrists two" });
    outlineEdits.removeLesson(outline, "wrists");
    outlineEdits.moveLesson(outline, "wrists", "train", 0);
    expect(outline).toEqual(before);
  });

  it("renaming a section or a lesson keeps its key, so students' progress stays with it", () => {
    const renamed = outlineEdits.renameSection(outline, "start", "Begin here");
    expect(renamed.sections[0]).toMatchObject({ key: "start", title: "Begin here" });
    const updated = outlineEdits.updateLesson(outline, "wrists", {
      title: "Wrists, again",
      key: "something-else",
      kind: "text",
      duration: 9,
    });
    expect(lessonsOf(updated).find((l) => l.title === "Wrists, again")).toMatchObject({
      key: "wrists",
      kind: "video",
      duration: 9,
      video: { media: "med_wrists" },
    });
    expect(keys(updated)).toEqual(keys(outline));
  });

  it("moves a lesson within its section and to another, keeping its key and everything in it", () => {
    const first = outlineEdits.moveLesson(outline, "notes", "start", 0);
    expect(keys(first).slice(0, 3)).toEqual(["start/notes", "start/welcome", "start/wrists"]);
    const across = outlineEdits.moveLesson(outline, "wrists", "train", 1);
    expect(keys(across)).toEqual([
      "start/welcome",
      "start/notes",
      "train/day-1",
      "train/wrists",
      "train/sheet",
    ]);
    expect(lessonsOf(across).find((l) => l.key === "wrists")).toMatchObject({
      video: { media: "med_wrists", poster: "med_poster" },
      duration: 8,
    });
    expect(validateDocument(OUTLINE_BESIDE_PROGRAMS, across).ok).toBe(true);
  });

  it("puts a lesson dropped past the end at the end, and before the start at the start", () => {
    expect(keys(outlineEdits.moveLesson(outline, "welcome", "train", 99)).at(-1)).toBe(
      "train/welcome",
    );
    expect(keys(outlineEdits.moveLesson(outline, "sheet", "start", -5))[0]).toBe("start/sheet");
  });

  it("loses no lesson when a move names a section or a lesson that is not there", () => {
    expect(outlineEdits.moveLesson(outline, "wrists", "nowhere", 0)).toEqual(outline);
    expect(outlineEdits.moveLesson(outline, "nothing", "train", 0)).toEqual(outline);
  });

  it("removes one lesson or one section and leaves the rest as they were", () => {
    expect(keys(outlineEdits.removeLesson(outline, "wrists"))).toEqual([
      "start/welcome",
      "start/notes",
      "train/day-1",
      "train/sheet",
    ]);
    expect(keys(outlineEdits.removeSection(outline, "start"))).toEqual([
      "train/day-1",
      "train/sheet",
    ]);
    expect(outlineEdits.removeLesson(outline, "nothing")).toEqual(outline);
  });

  it("adds a lesson to the end of its section only, and none of a kind it does not know", () => {
    const added = outlineEdits.addLesson(outline, "train", "download", "Meal plan");
    expect(keys(added).at(-1)).toBe("train/meal-plan");
    expect(added.sections[0]).toEqual(outline.sections[0]);
    expect(outlineEdits.addLesson(outline, "nowhere", "text", "Lost")).toEqual(outline);
    expect(outlineEdits.addLesson(outline, "train", "quiz" as never, "Quiz")).toEqual(outline);
  });
});

describe("the hooks a client app is given", () => {
  type AnyOptions = Record<string, unknown>;
  const react = {
    useQuery: (options: AnyOptions) => ({
      ...options,
      data: undefined,
      isPending: false,
      error: null,
    }),
    useMutation: (options: AnyOptions) => ({
      ...options,
      data: undefined,
      isPending: false,
      error: null,
    }),
  } as never;
  const asked: { name: string; input: unknown }[] = [];
  const clientHolding = (operations: readonly string[]) =>
    ({
      operations: Object.fromEntries(operations.map((o) => [o, {}])),
      query: (name: string, input: unknown) => {
        asked.push({ name, input });
        return { queryKey: [name, input], queryFn: async () => undefined };
      },
      mutation: (name: string) => ({ mutationKey: [name], mutationFn: async () => undefined }),
    }) as never;
  const hooksFor = (operations: readonly string[]) =>
    createCoursesHooks(react, clientHolding(operations)) as Record<
      string,
      (...args: unknown[]) => Record<string, unknown>
    >;
  const all = [...new Set(Object.values(COURSES_HOOKS_CALL).flat())];

  it("the public site's client browses, subscribes and buys, and has no hook for a student's lessons or for staff", () => {
    const hooks = hooksFor([
      "x.courses.catalogue",
      "x.courses.course",
      "x.courses.plans",
      "x.courses.buy",
      "order.checkout",
      "subscription.start",
    ]);
    expect(Object.keys(hooks).sort()).toEqual([
      "useBuy",
      "useCatalogue",
      "useCourse",
      "usePlans",
      "useSubscribe",
    ]);
  });

  it("buying needs both starting the order and paying it: a client with one has no buy hook", () => {
    expect(hooksFor(["x.courses.buy"])).not.toHaveProperty("useBuy");
    expect(hooksFor(["order.checkout"])).not.toHaveProperty("useBuy");
  });

  it("a client holding every operation gets every hook", () => {
    expect(Object.keys(hooksFor(all)).sort()).toEqual(Object.keys(COURSES_HOOKS_CALL).sort());
  });

  it("what a visitor typed to agree is not kept after the call (buying and subscribing)", () => {
    const hooks = hooksFor(all);
    const buy = hooks.useBuy?.() as { start: AnyOptions } | undefined;
    expect(buy?.start.gcTime).toBe(0);
    expect(hooks.useSubscribe?.().gcTime).toBe(0);
  });

  it("asks nothing until there is a course and a lesson to ask about", () => {
    const hooks = hooksFor(all);
    asked.length = 0;
    expect(hooks.useCourse?.(null).enabled).toBe(false);
    expect(hooks.useLesson?.("rec_course", null).enabled).toBe(false);
    expect(hooks.useStartSession?.(null, "day-1").enabled).toBe(false);
    expect(hooks.usePlayback?.(null).enabled).toBe(false);
    expect(asked).toEqual([]);
    expect(hooks.useLesson?.("rec_course", "wrists").enabled).toBe(true);
    expect(asked).toEqual([
      { name: "x.courses.lesson", input: { courseId: "rec_course", lessonKey: "wrists" } },
    ]);
  });

  it("plays a lesson's video by naming the course it is in, and renews the token while it plays", () => {
    const hooks = hooksFor(all);
    asked.length = 0;
    const playing = hooks.usePlayback?.({
      media: "med_wrists",
      record: { object: "courses.course", id: "rec_course" },
      field: "outline",
    }) as { refetchInterval: (q: unknown) => number | false };
    expect(asked).toEqual([
      {
        name: "media.play",
        input: {
          id: "med_wrists",
          record: { object: "courses.course", id: "rec_course" },
          field: "outline",
        },
      },
    ]);
    expect(playing.refetchInterval({ state: { data: undefined } })).toBe(false);
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    const wait = playing.refetchInterval({ state: { data: { expiresAt } } }) as number;
    expect(wait).toBeGreaterThan(54 * 60_000);
    expect(wait).toBeLessThanOrEqual(55 * 60_000);
  });

  it("keeps asking for a session every few seconds only while it is being prepared", () => {
    const session = hooksFor(all).useStartSession?.("rec_course", "day-1") as {
      refetchInterval: (q: unknown) => number | false;
    };
    expect(session.refetchInterval({ state: { data: { preparing: true } } })).toBe(3000);
    expect(session.refetchInterval({ state: { data: { preparing: false } } })).toBe(false);
    expect(session.refetchInterval({ state: { data: undefined } })).toBe(false);
  });

  it("lists only the member's course subscriptions, not their gym membership", () => {
    asked.length = 0;
    hooksFor(all).useMySubscriptions?.();
    expect(asked[0]).toEqual({
      name: "subscription.list",
      input: { filter: { field: "planObject", op: "eq", value: "courses.plan" }, limit: 20 },
    });
  });
});
