// Leaving a plan, pressed as a member and as staff press it (stage 161, ADR 2212), in a DOM: what is
// shown before the button is what is sent with it, a reason that is free asks for its proof, and a
// contract only staff may end sends a request. The figures are the host's, stood in for here; they
// are tested in packages/core and apps/runner.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CancelMembership } from "../blocks/memberships-mine/cancel-membership.tsx";
import { MyMemberships } from "../blocks/memberships-mine/mine.tsx";
import { MyMembershipsScreen } from "../blocks/memberships-native-mine/mine-screen.tsx";
import { Plans } from "../blocks/memberships-plans/plans.tsx";
import { LeaveRequests } from "../blocks/memberships-queue/leave-requests.tsx";
import {
  type AskedOfProvider,
  type LeavingRequest,
  leavingNow,
  type MembershipSubscription,
  type MembershipsHooks,
  type SubscriptionLeaving,
} from "../client/index.ts";
import { PRIYAS } from "./fixtures/pausing.ts";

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
async function press(words: string) {
  const found = [...document.body.querySelectorAll<HTMLElement>("button, a, label")].find((b) =>
    b.textContent?.trim().startsWith(words),
  );
  if (!found) throw new Error(`nothing says "${words}": ${document.body.textContent}`);
  const radio = found.querySelector<HTMLElement>("[role=radio]");
  await act(async () => (radio ?? found).click());
}
async function type(selector: string, value: string) {
  const input = document.body.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!input) throw new Error(`no ${selector}`);
  const proto = Object.getPrototypeOf(input);
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
const says = (words: string) => expect(document.body.textContent).toContain(words);
const saysNo = (words: string) => expect(document.body.textContent).not.toContain(words);
const answered = (data: unknown) => ({
  data,
  error: null,
  isPending: false,
  refetch: vi.fn(async () => undefined),
});

const sub = {
  id: "sbs_1",
  planTitle: "Full Gym",
  currency: "AUD",
  state: "active",
} as MembershipSubscription;
const leaving = (extra: Partial<SubscriptionLeaving> = {}): SubscriptionLeaving => ({
  id: "sbs_1",
  terms: {
    notice: { unit: "payments", count: 2 },
    early: { how: "amount", amount: 20_000 },
    reasons: ["Injury or illness"],
  },
  committedUntil: "2027-11-04T12:59:59.000Z",
  stopsAt: null,
  startsAt: null,
  left: { payments: 7, of: 12 },
  options: [
    {
      how: "notice",
      lastDay: "2027-06-03",
      endsAt: "2027-06-03T13:59:59.000Z",
      payments: [
        { at: "2027-04-04T02:00:00.000Z", amount: 5900, part: false },
        { at: "2027-05-04T02:00:00.000Z", amount: 5900, part: false },
      ],
      fee: 20_000,
      total: 31_800,
      needsStaff: false,
    },
  ],
  charges: [],
  endsPause: false,
  leaving: null,
  answered: null,
  ...extra,
});

function cancelPage(item: SubscriptionLeaving, answer: () => Promise<unknown> = async () => ({})) {
  const mutateAsync = vi.fn(answer);
  const onDone = vi.fn();
  const read = answered({ items: [item] });
  const hooks = {
    useLeaving: () => read,
    useCancelSubscription: () => ({ mutateAsync, isPending: false }),
    useProofUpload: () => async () => ({ id: "mfl_1" }),
  } as unknown as MembershipsHooks;
  return {
    sent: mutateAsync,
    onDone,
    read,
    page: <CancelMembership memberships={hooks} sub={sub} onBack={() => {}} onDone={onDone} />,
  };
}

