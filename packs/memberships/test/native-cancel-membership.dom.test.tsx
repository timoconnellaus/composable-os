// A member cancels in the phone app (stage 161, ADR 2212): the same figures as the website, sent
// with the button; a reason that is free waits for its photo, from the app's camera or the website.

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../blocks/native-base/button.tsx";
import {
  type AddProof,
  type CancelHooks,
  CancelMembershipScreen,
} from "../blocks/memberships-native-mine/cancel-screen.tsx";
import type { MembershipSubscription, SubscriptionLeaving } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

const item: SubscriptionLeaving = {
  id: "sbs_1",
  terms: {
    notice: { unit: "weeks", count: 2 },
    early: { how: "amount", amount: 20_000 },
    reasons: ["Injury or illness"],
  },
  committedUntil: "2027-11-04T12:59:59.000Z",
  stopsAt: null,
  startsAt: null,
  left: null,
  options: [
    {
      how: "notice",
      lastDay: "2027-06-03",
      endsAt: "2027-06-03T13:59:59.000Z",
      payments: [{ at: "2027-05-28T02:00:00.000Z", amount: 5900, part: false }],
      fee: 20_000,
      total: 25_900,
      needsStaff: false,
    },
  ],
  charges: [],
  endsPause: false,
  leaving: null,
  answered: null,
};
const sub = { id: "sbs_1", planTitle: "Full Gym", currency: "AUD" } as MembershipSubscription;

function show(addProof?: AddProof) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const mutateAsync = vi.fn(async () => ({}));
  const onManage = vi.fn();
  const memberships = {
    useLeaving: () => ({ data: { items: [item] }, isPending: false, error: null }),
    useCancelSubscription: () => ({ mutateAsync, isPending: false }),
  } as unknown as CancelHooks;
  act(() =>
    root.render(
      <CancelMembershipScreen
        memberships={memberships}
        sub={sub}
        {...(addProof ? { addProof } : {})}
        onManage={onManage}
        onBack={() => {}}
        onDone={() => {}}
      />,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    el.remove();
  };
  const press = (words: string) =>
    act(async () => {
      const found = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
        .filter((b) => b.textContent?.includes(words))
        .at(-1);
      if (!found) throw new Error(`nothing says "${words}": ${el.textContent}`);
      found.click();
    });
  return { el, press, mutateAsync, onManage };
}

describe("cancelling in the phone app", () => {
  it("says the last day, the payment and the fee, and sends what it said", async () => {
    const { el, press, mutateAsync } = show();
    for (const words of ["Thu 3 Jun 2027", "$59.00", "$200.00", "$259.00"])
      expect(el.textContent).toContain(words);
    await press("Cancel membership");
    expect(mutateAsync).toHaveBeenCalledWith({
      id: "sbs_1",
      how: "notice",
      seen: { lastDay: "2027-06-03", total: 25_900 },
    });
  });

  it("a free reason takes the photo the app's camera gives", async () => {
    const { press, mutateAsync } = show(({ onAdded }) => (
      <Button label="Take a photo" onPress={() => onAdded({ id: "mfl_1" })} />
    ));
    await press("Injury or illness");
    await press("Ask to cancel");
    expect(mutateAsync).not.toHaveBeenCalled();
    await press("Take a photo");
    await press("Ask to cancel");
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ freeReason: "Injury or illness", proof: "mfl_1" }),
    );
  });

  it("with no camera it opens the website, which takes one", async () => {
    const { press, mutateAsync, onManage } = show();
    await press("Injury or illness");
    await press("Ask to cancel");
    expect(mutateAsync).not.toHaveBeenCalled();
    await press("Open the website");
    expect(onManage).toHaveBeenCalled();
  });
});
