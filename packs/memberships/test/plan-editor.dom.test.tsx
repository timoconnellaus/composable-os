// The plan editor's one-to-one sessions (stage 151), pressed in a DOM as staff press them. The
// request itself is run on the Bookings pack in packages/core/test/plan-choices.test.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { PlanEditor } from "../blocks/memberships-plan-editor/plan-editor.tsx";
import type { MembershipsHooks, PlanInput, StaffPlan } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

it("offers one-to-one sessions, each by its title", async () => {
  const records = {
    "bookings.classtype": [{ id: "ct_1", values: { name: "Barbell Basics" } }],
    "bookings.service": [
      { id: "sv_1", values: { title: "Personal training" } },
      { id: "sv_2", values: { title: "Assessment" } },
    ],
  };
  const memberships = {
    usePlanChoices: (of: keyof typeof records) => ({ data: { items: records[of] } }),
    useSavePlan: () => ({ isPending: false }),
    useProofKinds: () => ({ data: { items: [] } }),
    useNeedsChoices: () => ({ data: undefined }),
  } as unknown as MembershipsHooks;
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      <PlanEditor
        memberships={memberships}
        leaving={{ on: false, coolingOffDays: 0 }}
        currency="AUD"
        onBack={() => {}}
        onSaved={() => {}}
      />,
    ),
  );
  const button = (words: string) =>
    [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === words);
  const sessions = button("One-to-one sessions");
  await act(async () => sessions?.click());
  expect(button("Personal training")).toBeDefined();
  expect(button("Assessment")).toBeDefined();
});

/** The editor on a plan (left out: a new one), and what Save sent. */
async function editor(plan?: StaffPlan) {
  const saved: PlanInput[] = [];
  const memberships = {
    usePlanChoices: () => ({ data: { items: [] } }),
    useSavePlan: () => ({
      isPending: false,
      mutateAsync: async (input: PlanInput) => {
        saved.push(input);
        return { planId: "plan_1" };
      },
    }),
    useProofKinds: () => ({ data: { items: [] } }),
    useNeedsChoices: () => ({ data: undefined }),
  } as unknown as MembershipsHooks;
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      <PlanEditor
        memberships={memberships}
        plan={plan}
        leaving={{ on: false, coolingOffDays: 0 }}
        pauseReasons={["Illness or injury", "Pregnancy"]}
        currency="AUD"
        onBack={() => {}}
        onSaved={() => {}}
      />,
    ),
  );
  const button = (words: string) =>
    [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === words);
  return {
    saved,
    button,
    words: () => document.body.textContent ?? "",
    press: (words: string) => act(async () => button(words)?.click()),
    type: (label: string, value: string) =>
      act(async () => {
        const input = document.body.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
        if (!input) throw new Error(`No box called ${label}`);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
          input,
          value,
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }),
  };
}

const held = (pausing: StaffPlan["pausing"]): StaffPlan => ({
  ...({
    id: "plan_1",
    title: "Unlimited",
    status: "draft",
    summary: null,
    comesWith: [],
    description: null,
    uses: null,
    per: null,
    covers: ["classes"],
    classTypes: [],
    services: [],
    weekdays: [],
    includesOnline: false,
    trialDays: null,
    payDay: null,
    showAs: "weeks",
    group: null,
    agesFrom: null,
    agesTo: null,
    agesIn: "years",
    noticeCount: null,
    noticeUnit: null,
    leaveEarly: null,
    leaveAmount: null,
    leaveShare: null,
    leaveReasons: [],
    whoCan: [],
    whoProofs: [],
    whoPlans: [],
    needs: null,
    tooOld: null,
    fees: [],
    prices: [],
    members: 0,
  } as unknown as StaffPlan),
  pausing,
});

const RULES: NonNullable<StaffPlan["pausing"]> = {
  who: "members",
  unit: "weeks",
  min: 2,
  max: 6,
  step: 2,
  mostIn: "rolling",
  most: 12,
  times: 2,
  notice: 3,
  fee: "week",
  feeAmount: 2.5,
  feeShare: null,
  starts: "payment",
  firstUnit: "months",
  first: 3,
  adds: true,
};

it("lets members pause for a week to eight, free, on a new plan", async () => {
  const at = await editor();
  expect(at.words()).toContain("Members pause");
  expect(at.words()).toContain("outside these limits: Illness or injury, Pregnancy.");
  await act(async () => {
    const name = document.body.querySelector<HTMLInputElement>("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(name, "Gold");
    name?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await at.press("Save draft");
  expect(at.saved[0]?.pausing).toMatchObject({
    who: "members",
    min: 1,
    max: 8,
    most: 8,
    fee: "free",
  });
});

it("keeps every pausing rule a plan holds, and shows the ones rarely set", async () => {
  const at = await editor(held(RULES));
  for (const words of [
    "Pauses are counted in",
    "3 days'",
    "after the first 3 months",
    "2 pauses",
  ]) {
    expect(at.words()).toContain(words);
  }
  await at.press("Save draft");
  expect(at.saved[0]?.pausing).toEqual({ ...RULES, feeShare: null });
});

it("leaves a plan only staff pause as it is", async () => {
  const at = await editor(held(null));
  expect(at.words()).not.toContain("Members pause");
  await at.press("Pausing");
  expect(at.words()).toContain("only when staff do it");
  await at.press("Save draft");
  expect(at.saved[0]?.pausing).toBeNull();
});

it("asks for what a pause costs before it is saved", async () => {
  const at = await editor(held(RULES));
  await at.type("Pause fee", "");
  await at.press("Save draft");
  expect(at.saved).toEqual([]);
  expect(at.words()).toContain("Add what a pause costs");
});