describe("a member cancels", () => {
  it("reads the last day, each payment, the fee and the sum, and sends just that", async () => {
    const { page, sent, onDone } = cancelPage(leaving());
    await mount(page);
    for (const words of [
      "Thu 3 Jun 2027",
      "Sun 4 Apr 2027",
      "Tue 4 May 2027",
      "$59.00",
      "Leaving fee",
      "$200.00",
      "$318.00",
    ])
      says(words);
    await type("textarea", "Moving to the coast");
    await press("Cancel membership");
    expect(sent).toHaveBeenCalledWith({
      id: "sbs_1",
      how: "notice",
      seen: { lastDay: "2027-06-03", total: 31_800 },
      reason: "Moving to the coast",
    });
    expect(onDone).toHaveBeenCalled();
  });

  it("a reason that is free needs its proof, and is asked for rather than done", async () => {
    const { page, sent } = cancelPage(leaving());
    await mount(page);
    await press("Injury or illness");
    says("$118.00");
    await press("Ask to cancel");
    says("Add a photo of the proof");
    expect(sent).not.toHaveBeenCalled();
    const input = document.body.querySelector<HTMLInputElement>("input[type=file]");
    Object.defineProperty(input, "files", {
      value: [new File(["x"], "note.jpg", { type: "image/jpeg" })],
    });
    await act(async () => input?.dispatchEvent(new Event("change", { bubbles: true })));
    says("Photo added");
    await press("Ask to cancel");
    expect(sent).toHaveBeenCalledWith(
      expect.objectContaining({ freeReason: "Injury or illness", proof: "mfl_1" }),
    );
  });

  it("a contract only staff may end still has a way to ask", async () => {
    const [option] = leaving().options;
    const { page } = cancelPage(
      leaving({
        terms: { notice: null, early: { how: "staff" }, reasons: [] },
        options: [{ ...option, fee: 0, total: 11_800, needsStaff: true } as never],
      }),
    );
    await mount(page);
    says("Ask to cancel");
    saysNo("Leaving fee");
  });

  it("reads the figures again when the host says they have changed", async () => {
    const { page, read, onDone } = cancelPage(leaving(), async () => {
      throw Object.assign(new Error("Changed"), { details: { rule: "figures_changed" } });
    });
    await mount(page);
    await press("Cancel membership");
    expect(read.refetch).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("staff answer somebody who asked", () => {
  const request: LeavingRequest = {
    id: "sbl_1",
    subscriptionId: "sbs_1",
    personId: "per_1",
    personName: "Priya Nair",
    planTitle: "Full Gym",
    currency: "AUD",
    askedAt: "2027-03-20T02:00:00.000Z",
    freeReason: "Injury or illness",
    why: "Six weeks in a cast",
    proof: "mfl_1",
    lastDay: "2027-06-03",
    fee: 20_000,
  };
  async function open(answer: { asked?: string } = {}) {
    const mutateAsync = vi.fn(async () => answer);
    const onAnswered = vi.fn();
    const hooks = {
      useLeavingAnswer: () => ({ mutateAsync, isPending: false }),
      useProofs: () =>
        answered({ items: [{ id: "mfl_1", type: "image/jpeg", url: "/p", smallUrl: "/s" }] }),
    } as unknown as MembershipsHooks;
    await mount(<LeaveRequests memberships={hooks} requests={[request]} onAnswered={onAnswered} />);
    says("Priya Nair");
    says("$200.00 leaving fee");
    await press("Answer");
    says("Six weeks in a cast");
    expect(document.body.querySelector("img")?.getAttribute("src")).toBe("/s");
    return { mutateAsync, onAnswered };
  }

  it("yes sends the answer", async () => {
    const { mutateAsync, onAnswered } = await open();
    await press("Let them leave");
    expect(mutateAsync).toHaveBeenCalledWith({ id: "sbl_1", allow: true });
    expect(onAnswered).toHaveBeenCalled();
  });

  it("a yes the payment provider did not confirm is said", async () => {
    for (const [asked, words] of [
      ["refused", "hasn't confirmed the last day"],
      ["pending", "once the request to the payment provider is approved"],
    ] as const) {
      await open({ asked });
      await press("Let them leave");
      says(words);
      act(() => root?.unmount());
      document.body.innerHTML = "";
    }
  });

  it("no needs a sentence the member will read", async () => {
    const { mutateAsync } = await open();
    await press("Say no");
    says("Say why not. They read it.");
    expect(mutateAsync).not.toHaveBeenCalled();
    await type("textarea", "The note has no date on it");
    await press("Say no");
    expect(mutateAsync).toHaveBeenCalledWith({
      id: "sbl_1",
      allow: false,
      answer: "The note has no date on it",
    });
  });
});

describe("once they are leaving", () => {
  const now = (asked: AskedOfProvider) =>
    leavingNow(
      leaving({
        leaving: {
          id: "sbl_1",
          state: "leaving",
          how: "notice",
          askedAt: "2027-04-01T00:00:00.000Z",
          lastDay: "2027-06-03",
          fee: 0,
          freeReason: null,
          payments: [],
          stayingCosts: 0,
          why: null,
          proof: null,
          asked,
        },
      }),
      "AUD",
    );

  it("is told it ends only when the payment provider has the day", () => {
    expect(now("sent")).toMatchObject({
      title: "Your membership ends Thu 3 Jun 2027",
      says: "Nothing more is taken.",
    });
    for (const asked of ["unknown", "refused"] as const) {
      expect(now(asked)?.title).toBe("You asked to cancel");
      expect(now(asked)?.says).toContain("hasn't confirmed it yet");
    }
    expect(now("pending")?.says).toContain("once we approve it");
  });
});

describe("before joining", () => {
  const plan = {
    id: "p_full",
    title: "Full Gym",
    summary: "Every class",
    covers: ["classes"],
    who: { words: null, fits: true, needs: null, proofs: [] },
    needs: null,
    showAs: "never",
    prices: [
      {
        id: "p_1",
        amount: 59,
        unit: "month",
        count: 1,
        lengthUnit: "months",
        length: 12,
        contract: true,
        next: null,
        offer: null,
        who: { words: null, fits: true, needs: null, proofs: [] },
      },
    ],
    classTypes: [],
    weekdays: [],
  };
  const quote = (startsOn?: string | null) => ({
    planId: "p_full",
    planTitle: "Full Gym",
    priceId: "p_1",
    currency: "AUD",
    amount: 5900,
    every: { interval: "month", count: 1 },
    today: startsOn ? 0 : 5900,
    trialDays: null,
    freeUntil: null,
    fees: [],
    payments: [
      {
        amount: 5900,
        from: startsOn ?? "2027-03-04",
        every: { interval: "month", count: 1 },
        times: null,
      },
    ],
    committedUntil: "2028-03-03T12:59:59.000Z",
    movesAt: null,
    endsAt: null,
    leaving: leaving().terms,
    startChoice: { from: "2027-03-06", to: "2027-04-03" },
    startsOn: startsOn ?? null,
    stopsAt: null,
  });

  it("says the contract, the notice and the fee, and starts on the day they choose", async () => {
    const subscribe = vi.fn(() => Promise.reject(new Error("stop here")));
    const hooks = {
      usePlans: () =>
        answered({
          currency: "AUD",
          for: { personId: "per_me", name: "Sam", self: true, age: 30 },
          plans: [plan],
        }),
      useQuote: (_id: string, _price: unknown, more?: { startsOn?: string | null }) =>
        answered(quote(more?.startsOn)),
      useBuyPlan: () => ({ start: { isPending: false }, checkout: {} }),
      useSubscribe: () => ({ mutateAsync: subscribe, isPending: false }),
      useFamily: () => answered({ self: { personId: "per_me", name: "Sam" }, dependants: [] }),
      useGiveBirthDate: () => ({ mutateAsync: async () => ({}) }),
    } as unknown as MembershipsHooks;
    await mount(<Plans memberships={hooks} signedIn returnUrl="https://gym.example.com/done" />);
    await press("Full Gym");
    for (const words of [
      "To 3 Mar 2028",
      "2 more payments",
      "$200.00",
      "Injury or illness",
      "Start today",
    ])
      says(words);
    await press("Start on another day");
    says("Any day from 6 Mar 2027 to 3 Apr 2027.");
    await type("input[type=date]", "2027-03-20");
    says("Sat 20 Mar 2027");
    await press("Join");
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ startsOn: "2027-03-20" }));
  });
});

describe.each([
  ["on the website", MyMemberships],
  ["in the phone app", MyMembershipsScreen],
] as const)("told of a new price, %s", (_where, Mine) => {
  const free = leaving({
    id: PRIYAS.id,
    freeBefore: "2027-03-15",
    options: [
      {
        how: "notice",
        lastDay: "2027-04-04",
        endsAt: "2027-04-04T02:00:00.000Z",
        payments: [],
        fee: 0,
        total: 0,
        needsStaff: false,
      },
    ],
  });
  const sent = vi.fn(async (_input: unknown) => ({}));
  const hooks = (item: SubscriptionLeaving) => {
    const does = () => ({ mutateAsync: sent, isPending: false });
    const read = answered({ items: [item] });
    return {
      useMine: () => answered({ holdings: [] }),
      useMySubscriptions: () => answered({ items: [PRIYAS] }),
      usePlans: () => answered({ plans: [] }),
      useCoolingOff: () => answered({ items: [] }),
      useChangePlan: does,
      useCoolOff: does,
      useCancelSubscription: does,
      useResumeSubscription: does,
      useLeaving: () => read,
    } as unknown as MembershipsHooks;
  };
  const WORDS = "Your price is going up, so you can cancel before Mon 15 Mar 2027 with no fee.";

  it("opens at Cancel when they are sent there, which says it is free", async () => {
    await mount(<Mine memberships={hooks(free)} cancelOf={{ subscription: PRIYAS.id }} />);
    says(WORDS);
    says("Sun 4 Apr 2027");
    says("You can change your mind");
    saysNo("Leaving fee");
    saysNo("Injury or illness");
  });

  it("says it beside their plan, and stays there for one already leaving", async () => {
    await mount(<Mine memberships={hooks(free)} />);
    says(WORDS);
    saysNo("You can change your mind");
    act(() => root?.unmount());
    const gone = leaving({ id: PRIYAS.id, options: [] });
    await mount(<Mine memberships={hooks(gone)} cancelOf={{ subscription: PRIYAS.id }} />);
    saysNo("You can change your mind");
  });
});
