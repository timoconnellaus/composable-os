// The plans page and the ages of a plan (stage 144), pressed as a member presses it, in a DOM
// (happy-dom under Node; test/vitest.dom.config.ts): asked for a date of birth once, told why a plan
// is not for them with the ones that are, and a parent shown their child's. The host's answers are
// stood in for; what the ages allow is the host's, tested in packages/core and apps/runner.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { Plans } from "../blocks/memberships-plans/plans.tsx";
import type { MembershipsHooks } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});
async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
}
async function press(words: string, nth = 0) {
  const found = [...document.body.querySelectorAll("button, a")].filter(
    (b) => b.textContent?.trim() === words,
  )[nth] as HTMLElement | undefined;
  if (!found) throw new Error(`no button says "${words}": ${document.body.textContent}`);
  await act(async () => found.click());
}
/** Opens a plan from the list. */
async function openPlan(title: string) {
  const row = [...document.body.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith(title),
  );
  if (!row) throw new Error(`no plan "${title}": ${document.body.textContent}`);
  await act(async () => row.click());
}
const says = (words: string) => expect(document.body.textContent).toContain(words);
const saysNo = (words: string) => expect(document.body.textContent).not.toContain(words);

const plan = (id: string, title: string, ages: string | null, fits: boolean | null) => ({
  id,
  title,
  summary: `${title}, every week`,
  description: null,
  group: null,
  covers: ["classes"],
  showAs: "never",
  prices: [
    {
      id: `${id}_price`,
      amount: 50,
      unit: "month",
      count: 1,
      lengthUnit: "none",
      length: null,
      next: null,
    },
  ],
  uses: null,
  per: null,
  trialDays: null,
  classTypes: [],
  weekdays: [],
  fromMinute: null,
  untilMinute: null,
  ages,
  fits,
  needs: null,
});
const answered = (data: unknown) => ({
  data,
  error: null,
  isPending: false,
  refetch: async () => undefined,
});

/** The refusal the host gives, as the typed client throws it. */
const refusal = (rule: string, message: string) =>
  Object.assign(new Error(message), {
    code: "invalid_input",
    details: {
      rule,
      personId: "per_me",
      name: "Sam",
      self: true,
      signIn: false,
      title: "Full Gym",
      words: "18 and over",
    },
  });

function gym({
  subscribe,
  family = [],
  withAges = true,
}: {
  subscribe?: () => Promise<unknown>;
  family?: { personId: string; name: string }[];
  withAges?: boolean;
}) {
  const asked: (string | undefined)[] = [];
  const hooks = {
    usePlans: ({ personId }: { personId?: string } = {}) => {
      asked.push(personId);
      const child = personId === "per_leo";
      return answered({
        currency: "AUD",
        for: child
          ? { personId, name: "Leo", self: false, age: 9 }
          : { personId: "per_me", name: "Sam", self: true, age: 15 },
        plans: withAges
          ? [
              plan("p_full", "Full Gym", "18 and over", false),
              plan("p_teen", "Teens", "Ages 13 to 17", !child),
              plan("p_kids", "Junior", "Ages 6 to 12", child),
            ]
          : [plan("p_full", "Full Gym", null, true)],
      });
    },
    useQuote: () => ({ data: undefined, error: null, isPending: true }),
    useBuyPlan: () => ({ start: { isPending: false }, checkout: {} }),
    useSubscribe: () => ({ mutateAsync: subscribe, isPending: false }),
    useFamily: () => answered({ self: { personId: "per_me", name: "Sam" }, dependants: family }),
    useGiveBirthDate: () => ({ mutateAsync: async () => ({}) }),
  } as unknown as MembershipsHooks;
  return { hooks, asked };
}
const page = (hooks: MembershipsHooks) => (
  <Plans memberships={hooks} signedIn returnUrl="https://gym.example.com/welcome" />
);

it("a plan says its ages, and one that is not for them says why and leaves those that are", async () => {
  const no = "You are 15. Full Gym is for 18 and over.";
  const { hooks } = gym({ subscribe: () => Promise.reject(refusal("ages", no)) });
  await mount(page(hooks));
  says("Full Gym, every week · 18 and over");
  await openPlan("Full Gym");
  says("Full Gym, every week · 18 and over");
  await press("Join");
  says(no);
  says("Plans for you");
  says("Teens");
  saysNo("Full Gym, every week");
  saysNo("Junior");
});

it("no date of birth: it is asked for in place, once, with nothing started", async () => {
  const subscribe = vi.fn(() => Promise.reject(refusal("birth_date_needed", "Add yours")));
  await mount(page(gym({ subscribe }).hooks));
  await openPlan("Full Gym");
  await press("Join");
  says("Your date of birth");
  says("Full Gym is for 18 and over. We only ask once.");
  await press("Continue");
  says("Choose the day, month and year");
  expect(subscribe).toHaveBeenCalledTimes(1);
  await press("Back");
  says("Full Gym, every week");
});

it("without what a plan needs first they are told, with where to get it in place of Join", async () => {
  const { hooks } = gym({});
  const needs = (met: boolean) => ({
    words: "Needs Induction",
    met,
    message: met ? null : "Full Gym needs Induction first.",
    from: met ? [] : [{ object: "bookings.service", id: "svc_1", title: "Induction" }],
  });
  const asking = (met: boolean) =>
    ({
      ...hooks,
      usePlans: () =>
        answered({
          currency: "AUD",
          for: { personId: "per_me", name: "Sam", self: true, age: 16 },
          plans: [{ ...plan("p_full", "Full Gym", null, true), needs: needs(met) }],
        }),
    }) as unknown as MembershipsHooks;
  const shown = (met: boolean) => (
    <Plans
      memberships={asking(met)}
      signedIn
      returnUrl="https://gym.example.com/welcome"
      placeHref={({ id }) => `/one-to-ones/${id}`}
    />
  );
  await mount(shown(false));
  says("Full Gym, every week · Needs Induction");
  await openPlan("Full Gym");
  says("Full Gym needs Induction first.");
  expect(document.querySelector("a[href='/one-to-ones/svc_1']")?.textContent).toBe(
    "Book Induction",
  );
  saysNo("Join");
  act(() => root?.unmount());
  document.body.innerHTML = "";
  await mount(shown(true));
  says("Needs Induction \u2713");
  await openPlan("Full Gym");
  says("Join");
});

it("a parent is asked who it is for only where a plan has ages", async () => {
  const family = [{ personId: "per_leo", name: "Leo" }];
  await mount(page(gym({ family }).hooks));
  says("Who is it for?");
  act(() => root?.unmount());
  document.body.innerHTML = "";
  await mount(page(gym({ family, withAges: false }).hooks));
  saysNo("Who is it for?");
  says("Full Gym, every week");
});

it("a parent reads a child's plan, and staff start it", async () => {
  const family = [{ personId: "per_leo", name: "Leo" }];
  const { hooks } = gym({ family });
  const childs = {
    ...hooks,
    usePlans: () => hooks.usePlans({ personId: "per_leo" }),
  } as unknown as MembershipsHooks;
  await mount(page(childs));
  says("Plans for Leo");
  saysNo("Full Gym, every week");
  await openPlan("Junior");
  says("to start this one for Leo.");
  await expect(press("Join")).rejects.toThrow("no button");
});
