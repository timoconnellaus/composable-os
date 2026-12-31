// @vitest-environment happy-dom
// Bring a friend's link, a visit to give, milestones and perks (stage 189), used as a member does on
// the web and on the phone, over a fake host:
//   1. what both get, and how far each friend has got;
//   2. a link is made when it is asked for, and passed on;
//   3. somebody whose plan lets them bring no guest is not told so when there is something else here;
//   4. a perk's code shows on a press, and one without a code is shown at the counter;
//   5. the card for a milestone is closed once.

import type {
  FriendsHooks,
  GuestsHooks,
  MyFriends,
  MyGuests,
  MyRewards,
  Perk,
  PerksHooks,
} from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Share } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuestsScreen } from "../native-guests/guests-screen.tsx";
import { MilestoneCard } from "../native-perks/milestone-card.tsx";
import { PerksScreen } from "../native-perks/perks-screen.tsx";
import { YourGuests } from "../web-guests/guests.tsx";
import { YourPerks } from "../web-perks/perks.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.restoreAllMocks();
});

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const NONE: MyGuests = {
  on: false,
  visits: false,
  memberThere: false,
  youngest: null,
  free: [],
  to: [],
  coming: [],
  before: [],
};
const invite = (one: Partial<MyFriends["invites"][number]>): MyFriends["invites"][number] => ({
  id: "frd_1",
  name: "Jo",
  state: "invited",
  usedAt: inDays(-3),
  joinBy: inDays(80),
  joinedAt: null,
  readyAt: null,
  payments: null,
  capped: false,
  reward: "$30.00 credit",
  given: null,
  ...one,
});
const FRIENDS: MyFriends = {
  on: true,
  terms: {
    words: "You both get $30.00 credit.",
    stay: { unit: "days", count: 14 },
    joinWithin: 90,
  },
  url: null,
  most: 6,
  had: 1,
  invites: [
    invite({ state: "joined", joinedAt: inDays(-2), readyAt: inDays(11.5) }),
    invite({
      id: "frd_2",
      name: "Mei",
      state: "given",
      given: { state: "done", at: "2027-03-04T02:00:00.000Z", what: "credit" },
    }),
  ],
  visit: { title: "Free visit for a friend", left: 1, url: null, until: null, every: "month" },
  timezone: "Australia/Sydney",
};
const REWARDS: MyRewards = {
  rewards: [],
  reached: { id: "mst_1", unit: "visits", reached: 100, gives: "$25.00 off", what: "off" },
};

function fake(data: MyFriends = FRIENDS) {
  const answer = { isPending: false, error: null, refetch: vi.fn() };
  const link = vi.fn(async (_: unknown) => ({ url: "https://host.example.com/friend/abc" }));
  const visit = vi.fn(async (_: unknown) => ({
    url: "https://host.example.com/friend/def",
    until: inDays(14),
  }));
  const seen = vi.fn(async (_: unknown) => ({ seen: true as const }));
  const guests = { useGuests: () => ({ ...answer, data: NONE }) } as unknown as GuestsHooks;
  const friends = {
    useFriends: () => ({ ...answer, data }),
    useRewards: () => ({ ...answer, data: REWARDS }),
    useFriendLink: () => ({ isPending: false, mutateAsync: link }),
    useVisitLink: () => ({ isPending: false, mutateAsync: visit }),
    useRewardSeen: () => ({ isPending: false, mutateAsync: seen }),
  } as unknown as FriendsHooks;
  return { guests, friends, link, visit, seen };
}
function draw(what: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(what));
}
const press = (words: string) => {
  const found = [...host.querySelectorAll<HTMLElement>("button, rn-pressable")].find((b) =>
    b.textContent?.includes(words),
  );
  if (!found) throw new Error(`nothing says ${words}: ${host.textContent}`);
  return act(async () => found.click());
};

