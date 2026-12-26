// The Offers screen, used as staff use it (stage 170), in a DOM: a new offer typed and put on sale is
// sent whole, what is missing is said and nothing is sent, a refusal of the host's is shown, and an
// offer on sale is not ended without being asked.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Offers } from "../blocks/offers-editor/offers.tsx";
import { blankOffer, type Offer, type OffersHooks, offerInput } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SOLD = ["memberships.plan", "memberships.passtype"] as const;
const intro = {
  ...offerInput({ ...blankOffer([...SOLD]), name: "New here", percent: "50" }, false),
  id: "of_1",
  state: "active",
  who: "anyone",
  organisations: [],
  plans: [],
  used: 3,
  held: 0,
  given: 7500,
  paidAfter: 30000,
} as unknown as Offer;

function hooksFor(over: { refuse?: string; discounts?: Offer[] } = {}) {
  const save = vi.fn(async (_input: unknown) => {
    if (over.refuse) throw new Error(over.refuse);
    return intro;
  });
  const end = vi.fn(async (_input: unknown) => intro);
  const answer = (data: unknown) => ({ data, error: null, isPending: false, refetch: vi.fn() });
  const call = (mutateAsync: unknown) => ({ mutateAsync, isPending: false });
  const hooks = {
    useOffers: () =>
      answer({
        discounts: over.discounts ?? [intro],
        sold: [...SOLD],
        currency: "AUD",
        truncated: false,
      }),
    useSaveOffer: () => call(save),
    usePauseOffer: () => call(vi.fn()),
    useEndOffer: () => call(end),
    usePlans: () => answer({ items: [{ id: "p1", values: { title: "Unlimited" } }] }),
    usePlanPrices: () =>
      answer({ items: [{ id: "x", values: { plan: "p1", amount: 50, unit: "week", count: 2 } }] }),
    usePasses: () => answer({ items: [] }),
    useProofKinds: () => answer({ items: [{ id: "student", name: "Student" }] }),
  } as unknown as OffersHooks;
  return { hooks, save, end };
}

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
  return container;
}
const press = (text: string) =>
  act(async () => {
    const found = [...document.body.querySelectorAll("button")].filter(
      (b) => b.textContent === text,
    );
    expect(found.length, text).toBeGreaterThan(0);
    found.at(-1)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
const type = (input: Element | null | undefined, value: string) =>
  act(async () => {
    expect(input).toBeTruthy();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("the Offers screen", () => {
  it("lists an offer with how many used it and what they paid after", async () => {
    const page = await mount(<Offers offers={hooksFor().hooks} />);
    expect(page.textContent).toContain("On sale");
    expect(page.textContent).toContain("50% off the first payment");
    expect(page.textContent).toContain("Used 3 times");
    expect(page.textContent).toContain("$300.00 paid after");
  });

  it("puts a new offer on sale as it was typed", async () => {
    const { hooks, save } = hooksFor({ discounts: [] });
    const page = await mount(<Offers offers={hooks} />);
    await press("New offer");
    await press("Put it on sale");
    expect(save).not.toHaveBeenCalled();
    expect(page.textContent).toContain("Add a name");
    expect(page.textContent).toContain("Add a percentage, 1 to 100");
    await type(page.querySelector('input[maxlength="120"]'), "Students");
    await type(page.querySelector('[aria-label="Percentage off"]'), "72");
    expect(page.textContent).toContain("$14.00 for the first payment, then $50.00 every 2 weeks");
    await press("New people");
    await press("People with proof");
    await press("Student");
    await press("Put it on sale");
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        live: true,
        name: "Students",
        percent: 72,
        payments: 1,
        whoCan: ["proof"],
        whoProofs: ["student"],
      }),
    );
    expect(page.textContent).toContain("Students is on sale");
  });

  it("shows why the host did not take it, with what was typed still there", async () => {
    const { hooks } = hooksFor({ refuse: "Another offer has the code SPRING27." });
    const page = await mount(<Offers offers={hooks} recordId="of_1" />);
    await press("Save");
    expect(page.textContent).toContain("Another offer has the code SPRING27.");
    expect(page.querySelector<HTMLInputElement>('input[maxlength="120"]')?.value).toBe("New here");
  });

  it("ends an offer only once asked again", async () => {
    const { hooks, end } = hooksFor();
    await mount(<Offers offers={hooks} recordId="of_1" />);
    await press("End this offer");
    expect(end).not.toHaveBeenCalled();
    await press("End it");
    expect(end).toHaveBeenCalledWith({ discountId: "of_1" });
  });
});
