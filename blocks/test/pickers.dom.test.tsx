// @vitest-environment happy-dom
// COS-60, pressed as a person presses it (happy-dom under Node; React Native drawn by
// react-native-shim.tsx): the birthday in Your details is picked on wheels in a sheet and never
// typed (examples 1 to 5, 9), and an empty native list offers its next step through native-base's
// EmptyState only where it has one (examples 10 to 12).
import type { AccountBirthday, AttentionItem } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NeedsAttention } from "../native-account-attention/attention.tsx";
import { YourDetails } from "../native-account-details/details.tsx";
import { MySubscriptions } from "../native-account-subscriptions/subscriptions.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { adjustables, presses } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answered = <T,>(data: T) => ({
  data,
  error: null,
  isPending: false,
  refetch: async () => undefined,
});

const ME = {
  id: "per_me",
  displayName: "Hannah Okafor",
  givenName: "Hannah",
  familyName: "Okafor",
  primaryEmail: "hannah@example.com",
  primaryPhone: null,
  signInEmail: "hannah@example.com",
  signInEmailVerified: true,
};

/** The host's birthday, as `me.birthday.set` leaves it, and each set sent. */
function birthdayHost(saved: AccountBirthday | null) {
  const host = { saved, sent: [] as unknown[] };
  const account = {
    useMe: () => answered(ME),
    useUpdateMe: () => ({ mutateAsync: async () => ME, isPending: false }),
    useBirthday: () => answered({ birthday: host.saved }),
    useSetBirthday: () => ({
      isPending: false,
      mutateAsync: async (input: { birthday: AccountBirthday | null }) => {
        host.sent.push(input);
        host.saved = input.birthday;
        return input;
      },
    }),
  };
  return { host, account: account as never };
}