describe.each([
  ["the website", (f: ReturnType<typeof fake>) => <YourGuests {...f} />],
  [
    "the phone",
    (f: ReturnType<typeof fake>) => (
      <GuestsScreen guests={f.guests} friends={f.friends} back="Account" onBack={() => {}} />
    ),
  ],
] as const)("Bring a friend who joins, on %s", (_, screen) => {
  it("says what both get, and how far each friend has got", () => {
    draw(screen(fake()));
    expect(host.textContent).toContain("You both get $30.00 credit.");
    expect(host.textContent).toContain("It comes once they've been a member for 14 days.");
    expect(host.textContent).toContain("Send it before they join.");
    expect(host.textContent).toContain("1 of 6 had in the last 12 months.");
    expect(host.textContent).toContain("Joined, 12 days to go");
    expect(host.textContent).toContain("$30.00 credit, added on 4 Mar");
  });

  it("does not say the plan has no guests when there is a visit to give", () => {
    draw(screen(fake()));
    expect(host.textContent).toContain("Free visit for a friend");
    expect(host.textContent).not.toContain("Your plan doesn't let you bring a guest.");
  });

  it("says so when there is nothing else here", () => {
    draw(screen(fake({ ...FRIENDS, on: false, terms: null, invites: [], visit: null })));
    expect(host.textContent).toContain("Your plan doesn't let you bring a guest.");
  });
});

describe("Passing a link on", () => {
  it("is made when asked for, and can be copied on the website", async () => {
    const f = fake();
    draw(<YourGuests {...f} />);
    expect(f.link).not.toHaveBeenCalled();
    await press("Get your link");
    expect(f.link).toHaveBeenCalledTimes(1);
    expect(host.querySelector<HTMLInputElement>("input[readonly]")?.value).toBe(
      "https://host.example.com/friend/abc",
    );
  });

  it("opens the phone's own way to send it", async () => {
    const share = vi.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
    const f = fake();
    draw(<GuestsScreen guests={f.guests} friends={f.friends} back="Account" onBack={() => {}} />);
    await press("Send your link");
    expect(share).toHaveBeenCalledWith({
      message: "Come and train with me: https://host.example.com/friend/abc",
    });
    await press("Give it to a friend");
    expect(share).toHaveBeenLastCalledWith({
      message: "Here's a free visit for you: https://host.example.com/friend/def",
    });
  });
});

const PERKS: Perk[] = [
  { id: "prk_1", name: "Lane Coffee", words: "Free size up", picture: null, code: false },
  { id: "prk_2", name: "Tidal Physio", words: "10% off", picture: null, code: true },
];
const perksHooks = (code: (input: unknown) => Promise<{ code: string | null }>) =>
  ({
    usePerks: () => ({ isPending: false, error: null, data: { items: PERKS } }),
    usePerkCode: () => ({ isPending: false, mutateAsync: code }),
  }) as unknown as PerksHooks;

describe.each([
  ["the website", (hooks: PerksHooks) => <YourPerks hooks={hooks} />],
  [
    "the phone",
    (hooks: PerksHooks) => <PerksScreen hooks={hooks} back="Account" onBack={() => {}} />,
  ],
] as const)("Perks on %s", (_, screen) => {
  it("show a code on a press", async () => {
    const code = vi.fn(async (_: unknown) => ({ code: "KESTREL10" }));
    draw(screen(perksHooks(code)));
    expect(host.textContent).toContain("Show this at the counter");
    expect(host.textContent).not.toContain("KESTREL10");
    await press("Show code");
    expect(code).toHaveBeenCalledWith({ id: "prk_2" });
    expect(host.textContent).toContain("KESTREL10");
  });
});

describe("The card for a milestone", () => {
  it("says what came with it, and goes once closed", async () => {
    const f = fake();
    draw(<MilestoneCard friends={f.friends} />);
    expect(host.textContent).toContain("100 visits!");
    expect(host.textContent).toContain("Well done. You get $25.00 off.");
    await press("Close");
    expect(f.seen).toHaveBeenCalledWith({ id: "mst_1" });
    expect(host.textContent).not.toContain("100 visits!");
  });
});
