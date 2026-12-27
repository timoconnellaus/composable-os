// The plan editor's one-to-one sessions (stage 151), pressed in a DOM as staff press them. The
// request itself is run on the Bookings pack in packages/core/test/plan-choices.test.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { PlanEditor } from "../blocks/memberships-plan-editor/plan-editor.tsx";
import type { MembershipsHooks } from "../client/index.ts";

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