let root: Root | null = null;
beforeEach(() => {
  presses.length = 0;
  adjustables.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

async function mount(node: ReactNode): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
  return container;
}

async function press(element: Element | null | undefined) {
  expect(element, "the press").toBeTruthy();
  await act(async () => {
    element?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

const pressable = (c: Element | null, words: string) =>
  [...(c?.querySelectorAll("rn-pressable") ?? [])].find((p) => p.textContent?.trim() === words);
/** The open sheet: Your details has a Save of its own for the name and phone. */
const sheet = (c: HTMLElement) => c.querySelector("rn-modal");
const field = (c: HTMLElement) => c.querySelector('[data-testid="birthday-field"]');

async function turn(label: string, actionName: "increment" | "decrement", times = 1) {
  for (let i = 0; i < times; i++) {
    const wheel = adjustables.get(label);
    expect(wheel, `the ${label} wheel`).toBeTruthy();
    await act(async () => wheel?.act(actionName));
  }
}

describe("the birthday is picked, never typed", () => {
  it("shows a saved birthday as words, and reads as a button (examples 1, 9)", async () => {
    const c = await mount(<YourDetails account={birthdayHost({ day: 14, month: 3 }).account} />);
    expect(field(c)?.textContent).toContain("14 March");
    expect(field(c)?.getAttribute("data-role")).toBe("button");
    expect(field(c)?.getAttribute("data-label")).toBe("Birthday, 14 March");
    expect(c.textContent).not.toContain("Month (1 to 12)");
    expect(c.querySelectorAll("rn-input").length).toBe(3); // the three details, no number boxes
  });

  it("reads Not set with none saved (example 1)", async () => {
    const c = await mount(<YourDetails account={birthdayHost(null).account} />);
    expect(field(c)?.textContent).toContain("Not set");
    expect(field(c)?.getAttribute("data-label")).toBe("Birthday, Not set");
  });

  it("opens a Birthday sheet of day and month wheels at the saved value (examples 2, 9)", async () => {
    const c = await mount(<YourDetails account={birthdayHost({ day: 14, month: 3 }).account} />);
    expect(c.querySelector("rn-modal")).toBeNull();
    await press(field(c));
    const sheet = c.querySelector("rn-modal");
    expect(sheet?.textContent).toContain("Birthday");
    const wheels = [...(sheet?.querySelectorAll('[data-role="adjustable"]') ?? [])];
    expect(wheels.map((w) => w.getAttribute("data-label"))).toEqual(["Day", "Month"]);
    expect(adjustables.get("Day")?.value).toBe("14");
    expect(adjustables.get("Month")?.value).toBe("March");
    expect(pressable(sheet, "Remove")).toBeTruthy();
    expect(pressable(sheet, "Save")).toBeTruthy();
    expect(sheet?.textContent).not.toContain("Year");
  });

  it("opens at today when none is saved (example 2)", async () => {
    const c = await mount(<YourDetails account={birthdayHost(null).account} />);
    await press(field(c));
    const today = new Date();
    expect(adjustables.get("Day")?.value).toBe(String(today.getDate()));
  });

  it("saves the day and month chosen, then shows them and says Saved. (example 3)", async () => {
    const { host, account } = birthdayHost({ day: 14, month: 3 });
    const c = await mount(<YourDetails account={account} />);
    await press(field(c));
    await turn("Day", "decrement", 12);
    await turn("Month", "increment", 4);
    expect(adjustables.get("Day")?.value).toBe("2");
    expect(adjustables.get("Month")?.value).toBe("July");
    await press(pressable(sheet(c), "Save"));
    expect(host.sent).toEqual([{ birthday: { day: 2, month: 7 } }]);
    expect(c.querySelector("rn-modal")).toBeNull();
    expect(field(c)?.textContent).toContain("2 July");
    expect(c.textContent).toContain("Saved.");
  });

  it("removes a saved birthday as leaving both boxes empty did (example 4)", async () => {
    const { host, account } = birthdayHost({ day: 14, month: 3 });
    const c = await mount(<YourDetails account={account} />);
    await press(field(c));
    await press(pressable(sheet(c), "Remove"));
    expect(host.sent).toEqual([{ birthday: null }]);
    expect(field(c)?.textContent).toContain("Not set");
  });

  it("never offers an impossible day (example 5)", async () => {
    const c = await mount(<YourDetails account={birthdayHost({ day: 31, month: 3 }).account} />);
    await press(field(c));
    await turn("Month", "increment"); // April
    expect(adjustables.get("Day")?.value).toBe("30");
    await turn("Day", "increment"); // past the last day: stays on 30
    expect(adjustables.get("Day")?.value).toBe("30");
    await turn("Month", "decrement", 2); // February
    expect(adjustables.get("Day")?.value).toBe("29");
    expect(c.textContent).not.toContain("Use numbers");
  });
});

describe("an empty native list offers its next step only where it has one", () => {
  it("EmptyState draws an icon, a title, a line and an action (example 10)", async () => {
    let pressed = 0;
    const c = await mount(
      <EmptyState
        icon="◎"
        title="Nothing yet"
        line="A line under it."
        action={{ label: "Do it", onPress: () => (pressed += 1) }}
      />,
    );
    const empty = c.querySelector('[data-testid="empty-state"]');
    expect(empty?.textContent).toContain("◎");
    expect(empty?.textContent).toContain("Nothing yet");
    expect(empty?.textContent).toContain("A line under it.");
    await press(pressable(c, "Do it"));
    expect(pressed).toBe(1);
    const bare = await mount(<EmptyState title="Only a title" />);
    expect(bare.querySelector('[data-testid="empty-state"]')?.textContent).toBe("Only a title");
  });

  const none = { useSubscriptions: () => answered({ items: [], nextCursor: null }) };

  it("no subscription, with the website link: offers the website (example 11)", async () => {
    let managed = 0;
    const c = await mount(
      <MySubscriptions account={none as never} onManage={() => (managed += 1)} />,
    );
    const empty = c.querySelector('[data-testid="empty-state"]');
    expect(empty?.textContent).toContain("You have no subscription");
    expect(empty?.textContent).toContain("Memberships are set up on the business's website.");
    const action = empty?.querySelector("rn-pressable");
    await press(action);
    expect(managed).toBe(1);
  });

  it("no subscription, without the link: still its single line; empty={null}: nothing", async () => {
    const plain = await mount(<MySubscriptions account={none as never} />);
    expect(plain.querySelector('[data-testid="empty-state"]')).toBeNull();
    expect(plain.textContent).toBe("You have no subscription.");
    const nothing = await mount(
      <MySubscriptions account={none as never} onManage={() => {}} empty={null} />,
    );
    expect(nothing.textContent).toBe("");
  });

  it("Nothing needs your attention. stays a single line (example 12)", async () => {
    const account = {
      useAttention: () => answered({ days: 7, items: [] as AttentionItem[] }),
    };
    const c = await mount(
      <NeedsAttention
        account={account as never}
        sections={[]}
        onSection={() => {}}
        onManage={() => {}}
      />,
    );
    expect(c.textContent).toContain("Nothing needs your attention.");
    expect(c.querySelector('[data-testid="empty-state"]')).toBeNull();
  });
});
