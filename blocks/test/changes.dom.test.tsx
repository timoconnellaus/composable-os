// @vitest-environment happy-dom
// What's changed (stage 188), in both skins: a member opens what the business told them, which says
// it was read, and a new price leads to where their plan is cancelled. The words and the amounts are
// the host's, tested in packages/core/test/notices.test.ts.
import type { AccountNotice } from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  accountHooks,
  agreementsHooks,
  notices,
  signIn,
} from "../../apps/screens/previews/data/account.ts";
import { AccountScreen } from "../native-account/account-screen.tsx";
import { WhatsChanged as NativeChanges } from "../native-account-changes/changes.tsx";
import { MyAccount } from "../web-account/account.tsx";
import { WhatsChanged as WebChanges } from "../web-account-changes/changes.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});
const said = () => el.textContent ?? "";
const draw = (node: ReactNode) => act(async () => root.render(node));
async function press(label: string) {
  const found = [...el.querySelectorAll<HTMLElement>("rn-pressable, button")].find((n) =>
    (n.textContent || n.dataset.label || "").startsWith(label),
  );
  if (!found) throw new Error(`nothing to press says "${label}": ${said()}`);
  await act(async () => found.click());
}
/** Until the fake host has answered and it shows. */
const shows = (words: string) =>
  act(() => vi.waitFor(() => expect(said()).toContain(words))) as Promise<void>;

function hooks(items: AccountNotice[] = notices.items) {
  const opened = vi.fn(async (_: { id: string }) => ({ items: [] }));
  return {
    opened,
    account: {
      useNotices: () => ({ data: { items }, isPending: false, error: null }),
      useOpenNotice: () => ({ mutateAsync: opened, isPending: false }),
    } as never,
  };
}

describe.each([
  ["web", WebChanges],
  ["native", NativeChanges],
] as const)("What's changed, %s", (_skin, Changes) => {
  it("shows a new price with the day to leave by, and leads to the plan", async () => {
    const { account, opened } = hooks();
    const toPlan = vi.fn();
    const onPlan = vi.fn(() => toPlan);
    await draw(<Changes account={account} onPlan={onPlan} />);
    expect(said()).toContain("New");
    expect(said()).not.toContain("You can leave before");
    await press("Your price is changing");
    expect(opened).toHaveBeenCalledWith({ id: "ntc_price" });
    expect(said()).toContain("goes from £64.00 to £68.00");
    expect(said()).toContain("You can leave before Mon 15 Mar with no fee.");
    await press("Change or cancel your plan");
    expect(toPlan).toHaveBeenCalledTimes(1);
  });

  it("opens the one an alert was about, and counts one already read no more", async () => {
    const { account, opened } = hooks();
    await draw(<Changes account={account} at="ntc_hours" />);
    expect(said()).toContain("We open at 6 am on weekdays");
    expect(said()).not.toContain("Change or cancel your plan");
    expect(opened).not.toHaveBeenCalled();
  });
});

/** The pack's part of My account, saying which plan it was sent to cancel. */
const Plans = ({ of }: { of?: { subscription: string } | undefined }) => (
  <output data-cancel={of?.subscription ?? "none"} />
);

describe("My account takes a new price to the plan it is about", () => {
  const plans = {
    key: "memberships.memberships",
    pack: "memberships",
    label: "Memberships and passes",
    order: 20,
  };

  const cancelling = () => el.querySelector<HTMLElement>("[data-cancel]")?.dataset.cancel;
  /** Drawn, once the fake host has answered. */
  const drawIn = async (node: ReactNode) => {
    await draw(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
    await shows("What's changed");
  };

  it("on the website, where it is on the page", async () => {
    const render = (of?: { subscription: string }) => <Plans of={of} />;
    Element.prototype.scrollIntoView = vi.fn();
    await drawIn(
      <MyAccount
        account={accountHooks("browser")}
        agreements={agreementsHooks()}
        hostUrl="https://admin.example.com"
        sections={[{ ...plans, render }]}
        returnUrl="https://www.example.com/account"
        signIn={signIn}
        onSignOut={() => {}}
        onDeleted={() => {}}
      />,
    );
    expect(cancelling()).toBe("none");
    await press("Your price is changing");
    await press("Change or cancel your plan");
    expect(cancelling()).toBe("sub_unlimited");
  });

  it("in the phone app, until they are back at the list", async () => {
    const render = (shell: { cancelOf?: { subscription: string } | undefined }) => (
      <Plans of={shell.cancelOf} />
    );
    await drawIn(
      <AccountScreen
        account={accountHooks("device")}
        agreements={agreementsHooks()}
        sections={[{ ...plans, render }]}
        websiteUrl="https://www.example.com/account"
        signIn={signIn}
        endSession={async () => {}}
        onSignOut={() => {}}
        onDeleted={() => {}}
        openUrl={() => {}}
      />,
    );
    await press("What's changed");
    await shows("Your price is changing");
    await press("Your price is changing");
    await press("Change or cancel your plan");
    expect(cancelling()).toBe("sub_unlimited");
    await press("Back to");
    await press("Memberships and passes");
    expect(cancelling()).toBe("none");
  });
});
