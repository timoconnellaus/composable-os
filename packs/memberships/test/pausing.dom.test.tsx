// A member pauses their membership, on the website and in the phone app (stage 162, ADR 2221), in a
// DOM: what is shown before the button is what is sent with it, a rule that stops them is said with
// its way on, and a pause is ended early, made longer, taken back or asked for. The figures are the
// host's, stood in for here.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../blocks/native-base/button.tsx";
import { MyMemberships } from "../blocks/memberships-mine/mine.tsx";
import { MyMembershipsScreen } from "../blocks/memberships-native-mine/mine-screen.tsx";
import { PauseRequests } from "../blocks/memberships-queue/pause-requests.tsx";
import { PersonHoldings } from "../blocks/memberships-staff-holdings/holdings.tsx";
import {
  type MembershipsHooks,
  type PauseAsk,
  pauseErrorWords,
  pauseLeft,
  pauseLines,
  type SubscriptionPausing,
} from "../client/index.ts";
import { figures, PRIYAS, paused, pausing, START } from "./fixtures/pausing.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const sent = vi.fn(async (_input: unknown): Promise<unknown> => ({}));
beforeEach(() => {
  sent.mockReset().mockResolvedValue({});
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const answered = (data: unknown) => ({
  data,
  error: null,
  isPending: false,
  refetch: vi.fn(async () => undefined),
});
const does = (what: string) => () => ({
  mutateAsync: (input: unknown) => sent({ what, ...(input as object) }),
  isPending: false,
});

function hooks(item: SubscriptionPausing) {
  return {
    useMine: () => answered({ holdings: [] }),
    useMySubscriptions: () => answered({ items: [PRIYAS] }),
    usePlans: () => answered({ plans: [] }),
    useCoolingOff: () => answered({ items: [] }),
    useChangePlan: does("change"),
    useCoolOff: does("coolOff"),
    useCancelSubscription: does("cancel"),
    useResumeSubscription: does("resume"),
    usePausing: (_ids: string[], ask: { startsOn?: string | null } = {}) =>
      answered({ items: [ask.startsOn ? { ...item, startsOn: ask.startsOn } : item] }),
    usePauseSubscription: does("pause"),
    useUnpauseSubscription: does("unpause"),
    usePauseUntil: does("pauseUntil"),
    usePauseAsk: does("pauseAsk"),
    useProofUpload: () => async () => ({ id: "phf_1" }),
    useBillingPortal: does("portal"),
  } as unknown as MembershipsHooks;
}

async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
}
const web = (item: SubscriptionPausing) =>
  mount(<MyMemberships memberships={hooks(item)} returnUrl="https://gym.test/account" />);
const phone = (item: SubscriptionPausing) =>
  mount(
    <MyMembershipsScreen
      memberships={hooks(item)}
      addProof={({ onAdded }) => (
        <Button label="Add a photo" onPress={() => onAdded({ id: "phf_1" })} />
      )}
      onManage={() => void sent({ what: "website" })}
    />,
  );

/** What can be pressed: the website's buttons and the phone's. */
const pressable = (words: string) =>
  [...document.body.querySelectorAll<HTMLElement>("button, a, label, rn-pressable")]
    .filter(
      (b) =>
        b.textContent?.trim().startsWith(words) ||
        b.getAttribute("aria-label") === words ||
        b.getAttribute("data-label") === words,
    )
    .at(-1);
async function press(words: string) {
  const found = pressable(words);
  if (!found) throw new Error(`nothing says "${words}": ${document.body.textContent}`);
  const radio = found.querySelector<HTMLElement>("[role=radio]");
  await act(async () => (radio ?? found).click());
}
const says = (words: string) => expect(document.body.textContent).toContain(words);
const saysNo = (words: string) => expect(document.body.textContent).not.toContain(words);

const OWES = pausing({
  can: false,
  refusal: {
    rule: "pause_owes",
    message: "Pay $64.00 first.",
    liftsOn: null,
    owed: { amount: 6400, currency: "AUD" },
  },
});
const ILLNESS = {
  id: "rec_ill",
  name: "Illness or injury",
  longest: { unit: "months" as const, count: 3 },
  free: true,
  proof: true,
};

describe.each([
  ["on the website", web, "Longer"],
  ["in the phone app", phone, "Increase How long?"],
] as const)("a member pauses %s", (_where, open, more) => {
  it("reads the fee, the day back, the payment, the contract and the classes, and sends just that", async () => {
    await open(pausing());
    says("8 of 8 weeks of pausing left this year");
    await press("Pause membership");
    says("$5.00 a week");
    await press(more);
    await press(more);
    says("3 weeks");
    says("$5.00 a week, 3 weeks");
    says("$15.00");
    says("Thu 4 Mar 2027");
    says("$79.00");
    says("$15.00 of it is for the pause");
    says("Thu 25 Nov 2027");
    says("Barbell Basics, Mon 15 Feb");
    says("Mobility, Mon 22 Feb");
    says("5 of 8 weeks left this year after this.");
    await press("Pause for 3 weeks");
    expect(sent).toHaveBeenCalledWith({
      what: "pause",
      id: "sbs_1",
      startsOn: START,
      backOn: "2027-03-04",
      seen: { backOn: "2027-03-04", fee: 1500, nextPayment: 7900 },
    });
  });

  it("lists only the classes inside the pause", async () => {
    await open(pausing());
    await press("Pause membership");
    says("Barbell Basics");
    saysNo("Mobility");
  });

  it("says what must be paid first, with the button that pays it", async () => {
    sent.mockResolvedValue({ url: "#paid" });
    await open(OWES);
    says("Pay $64.00 first.");
    expect(pressable("Pause membership")).toBeUndefined();
    await press("Pay $64.00");
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("says why not, and shows nothing on a plan only staff pause", async () => {
    await open(
      pausing({
        can: false,
        refusal: {
          rule: "no_pause",
          message: "Your plan doesn't include pausing.",
          liftsOn: null,
          owed: null,
        },
      }),
    );
    says("Your plan doesn't include pausing.");
    expect(pressable("Pause membership")).toBeUndefined();
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    const { terms } = pausing();
    await open(pausing({ can: false, terms: terms && { ...terms, who: "staff" } }));
    saysNo("ause");
  });

  it("comes back early once it says what is charged today", async () => {
    await open(paused());
    says("Paused until Thu 4 Mar 2027");
    says("You can't book or come in while it's paused.");
    says("5 of 8 weeks left this year");
    await press("Come back early");
    says("To pay today");
    says("$58.00");
    await press("Come back today");
    expect(sent).toHaveBeenCalledWith({
      what: "unpause",
      id: "sbs_1",
      seen: { backOn: "2027-02-18", fee: 500, nextPayment: 5800 },
    });
  });

  it("makes it longer inside the limits", async () => {
    await open(paused());
    await press("Make it longer");
    await press(more);
    says("5 weeks");
    await press("Pause until Thu 18 Mar 2027");
    expect(sent).toHaveBeenCalledWith({
      what: "pauseUntil",
      id: "sbs_1",
      backOn: "2027-03-18",
      seen: { backOn: "2027-03-18", fee: 2500, nextPayment: 8900 },
    });
  });

  it("takes back one that has not started", async () => {
    await open(paused({ state: "planned", atEnd: null, endNow: null, longer: [] }));
    says("Paused from Thu 11 Feb 2027 until Thu 4 Mar 2027");
    await press("Don't pause");
    expect(sent).toHaveBeenCalledWith({ what: "unpause", id: "sbs_1" });
  });

  it("asks staff for a special reason, and takes that back", async () => {
    await open(
      pausing({
        can: false,
        canAsk: true,
        reasons: [{ ...ILLNESS, proof: false }],
        refusal: {
          rule: "pause_special",
          message: "Pauses are for illness or injury.",
          liftsOn: null,
          owed: null,
        },
      }),
    );
    says("Pauses are for illness or injury.");
    await press("Ask to pause");
    says("Up to 3 months, free");
    await press("Ask to pause");
    expect(sent).toHaveBeenCalledWith({ what: "pauseAsk", id: "sbs_1", special: "rec_ill" });
  });

  it("has asked already: says so, and can take it back", async () => {
    await open(
      pausing({
        can: false,
        ask: {
          id: "sbk_1",
          askedAt: START,
          special: null,
          why: null,
          proof: null,
          startsOn: null,
          backOn: null,
        },
      }),
    );
    says("You've asked us to pause this");
    await press("Take back what I asked");
    expect(sent).toHaveBeenCalledWith({ what: "pauseAsk", id: "sbs_1", takeBack: true });
  });

  it("says the host's own sentence when it is refused", async () => {
    sent.mockRejectedValue(
      Object.assign(new Error("You can pause twice a year, and you have."), {
        details: { rule: "pause_times" },
      }),
    );
    await open(pausing());
    await press("Pause membership");
    await press("Pause for 1 week");
    says("You can pause twice a year, and you have.");
    says("How long?");
  });
});

it("waits for the photo of the proof a reason needs", async () => {
  await phone(pausing({ canAsk: true, reasons: [ILLNESS] }));
  await press("Pause membership");
  await press("Illness or injury? Ask us instead");
  await press("Ask to pause");
  says("Add a photo of the proof");
  expect(sent).not.toHaveBeenCalled();
  await press("Add a photo");
  await press("Ask to pause");
  expect(sent).toHaveBeenCalledWith({
    what: "pauseAsk",
    id: "sbs_1",
    special: "rec_ill",
    proof: "phf_1",
  });
});

async function type(selector: string, value: string) {
  const input = document.body.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!input) throw new Error(`no ${selector}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("staff answer who asked", () => {
  const LEOS: PauseAsk = {
    id: "spa_1",
    subscriptionId: "sbs_1",
    personId: "per_1",
    personName: "Priya Nair",
    planTitle: "Full Gym",
    currency: "AUD",
    askedAt: "2027-02-10T03:00:00.000Z",
    special: "Illness or injury",
    why: "A broken wrist",
    proof: "phf_1",
    startsOn: START,
    backOn: "2027-03-04",
    longer: false,
  };
  const list = (
    ask: Partial<PauseAsk> = {},
    item: SubscriptionPausing = pausing({
      reasons: [ILLNESS],
      chosen: { ...figures(3, { fee: 0 }), refusals: [] },
    }),
  ) =>
    mount(
      <PauseRequests
        memberships={
          {
            usePauseAnswer: does("answer"),
            useProofs: () =>
              answered({ items: [{ id: "phf_1", url: "/p", type: "image/jpeg", smallUrl: null }] }),
            usePausing: () => answered({ items: [item] }),
          } as unknown as MembershipsHooks
        }
        requests={[{ ...LEOS, ...ask }]}
        onAnswered={() => {}}
      />,
    );

  it("shows what they sent, and yes pauses it for the days they asked for", async () => {
    sent.mockResolvedValue({ asked: "sent" });
    await list();
    says("Priya Nair");
    await press("Answer");
    says("Priya Nair asked to pause");
    says("A broken wrist");
    expect(document.body.querySelector("img")?.getAttribute("src")).toBe("/p");
    await press("Pause it");
    expect(sent).toHaveBeenCalledWith({
      what: "answer",
      id: "spa_1",
      allow: true,
      startsOn: START,
      backOn: "2027-03-04",
    });
  });

  it("no needs why, and a yes the provider has not confirmed says so", async () => {
    await list();
    await press("Answer");
    await press("Say no");
    says("Say why not. They read it.");
    expect(sent).not.toHaveBeenCalled();
    await type("textarea", "The photo is of last year.");
    await press("Say no");
    expect(sent).toHaveBeenCalledWith({
      what: "answer",
      id: "spa_1",
      allow: false,
      answer: "The photo is of last year.",
    });
    sent.mockResolvedValue({ asked: "unknown" });
    await press("Answer");
    await press("Pause it");
    says("You said yes to Priya Nair, but the payment provider hasn't confirmed the pause yet.");
  });

  it("a rule in the way is shown, and yes goes past just that rule", async () => {
    sent.mockResolvedValue({ asked: "sent" });
    const refusals = [{ rule: "pause_length", message: "A pause is 3 months at most." }];
    await list({}, pausing({ reasons: [ILLNESS], chosen: { ...figures(16), refusals } as never }));
    await press("Answer");
    says("A pause is 3 months at most.");
    await press("Pause it anyway");
    expect(sent).toHaveBeenCalledWith(
      expect.objectContaining({
        allow: true,
        anyway: { rules: ["pause_length"], reason: "Agreed when they asked" },
      }),
    );
  });

  it("a reason with no longest can be given no set end", async () => {
    sent.mockResolvedValue({ asked: "sent" });
    await list({ backOn: null }, pausing({ reasons: [{ ...ILLNESS, longest: null }] }));
    await press("Answer");
    await press("Pause it");
    says("Choose the day they're back");
    await act(async () => document.body.querySelector<HTMLElement>("[role=switch]")?.click());
    await press("Pause it");
    expect(sent).toHaveBeenCalledWith({
      what: "answer",
      id: "spa_1",
      allow: true,
      startsOn: START,
      noEnd: true,
    });
  });
});

it("staff on a person's page are told the plan's rule, and go past it with why", async () => {
  await mount(
    <PersonHoldings
      memberships={
        {
          ...hooks(pausing()),
          useHoldings: () => answered({ holdings: [] }),
          useSubscriptionsOf: () => answered({ items: [PRIYAS] }),
          useGivePass: does("give"),
          useVoidPass: does("void"),
          useMovePass: does("move"),
          useAddBirthDate: does("birthDate"),
        } as unknown as MembershipsHooks
      }
      personId="per_1"
      passTypes={[]}
    />,
  );
  await type(`#pause-until-${PRIYAS.id}`, "2027-05-20");
  await type("#give-pass-reason", "Working away");
  sent.mockRejectedValueOnce(
    Object.assign(new Error("A pause is 8 weeks at most."), {
      code: "conflict",
      details: { rule: "pause_length" },
    }),
  );
  await press("Pause");
  expect(sent).toHaveBeenLastCalledWith({
    what: "pause",
    id: "sbs_1",
    backOn: "2027-05-20",
    reason: "Working away",
  });
  says("A pause is 8 weeks at most.");
});

it("staff on a person's page see what they gave without opening it again", async () => {
  const refetch = vi.fn();
  await mount(
    <PersonHoldings
      memberships={
        {
          ...hooks(pausing()),
          useHoldings: () => ({ ...answered({ holdings: [] }), refetch }),
          useSubscriptionsOf: () => answered({ items: [] }),
          useGivePass: does("give"),
          useVoidPass: does("void"),
          useMovePass: does("move"),
          useAddBirthDate: does("birthDate"),
        } as unknown as MembershipsHooks
      }
      personId="per_1"
      passTypes={[{ id: "rec_1", title: "Day pass" }]}
    />,
  );
  await type("#give-pass-reason", "A friend of the gym");
  await press("Give pass");
  says("The pass is given.");
  await act(async () => void (await new Promise((done) => setTimeout(done, 5))));
  expect(refetch).toHaveBeenCalled();
});

describe("the lines", () => {
  const lines = (item: SubscriptionPausing, of = figures(3), options = {}) =>
    pauseLines(item, of, "AUD", options).map((l) => [l.key, l.label, l.note, l.value]);

  it("a longer pause says each payment date its fee is taken on", () => {
    const of = figures(3, {
      feeAt: [{ at: "2027-02-25T00:00:00.000Z", amount: 1000 }],
      nextPayment: { at: "2027-03-04T00:00:00.000Z", amount: 6900, fee: 500 },
    });
    expect(lines(pausing(), of)).toContainEqual([
      "fee-2027-02-25T00:00:00.000Z",
      "Taken on Thu 25 Feb 2027",
      undefined,
      "$10.00",
    ]);
  });

  it("a pause after a payment still to come does not call its return the next payment", () => {
    const later = pausing({ startsOn: "2027-03-01" });
    const label = (from: string) => lines(later, figures(1), { from }).find(([k]) => k === "next");
    expect(label("2027-03-01")?.[1]).toBe("Payment when you're back");
    expect(label(START)?.[1]).toBe("Next payment");
  });

  it("10 days counted in weeks say two of them", () => {
    const of = figures(2, { length: 1.43, fee: 500 });
    const rate = pausing();
    if (rate.terms) rate.terms.fee = { how: "week", amount: 250 };
    expect(lines(rate, of).find(([k]) => k === "fee")).toEqual([
      "fee",
      "Cost",
      "$2.50 a week, 2 weeks",
      "$5.00",
    ]);
  });

  it("says pauses left when the limit is on how many, and nothing with no limit", () => {
    const { terms } = pausing();
    if (!terms) throw new Error("no terms");
    const times = { ...terms, most: { in: "rolling" as const, length: null, times: 2 } };
    expect(pauseLeft(times, { length: null, times: 1 })).toBe("1 of 2 pauses left in 12 months");
    expect(pauseLeft({ ...terms, most: null }, null)).toBeNull();
  });

  it("a refusal that is no rule says to try again", () => {
    expect(pauseErrorWords(new Error("SQLSTATE 40001"))).toBe(
      "That did not go through. Please try again.",
    );
  });
});
