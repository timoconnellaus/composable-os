// Joining a plan and buying a pass in the phone app (stage 171, ADR 2310), pressed as a member
// presses them: the price and the contract are read before the press; a plan opens the payment
// page; what must be agreed to is asked first; one with online courses, and every one where the gym
// takes no cards in the app, is bought on the website. The answers are the previews' made-up gym.
import type { PayInAppOperations } from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { passTypes, plans, quoteFor } from "../../../apps/screens/previews/data/memberships.ts";
import { payInApp } from "../../../apps/screens/previews/data/pay.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { PlansScreen } from "../blocks/memberships-native-plans/plans-screen.tsx";
import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
const find = (words: string) =>
  [...document.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((n) => `${n.textContent} ${n.getAttribute("aria-label")}`.includes(words))
    .at(-1);
async function press(words: string) {
  const target = find(words);
  if (!target) throw new Error(`nothing to press says "${words}": ${document.body.textContent}`);
  await act(async () => target.click());
  await settle();
}
const says = (words: string) => expect(document.body.textContent).toContain(words);

async function open(
  answers: Answers<PayInAppOperations> = {},
  { online = false }: { online?: boolean } = {},
) {
  const did: string[] = [];
  const pay = payInApp(answers, {
    open: async (url) => {
      did.push(url);
    },
    close: () => {},
  });
  const memberships = createMembershipsHooks(
    react,
    fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
      "x.memberships.plans": {
        ...plans,
        plans: plans.plans.map((p) => ({ ...p, includesOnline: online })),
      },
      "x.memberships.passTypes": passTypes,
      "subscription.quote": quoteFor,
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      <QueryClientProvider client={client}>
        <PlansScreen
          memberships={memberships}
          pay={pay}
          onJoin={({ planId }) => did.push(`website ${planId}`)}
        />
      </QueryClientProvider>,
    ),
  );
  await settle();
  return did;
}
const first = plans.plans[0]?.title ?? "";
const pass = passTypes.passTypes[0];

it("a plan is joined on the gym's payment page, and the host says it is theirs", async () => {
  const did = await open();
  await press(first);
  await press("Join");
  expect(did).toEqual(["https://pay.example/plan"]);
  says(`You've joined ${first}`);
});

it("closed without joining, says so and stays there", async () => {
  await open({ "subscription.inAppState": { state: "to_pay" } });
  await press(first);
  await press("Join");
  says("You haven't joined yet.");
  expect(find("Join")).toBeDefined();
});

it("a plan with online courses in it is joined on the website, never here", async () => {
  const did = await open({}, { online: true });
  await press(first);
  await press("website");
  expect(did).toEqual([`website ${plans.plans[0]?.id}`]);
});

it("where the gym takes no cards in the app, everything is on the website", async () => {
  const did = await open({
    "order.inApp": { on: false, card: null, price: null, currency: "AUD" },
  });
  await press(first);
  await press("website");
  expect(did[0]).toMatch(/^website /);
});

it("a pass is paid for here, with the card they have", async () => {
  let charged = 0;
  await open({
    "order.inAppState": () => ({ state: charged ? "paid" : "to_pay", expiresAt: null }),
    "order.chargeSavedCard": () => {
      charged += 1;
      return { status: "paid" };
    },
  });
  await press(pass?.title ?? "");
  says("How long it lasts");
  await press("Pay");
  says("Visa ending 4242");
  await press("Pay $24.00");
  expect(charged).toBe(1);
  says("Paid.");
});

it("what they must agree to is named before any payment", async () => {
  const did = await open({
    "order.startInApp": () => {
      throw Object.assign(new Error("Agree first"), {
        code: "invalid_input",
        details: {
          rule: "agreements_due",
          documents: [{ documentId: "agd_1", versionId: "agv_1", title: "Gym rules" }],
        },
      });
    },
  });
  await press(pass?.title ?? "");
  await press("Pay");
  says("Gym rules");
  expect(did).toEqual([]);
});
