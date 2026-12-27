// @vitest-environment happy-dom
// The gym's phone app as a member presses it (bookings-native-member-app on the shared shell):
// the five tabs, Home and its news, a class opened over them, what other packs put on a tab, Account's rows with the
// check-in code and PIN, and signing out. The host's answers are the screen previews' made-up
// gym; React Native is drawn with plain elements (blocks/test/react-native-shim.tsx).
import {
  AGREEMENTS_HOOKS_CALL,
  type AgreementsOperations,
  type AskedState,
  createAgreementsHooks,
  createDoorHooks,
  createLocationHooks,
  createOpeningHoursHooks,
  DOOR_HOOKS_CALL,
  type DoorOperations,
  keptLocation,
  LOCATION_HOOKS_CALL,
  type LocationOperations,
  OPENING_HOURS_HOOKS_CALL,
  type OpeningHoursOperations,
} from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  accountHooks,
  agreementsDue,
  agreementsHooks,
  deletePreview,
  portal,
  signIn,
} from "../../../apps/screens/previews/data/account.ts";
import { justMe, myWeek, week } from "../../../apps/screens/previews/data/bookings.ts";
import { doorCode, getInNow, ownDoorCode } from "../../../apps/screens/previews/data/getting-in.ts";
import {
  harbourRoadPage,
  myHome,
  oneLocation,
  twoLocations,
} from "../../../apps/screens/previews/data/locations.ts";
import { hoursNow } from "../../../apps/screens/previews/data/opening-hours.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { Button } from "../../../blocks/native-base/button.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { TabParts } from "../../../blocks/native-base/tab-parts.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { inputs, Platform, phoneBack } from "../../../blocks/test/react-native-shim.tsx";
import { newsPart } from "../../content/blocks/content-native-news/news-part.tsx";
import {
  CONTENT_HOOKS_CALL,
  type ContentOperations,
  createContentHooks,
} from "../../content/client/index.ts";
import { type MemberTab, memberTabs } from "../blocks/bookings-native-member-app/member-app.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
  type MyBooking,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// It is a gym's app, so it says the gym's words.
wearWords(true);

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${NOW}Z`) });
  Platform.OS = "android";
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  Platform.OS = "web";
  el.remove();
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function press(words: string) {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) => (node.textContent ?? "").includes(words))
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
async function back() {
  let heard = false;
  await act(async () => {
    heard = phoneBack();
  });
  await settle();
  return heard;
}
const says = (words: string) => expect(el.textContent).toContain(words);
const saysNo = (words: string) => expect(el.textContent).not.toContain(words);

/** The app's QR drawing. */
const Code = ({ value }: { value: string }) => <Text>{`QR ${value}`}</Text>;

/** The member's code: refused by the host while `fails`, and how often it was asked for again. */
const code = { fails: false, asked: 0 };
const countAsked = () => {
  code.asked += 1;
};
const pin = { set: [] as unknown[], refuse: true };

type TabProps = Parameters<typeof memberTabs>[0];
type ShellProps = ComponentProps<typeof AppShell<MemberTab>>;

async function open(
  answers: Answers<BookingsOperations> = {},
  signOut = async () => {},
  agreements = agreementsHooks(),
  parts: Partial<
    Pick<
      TabProps,
      "home" | "book" | "calendar" | "training" | "trainingParts" | "locations" | "door"
    >
  > = {},
  shell: Partial<Pick<ShellProps, "link" | "headerRight">> = {},
) {
  const bookings = createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.timetable": week,
      "me.family": justMe,
      "x.bookings.mine": myWeek,
      ...answers,
    }),
  );
  let signedIn = true;
  const tabs = memberTabs({
    hours: createOpeningHoursHooks(
      react,
      fakeClient<OpeningHoursOperations>(OPENING_HOURS_HOOKS_CALL, {
        "openingHours.now": hoursNow,
      }),
    ),
    training: <Text>Lower body</Text>,
    bookings: {
      ...bookings,
      useMyCode: () => ({
        data: code.fails
          ? undefined
          : {
              refreshAt: new Date(Date.now() + 18_000).toISOString(),
              codes: [{ own: true, payload: "cos:48291573" }],
            },
        error: code.fails ? new Error("the host is down") : null,
        isPending: false,
        refetch: countAsked,
      }),
      useSetPin: () => ({
        isPending: false,
        mutateAsync: async (input: unknown) => {
          pin.set.push(input);
          if (pin.refuse) {
            throw Object.assign(new Error("That PIN is too common: choose another"), {
              code: "invalid_input",
            });
          }
        },
      }),
    } as unknown as Parameters<typeof memberTabs>[0]["bookings"],
    account: {
      ...accountHooks("device"),
      usePortal: () => ({
        data: {
          ...portal,
          sections: [
            ...portal.sections,
            { key: "programs.training", pack: "programs", label: "Training", order: 50 },
          ],
        },
      }),
      useDeleteAccount: () => ({
        mutateAsync: async (input: { confirm?: boolean }) =>
          input.confirm
            ? { deleted: true, eraseRequest: { dueAt: "2026-04-01T00:00:00.000Z" } }
            : deletePreview,
      }),
    } as unknown as Parameters<typeof memberTabs>[0]["account"],
    // The Programs pack's section of the account, which is the Training tab here.
    sections: [
      { key: "programs.training", label: "Training", order: 50, render: () => <Text>Twice</Text> },
    ],
    agreements,
    Qr: Code,
    websiteUrl: "https://www.example.com/account",
    signIn,
    endSession: async () => {
      signedIn = false;
    },
    onDeleted: () => {},
    ...parts,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const session = {
    signedIn: async () => signedIn,
    requestCode: async () => true,
    signIn: async () => true,
    signOut: async () => {
      await signOut();
      signedIn = false;
    },
  };
  const onSignedOut = () => {};
  follow = async (link) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <AppShell
            session={session}
            onSignedOut={onSignedOut}
            tabs={tabs}
            {...shell}
            {...(link ? { link } : {})}
          />
        </QueryClientProvider>,
      ),
    );
    await settle();
  };
  await follow();
}

/** Draws the app again as a link into it arrives; `open` sets it. */
let follow: (link?: ShellProps["link"]) => Promise<void> = async () => {};

const TABS = ["Home", "Book", "Calendar", "Training", "Account"];
const roles = (role: string) => [...el.querySelectorAll<HTMLElement>(`[data-role="${role}"]`)];
const names = (nodes: HTMLElement[]) => nodes.map((node) => node.textContent ?? "");
/** The tabs along the foot, and the switch at the top of Book when it is there. */
const bars = () => roles("tablist").map((bar) => [...bar.querySelectorAll<HTMLElement>("*")]);
const tabsOf = (bar: HTMLElement[] | undefined) =>
  (bar ?? []).filter((node) => node.dataset.role === "tab");
const tabNames = () => names(tabsOf(bars().at(-1)));
const segments = () => (bars().length > 1 ? names(tabsOf(bars()[0])) : []);
const selectedTab = () =>
  tabsOf(bars().at(-1)).find((node) => node.dataset.selected === "true")?.textContent;
const pressable = () => names([...el.querySelectorAll<HTMLElement>("rn-pressable")]);
/** Whether a screen is open over the tab. */
const behind = () => Boolean(el.querySelector("[data-hidden=true]"));

/** The Content pack's posts, as the host answers them. */
const sauna = {
  object: "content.post",
  id: "post_sauna",
  values: {
    title: "The sauna is open",
    slug: "the-sauna-is-open",
    excerpt: "Book it from Book, then Rooms.",
    body: {
      blocks: [
        {
          type: "paragraph" as const,
          content: [{ type: "text" as const, text: "Two hours at a time." }],
        },
      ],
    },
    publishedAt: "2026-03-01T00:00:00.000Z",
  },
};
const movedPost = {
  ...sauna,
  id: "post_moved",
  values: { title: "Old address", slug: "old-address" },
};
const asked = { posts: undefined as unknown };
function news({ posts }: { posts: (typeof sauna | typeof movedPost)[] }) {
  const content = createContentHooks(
    react,
    fakeClient<ContentOperations>(CONTENT_HOOKS_CALL, {
      "x.content.categories": { categories: [{ id: "cat_news", name: "News", slug: "news" }] },
      "content.list": (input) => {
        asked.posts = input;
        return { items: posts, nextCursor: null };
      },
      "content.get": (input) =>
        input.slug === "old-address"
          ? { kind: "redirect", object: "content.post", slug: "the-sauna-is-open" }
          : { kind: "record", ...sauna },
    }),
  );
  return newsPart({ content, openUrl: () => {}, mediaUrl: () => "", zone: "Australia/Sydney" });
}

describe("the gym's phone app", () => {
  it("opens on Home, with the five tabs in order", async () => {
    await open();
    says("Morning HIIT");
    expect(tabNames()).toEqual(["Home", "Book", "Calendar", "Training", "Account"]);
  });

  it("Home has the next booking, pressed to open it under Calendar", async () => {
    await open();
    says("Next");
    says("Tomorrow 6:30 am · Sam Rivera");
    await press("Morning HIIT");
    says("Cancel booking");
    saysNo("Training");
    expect(await back()).toBe(true);
    says("Calendar");
    saysNo("Cancel booking");
    expect(selectedTab()).toBe("Calendar");
    expect(await back()).toBe(true);
    says("Next");
    expect(await back()).toBe(false);
  });

  it("nothing booked and no news: Home has one clear next step", async () => {
    await open({ "x.bookings.mine": { bookings: [] } }, undefined, undefined, {
      home: [news({ posts: [] })],
    });
    says("Nothing booked");
    saysNo("News");
    expect(pressable().filter((words) => !TABS.includes(words))).toEqual(["Book a class"]);
    await press("Book a class");
    says("Evening Spin");
  });

  it("a place on the waitlist, or in a class the gym cancelled, is not the next booking", async () => {
    const [first] = myWeek.bookings;
    if (!first) throw new Error("no booking");
    await open({
      "x.bookings.mine": {
        bookings: [
          { ...first, id: "a", title: "Waited for", state: "waiting", position: 2 },
          { ...first, id: "b", title: "Called off", classState: "cancelled" },
          { ...first, id: "c", title: "Held" },
        ],
      },
    });
    says("Held");
    saysNo("Waited for");
    saysNo("Called off");
  });

  it("marked as come to a class on now, it is still the next booking: its link is there", async () => {
    const [first] = myWeek.bookings;
    if (!first) throw new Error("no booking");
    await open({
      "x.bookings.mine": { bookings: [{ ...first, title: "On now", state: "attended" }] },
    });
    says("On now");
    await press("On now");
    saysNo("Cancel booking");
  });

  it("the bookings did not load: Home says so and tries again", async () => {
    let fails = true;
    await open({
      "x.bookings.mine": () => {
        if (fails) throw new Error("no signal");
        return myWeek;
      },
    });
    says("We could not load your bookings.");
    saysNo("Nothing booked");
    fails = false;
    await press("Try again");
    says("Morning HIIT");
  });

  it("the news on Home: up to three posts of the gym's News category, each opened to read", async () => {
    await open({}, undefined, undefined, { home: [news({ posts: [sauna, movedPost] })] });
    says("News");
    says("The sauna is open");
    says("Book it from Book, then Rooms.");
    expect(asked.posts).toEqual({
      object: "content.post",
      limit: 3,
      filter: { field: "category", op: "eq", value: "cat_news" },
    });
    await press("The sauna is open");
    says("Two hours at a time.");
    expect(behind()).toBe(true);
    expect(await back()).toBe(true);
    expect(behind()).toBe(false);
    says("Morning HIIT");
    // An address that changed is followed to the post's own.
    await press("Old address");
    says("Two hours at a time.");
    await press("Home");
    expect(behind()).toBe(false);
  });

  it("a link opens a booking under Calendar, also once the app is open", async () => {
    const id = myWeek.bookings[0]?.id ?? "";
    await open({}, undefined, undefined, {}, { link: { tab: "calendar", at: id } });
    says("Cancel booking");
    saysNo("Training");
    await follow({ tab: "account" });
    says("Your details");
    await follow({ tab: "calendar", at: id });
    says("Cancel booking");
    // Someone else's booking, or one that is over, opens the list.
    await follow({ tab: "calendar", at: "bk_gone" });
    saysNo("Cancel booking");
    says("Morning HIIT");
  });

  it("a part that fills Home scrolls it, with the rest of the tab over it", async () => {
    await open({}, undefined, undefined, {
      home: [
        news({ posts: [sauna] }),
        {
          key: "feed",
          fills: true,
          render: (_context, above) => (
            <>
              {above}
              <Text>The feed</Text>
            </>
          ),
        },
      ],
    });
    expect(el.textContent).toMatch(/Morning HIIT.*The sauna is open.*The feed/);
    expect(el.textContent?.match(/The feed/g)).toHaveLength(1);
    await press("Morning HIIT");
    says("Cancel booking");
  });

  describe("what other packs put on the tabs", () => {
    const rooms = {
      key: "rooms",
      label: "Rooms",
      render: ({ from }: { from: string }) => (
        <Screen title={from}>
          <Text>The sauna</Text>
        </Screen>
      ),
    };

    it("Book has no switch with classes alone, and one between the parts it is given", async () => {
      await open();
      await press("Book");
      saysNo("Rooms");
      act(() => root.unmount());
      root = createRoot(el);
      await open({}, undefined, undefined, { book: [rooms] });
      await press("Book");
      expect(segments()).toEqual(["Classes", "Rooms"]);
      await press("Rooms");
      says("The sauna");
      saysNo("Evening Spin");
      expect(segments()).toEqual(["Classes", "Rooms"]);
      await press("Classes");
      await press("Evening Spin");
      says("Book class");
      expect(segments()).toEqual([]);
    });

    it("Book opens at a part by its key", async () => {
      const card = {
        key: "sauna",
        render: ({ open }: { open: (tab: string, at?: string) => void }) => (
          <Button label="Book the sauna" onPress={() => open("book", "rooms")} />
        ),
      };
      await open({}, undefined, undefined, { home: [card], book: [rooms] });
      await press("Book the sauna");
      says("The sauna");
      expect(selectedTab()).toBe("Book");
    });

    it("Calendar's screen can be the app's own", async () => {
      await open({}, undefined, undefined, { calendar: () => <Text>The whole family</Text> });
      await press("Calendar");
      says("The whole family");
      saysNo("Morning HIIT");
    });

    it("the training screen draws the parts put on it", async () => {
      await open({}, undefined, undefined, {
        training: <TabParts />,
        trainingParts: [{ key: "level", render: () => <Text>Green belt</Text> }],
      });
      saysNo("Green belt");
      await press("Training");
      says("Green belt");
    });

    it("Get in is on every tab while the host says so, and opens the door code", async () => {
      const door = createDoorHooks(
        react,
        fakeClient<DoorOperations>(DOOR_HOOKS_CALL, {
          "me.getIn": getInNow,
          "me.getIn.code": doorCode,
          "me.door.open": { result: "open", reason: null },
          "me.door.code": ownDoorCode,
        }),
      );
      await open({}, undefined, undefined, { door });
      for (const tab of ["Book", "Calendar", "Account", "Home"]) {
        await press(tab);
        says("Get in");
      }
      await press("Get in");
      says("4417#");
      expect(await back()).toBe(true);
      saysNo("4417#");
    });

    it("Get in is across from a tab's title, and on no screen opened from it", async () => {
      await open(
        {},
        undefined,
        undefined,
        {},
        {
          headerRight: (tab) => (tab === "account" ? null : <Button quiet label="Get in" />),
        },
      );
      says("Get in");
      await press("Book");
      says("Get in");
      await press("Evening Spin");
      saysNo("Get in");
      await back();
      says("Get in");
      await press("Account");
      saysNo("Get in");
    });
  });

  it("a class opens over the tabs, and Android's back closes it, then goes to Home, then out", async () => {
    await open();
    await press("Book");
    says("Evening Spin");
    await press("Evening Spin");
    says("Book class");
    saysNo("Training");
    expect(await back()).toBe(true);
    says("Training");
    says("Evening Spin");
    expect(await back()).toBe(true);
    says("Next");
    expect(await back()).toBe(false);
  });

  it("the classes wait for the member's bookings: one of theirs never looks unbooked", async () => {
    let answer: (mine: typeof myWeek) => void = () => {};
    const mine = new Promise<typeof myWeek>((done) => {
      answer = done;
    });
    await open({ "x.bookings.mine": () => mine as unknown as typeof myWeek });
    await press("Book");
    saysNo("Morning HIIT");
    await act(async () => answer(myWeek));
    await settle();
    says("Morning HIIT");
    says("Booked");
  });

  it('nothing booked: Calendar offers "Book a class", which opens Book', async () => {
    await open({ "x.bookings.mine": { bookings: [] } });
    await press("Calendar");
    await press("Book a class");
    says("Evening Spin");
  });

  it("Account opens the gym's hours, and goes back to the list", async () => {
    await open();
    await press("Account");
    await press("Opening hours");
    says("Staffed until 12:00 pm");
    says("Boxing area");
    act(() => void phoneBack());
    await settle();
    says("Check-in code");
  });

  it("Account says how many free late cancels are used, and nothing where there are none", async () => {
    const mine = { late: null, missed: null, tooMany: null };
    await open({ "x.bookings.myMisses": mine });
    await press("Account");
    says("Check-in code");
    saysNo("Late cancels");
    act(() => root.unmount());
    root = createRoot(el);
    await open({
      "x.bookings.myMisses": {
        late: { allowed: 2, used: 1, year: "2026" },
        missed: null,
        tooMany: { most: 3, days: 30, stopDays: 7, count: 1 },
      },
    });
    await press("Account");
    says("1 of 2 free late cancels");
    await press("Late cancels");
    says("30 days");
    expect(await back()).toBe(true);
    says("Check-in code");
  });

  it("Account has the member's sections and their check-in code, and a refused PIN says why", async () => {
    await open();
    await press("Account");
    says("Your details");
    // Training is a tab, and not a section here too.
    expect(el.textContent?.match(/Training/g)).toHaveLength(1);
    await press("Check-in code");
    says("QR cos:48291573");
    says("New code in 18 seconds");
    saysNo("Classes");
    await press("Check-in PIN");
    for (const digit of ["1", "2", "3", "4"]) await press(digit);
    expect(pin.set).toEqual([{ pin: "1234" }]);
    says("That PIN is too common");
    pin.refuse = false;
    for (const digit of ["7", "2", "9", "4"]) await press(digit);
    says("QR cos:48291573");
    expect(await back()).toBe(true);
    says("Your details");
    await press("Your details");
    expect(await back()).toBe(true);
    says("Check-in code");
  });

  it("the member's bookings did not load: a class says so, and is not offered to book", async () => {
    await open({
      "x.bookings.mine": () => {
        throw new Error("no signal");
      },
    });
    await press("Book");
    await press("Evening Spin");
    says("We could not load your bookings.");
    says("Try again");
    saysNo("Book class");
  });

  it("a check-in code that could not be read is asked for again", async () => {
    code.fails = true;
    try {
      await open();
      await press("Account");
      vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
      await press("Check-in code");
      code.asked = 0;
      await act(async () => vi.advanceTimersByTime(11_000));
      expect(code.asked).toBe(2);
    } finally {
      code.fails = false;
    }
  });

  it("an account deleted in the app goes back to signing in", async () => {
    await open();
    await press("Account");
    await press("Delete");
    await press("See what deleting my account does");
    await act(async () => inputs.get("To confirm, type DELETE")?.("DELETE"));
    await press("Delete my account");
    says("Your account is deleted");
    await press("Leave");
    says("Email me a code");
  });

  it("Sign out ends the session; one that fails says so", async () => {
    let fail = true;
    await open({}, async () => {
      if (fail) throw new Error("the phone could not drop its tokens");
    });
    await press("Account");
    await press("Sign out");
    says("We could not sign you out. Try again.");
    fail = false;
    await press("Sign out");
    says("Email me a code");
  });

  describe("what must be agreed to before a class is booked", () => {
    const spin = "Evening Spin";
    /** The host: the terms are due until they are agreed to; then the class is booked, or not. */
    function gym({ canAgree = true, full = false, asked = {} as Partial<AskedState> } = {}) {
      const agreed: unknown[] = [];
      const asks: unknown[] = [];
      /** What the host knows of the ask; a test changes it as the host would. */
      const guardian: AskedState = {
        needsGuardian: !canAgree,
        guardians: canAgree ? [] : [{ name: "Hannah Okafor", reachable: true, asked: false }],
        ask: null,
        businessAskedAt: null,
        agreed: null,
        ...asked,
      };
      const host = { filled: false };
      const books: unknown[] = [];
      const agreements = createAgreementsHooks(
        react,
        fakeClient<AgreementsOperations>(AGREEMENTS_HOOKS_CALL, {
          "me.agreements.due": () => ({
            people: agreementsDue.people
              .filter((p) => p.self)
              .map((p) => ({ ...p, canAgree, due: agreed.length ? [] : p.due })),
          }),
          "me.agreements.list": { items: [] },
          "me.agreements.accept": ((input: unknown) => {
            agreed.push(input);
            return {};
          }) as never,
          "me.agreements.asked": () => ({ ...guardian }),
          "me.agreements.ask": ((input: {
            documentIds: string[];
            about: { object: string; id: string };
          }) => {
            asks.push(input);
            const at = new Date();
            guardian.guardians = guardian.guardians.map((g) => ({ ...g, asked: g.reachable }));
            guardian.ask = {
              documentIds: input.documentIds,
              about: input.about,
              askedAt: guardian.ask?.askedAt ?? at.toISOString(),
              againAt: guardian.ask ? at.toISOString() : null,
              askAgainFrom: new Date(at.getTime() + 2 * 60 * 60_000).toISOString(),
            };
            return { ...guardian };
          }) as never,
          "me.agreements.askBusiness": (() => {
            asks.push("business");
            guardian.businessAskedAt = new Date().toISOString();
            return { ...guardian };
          }) as never,
        }),
      );
      const answers: Answers<BookingsOperations> = {
        "x.bookings.timetable": () => ({
          ...week,
          classes: week.classes.map((k) =>
            host.filled && k.title === spin
              ? { ...k, places: { ...k.places, status: "sold_out" as const, left: 0 } }
              : k,
          ),
        }),
        "x.bookings.mine": { bookings: [] },
        "x.bookings.book": ((input: unknown) => {
          books.push(input);
          if (!agreed.length) {
            throw Object.assign(new Error("Agree first"), {
              code: "business_rule",
              details: {
                rule: "agreements_due",
                documents: [
                  { documentId: "doc_terms", versionId: "ver_terms_4", title: "Membership terms" },
                ],
              },
            });
          }
          if (full) {
            host.filled = true;
            return { result: "refused", reason: "full", message: "This class is full." };
          }
          return { result: "booked", bookingId: "bk_new" };
        }) as never,
      };
      return { agreed, asks, books, guardian, host, agreements, answers };
    }
    async function agree() {
      const terms = agreementsDue.people[0]?.due[0]?.version;
      await press(terms?.tickLabel ?? "");
      const type = (label: string, text: string) =>
        act(async () => inputs.get(`${label}, required`)?.(text));
      await type("First name", "Hannah");
      await type("Last name", "Okafor");
      await press("Agree and book class");
    }
    async function toClass(host: ReturnType<typeof gym>) {
      await open(host.answers, undefined, host.agreements);
      await press("Book");
      await press(spin);
      await press("Book class");
    }

    it("agreeing books the class: back on the list, which says so", async () => {
      const host = gym();
      await toClass(host);
      says("Membership terms");
      saysNo("Training");
      expect(host.agreed).toHaveLength(0);
      await agree();
      expect(host.agreed).toHaveLength(1);
      expect(host.books).toHaveLength(2);
      says(`Booked: ${spin}`);
      says("Undo");
      says("Morning HIIT");
    });

    it("the class filled meanwhile: it says so, what was agreed to is kept, and nobody is put on the waitlist", async () => {
      const host = gym({ full: true });
      await toClass(host);
      await agree();
      expect(host.books.at(-1)).toMatchObject({ waitlist: false });
      says("This class is now full");
      says("Your agreements are saved.");
      saysNo("Agree and book class");
      saysNo("Undo");
    });

    it("asked for after the member went back to the list: said there, and nothing opens", async () => {
      const host = gym();
      const answers = { ...host.answers };
      let refuse = () => {};
      const slow = new Promise<void>((done) => {
        refuse = done;
      });
      const book = answers["x.bookings.book"] as unknown as (input: unknown) => unknown;
      answers["x.bookings.book"] = (async (input: unknown) => {
        await slow;
        return book(input);
      }) as never;
      await open(answers, undefined, host.agreements);
      await press("Book");
      await press(spin);
      await press("Book class");
      expect(await back()).toBe(true);
      await act(async () => refuse());
      await settle();
      says("Something must be agreed to first: Membership terms.");
      says("Morning HIIT");
      saysNo("Agree and book class");
    });

    it("Android's back leaves the document for the class, with nothing agreed to", async () => {
      const host = gym();
      await toClass(host);
      expect(await back()).toBe(true);
      says("Book class");
      expect(host.agreed).toHaveLength(0);
    });

    /** The member puts the app away and opens it again, `minutes` later. */
    async function later(minutes: number) {
      vi.setSystemTime(Date.now() + minutes * 60_000);
      await back();
      await press(spin);
    }

    it("a member under 18 asks their parent, and the class says who it waits for until it can be booked", async () => {
      const host = gym({ canAgree: false });
      await toClass(host);
      says("A parent or guardian needs to agree to this for you");
      says("Hannah Okafor can do it on their phone, or sign a paper form at the gym.");
      saysNo("Agree and book class");
      await press("Ask a parent");
      expect(host.asks).toEqual([
        {
          documentIds: ["doc_terms"],
          about: { object: "bookings.class", id: expect.any(String) },
        },
      ]);
      says("We asked Hannah Okafor");
      says("No place is held until you book.");
      await press("Back to class");
      says("Waiting for Hannah Okafor to agree");
      saysNo("Book class");
      saysNo("Ask again");
      // Agreed to on the parent's phone: the class can be booked, and only the member books it.
      const about = host.guardian.ask?.about;
      Object.assign(host.guardian, {
        ask: null,
        agreed: { about, at: new Date().toISOString() },
      });
      host.agreed.push("on the parent's phone");
      await later(5);
      saysNo("Waiting for");
      expect(host.books).toHaveLength(1);
      await press("Book class");
      says(`Booked: ${spin}`);
    });

    it("no answer after two hours: a paper form or Ask again, once until the host allows another", async () => {
      const host = gym({ canAgree: false });
      await toClass(host);
      await press("Ask a parent");
      await press("Back to class");
      await later(121);
      says("Hannah Okafor hasn't agreed yet");
      says("They can also sign a paper form at the gym.");
      await press("Ask again");
      expect(host.asks).toHaveLength(2);
      says("Asked Hannah Okafor again");
      says("Asked again at");
      expect(
        [...el.querySelectorAll("rn-pressable")].some((n) => n.textContent === "Ask again"),
      ).toBe(false);
    });

    it("asking again says so when the email did not go", async () => {
      const host = gym({ canAgree: false });
      await toClass(host);
      await press("Ask a parent");
      await press("Back to class");
      await later(121);
      host.guardian.guardians = [{ name: "Hannah Okafor", reachable: false, asked: true }];
      await press("Ask again");
      saysNo("Asked Hannah Okafor again");
      says("We could not email Hannah Okafor. They can sign a paper form at the gym.");
    });

    it("nobody linked: the gym is asked to link someone", async () => {
      const host = gym({ canAgree: false, asked: { guardians: [] } });
      await toClass(host);
      says("Nobody is linked to your account yet.");
      await press("Ask the gym to link them");
      expect(host.asks).toEqual(["business"]);
      says("We asked the gym");
      await press("Back to class");
      says("Book class");
    });

    it("the class filled before the parent agreed: it says so, and offers the waitlist", async () => {
      const host = gym({ canAgree: false });
      await toClass(host);
      await press("Ask a parent");
      await press("Back to class");
      host.host.filled = true;
      Object.assign(host.guardian, {
        agreed: { about: host.guardian.ask?.about, at: new Date().toISOString() },
        ask: null,
      });
      await later(5);
      says("This class is now full");
      says("Your agreements are saved.");
      says("Join the waitlist");
    });
  });

  describe("a class for some ages (stage 144)", () => {
    const spin = "Evening Spin";
    /** The host: no date of birth held until one is given; then it goes by the age. */
    function gym(refusedAt?: string) {
      const given: unknown[] = [];
      const ages = { personId: "p_10", name: "Rachel", self: true, signIn: false };
      const answers: Answers<BookingsOperations> = {
        "x.bookings.mine": { bookings: [] },
        "me.birthDate.set": ((input: unknown) => {
          given.push(input);
          return {};
        }) as never,
        "x.bookings.book": (() => {
          const about = { ...ages, title: spin, words: "16 and over" };
          if (!given.length)
            return {
              result: "refused",
              reason: "birth_date_needed",
              message: `${spin} is for 16 and over. Add your date of birth to book.`,
              ages: about,
            };
          if (refusedAt)
            return { result: "refused", reason: "ages", message: refusedAt, ages: about };
          return { result: "booked", bookingId: "bk_new" };
        }) as never,
      };
      return { given, answers };
    }
    async function giveDate() {
      await press("Book");
      await press(spin);
      await press("Book class");
      says("Your date of birth");
      says(`${spin} is for 16 and over. We only ask once.`);
      // Nothing is sent without a date.
      await press("Continue");
      says("Choose the day, month and year");
      await press("Not set");
      await press("Save");
      await press("Continue");
    }

    it("asks for the member's date of birth once, then books the class", async () => {
      const host = gym();
      await open(host.answers);
      await giveDate();
      expect(host.given).toEqual([{ birthDate: "1996-01-01" }]);
      says(`Booked: ${spin}`);
    });

    it("someone too young is told the ages, and is not booked", async () => {
      const refused = `You are 15. ${spin} is for 16 and over.`;
      const host = gym(refused);
      await open(host.answers);
      await giveDate();
      says(refused);
      saysNo(`Booked: ${spin}`);
    });
  });

  describe("a class every week (stage 166)", () => {
    const spin = "Evening Spin";
    /** The host: Spin on a Monday, which may repeat; `theirs` once it is booked. */
    function gym({ theirs = false, repeatId = null as string | null } = {}) {
      const calls: [string, unknown][] = [];
      const on = { theirs, repeatId };
      const noting =
        (name: string, answer: () => unknown) =>
        (input: unknown): never => {
          calls.push([name, input]);
          return answer() as never;
        };
      const answers: Answers<BookingsOperations> = {
        "x.bookings.mine": () => ({
          bookings: on.theirs
            ? [
                {
                  ...(myWeek.bookings[0] as MyBooking),
                  id: "bk_spin",
                  classId: "cls_4",
                  title: spin,
                },
              ]
            : [],
        }),
        "x.bookings.repeatFor": () => ({
          weekday: 1,
          minute: 18 * 60,
          may: true,
          repeatId: on.repeatId,
          held: on.theirs ? 2 : 0,
          dates: ["2026-03-02", "2026-03-09", "2026-03-16"].map((day, i) => ({
            classId: i ? `cls_4_${i}` : "cls_4",
            startsAt: `${day}T18:00:00.000Z`,
          })),
        }),
        "x.bookings.book": noting("book", () => {
          on.theirs = true;
          return { result: "booked", bookingId: "bk_spin" };
        }),
        "x.bookings.repeatSet": noting("set", () => {
          on.repeatId = "rpt_1";
          return { result: "set", repeatId: "rpt_1", weekday: 1, minute: 18 * 60, dates: [] };
        }),
        "x.bookings.repeatStop": noting("stop", () => {
          on.repeatId = null;
          return { result: "stopped", cancelled: 0, kept: 2 };
        }),
        "x.bookings.bookDates": noting("dates", () => ({
          dates: [
            { classId: "cls_4", startsAt: null, result: "booked", message: null },
            {
              classId: "cls_4_2",
              startsAt: "2026-03-16T18:00:00.000Z",
              result: "refused",
              message: "Your pass has no classes left.",
            },
          ],
        })),
      };
      return { calls, answers };
    }
    const openSpin = async (answers: Answers<BookingsOperations>) => {
      await open(answers);
      await press("Book");
      await press(spin);
    };

    it("switched on before booking, one press books it and every week after", async () => {
      const host = gym();
      await openSpin(host.answers);
      says("Books itself each week");
      await press("Every Monday");
      saysNo("Book class");
      await press("Book every Monday");
      expect(host.calls).toEqual([
        ["book", { classId: "cls_4" }],
        ["set", { classId: "cls_4" }],
      ]);
      says(`${spin}, every Monday 6:00 pm`);
      // Undo gives back the lot.
      await press("Undo");
      expect(host.calls.at(-1)).toEqual(["stop", { repeatId: "rpt_1", keep: false }]);
    });

    it("on a class of theirs it is set at the press, and stopping asks first", async () => {
      const host = gym({ theirs: true });
      await openSpin(host.answers);
      await press("Every Monday");
      expect(host.calls).toEqual([["set", { classId: "cls_4" }]]);
      await press("Every Monday");
      says("Stop every Monday?");
      await press("Keep the 2 already booked");
      expect(host.calls.at(-1)).toEqual(["stop", { repeatId: "rpt_1", keep: true }]);
      says("No more every Monday");
    });

    it("books the next dates in one go, and says which could not be", async () => {
      const host = gym();
      await openSpin(host.answers);
      says("3 Mondays are open to book now");
      await press("Book the next dates");
      // One left out.
      await press("Mon 9 Mar, 6:00 pm");
      await press("Book 2 dates");
      expect(host.calls).toEqual([["dates", { classIds: ["cls_4", "cls_4_2"] }]]);
      says("1 date booked. 1 date not booked. Mon 16 Mar: Your pass has no classes left.");
    });

    it("a class that cannot repeat has no switch", async () => {
      const host = gym();
      await openSpin({
        ...host.answers,
        "x.bookings.repeatFor": {
          weekday: 1,
          minute: 1080,
          may: false,
          repeatId: null,
          held: 0,
          dates: [],
        },
      });
      says("Book class");
      saysNo("Every Monday");
      saysNo("Book the next dates");
    });
  });
});

describe("with more than one location", () => {
  const kept: string[] = [];
  const at = (answers: Answers<LocationOperations> = {}, last: string | null = null) => ({
    locations: {
      locations: createLocationHooks(
        react,
        fakeClient<LocationOperations>(LOCATION_HOOKS_CALL, {
          "location.shown": twoLocations,
          "location.page": harbourRoadPage,
          "me.location.get": myHome,
          ...answers,
        }),
      ),
      kept: keptLocation({ read: () => last, write: (id) => void kept.push(id) }),
      openUrl: () => {},
    },
  });
  const asked: unknown[] = [];
  const timetable = {
    "x.bookings.timetable": (input: unknown) => {
      asked.push((input as { location?: string }).location);
      return week;
    },
  } as Answers<BookingsOperations>;
  const picked = () =>
    [...el.querySelectorAll("[data-checked=true]")].map((node) => node.textContent);
  beforeEach(() => {
    kept.length = 0;
    asked.length = 0;
  });

  it("Get in is for the location picked, its code too", async () => {
    const doors: unknown[] = [];
    const door = createDoorHooks(
      react,
      fakeClient<DoorOperations>(DOOR_HOOKS_CALL, {
        "me.getIn": (input) => {
          doors.push(["way", input.location]);
          return getInNow;
        },
        "me.getIn.code": (input) => {
          doors.push(["code", input.location]);
          return doorCode;
        },
        "me.door.open": { result: "open", reason: null },
        "me.door.code": ownDoorCode,
      }),
    );
    await open(timetable, undefined, undefined, { ...at({}, "loc_2"), door });
    await press("Get in");
    expect(doors).toContainEqual(["code", "loc_2"]);
    expect(doors.every((d) => (d as string[])[1] === "loc_2")).toBe(true);
  });

  it("Book opens on the member's home; another is kept, for Home too", async () => {
    await open(timetable, undefined, undefined, at());
    await press("Book");
    expect(picked()).toEqual(["Kestrel Lane"]);
    expect(asked.at(-1)).toBe("loc_1");
    await press("Harbour Road");
    expect(asked.at(-1)).toBe("loc_2");
    expect(kept).toEqual(["loc_2"]);
    await press("Home");
    expect(picked()).toEqual(["Harbour Road"]);
  });

  it("opens the location's page, and back again", async () => {
    await open(timetable, undefined, undefined, at({}, "loc_2"));
    await press("Book");
    await press("See more");
    says("Free parking behind the building");
    expect(await back()).toBe(true);
    expect(picked()).toEqual(["Harbour Road"]);
  });

  it("moves home from Account, with what changes said first", async () => {
    await open({}, undefined, undefined, at());
    await press("Account");
    await press("Your location");
    await press("Harbour Road");
    says("£54.00 every 2 weeks from 12 Mar");
    await press("Make it my location");
    says("Harbour Road is your location now");
  });

  it("asks the front desk when somebody else pays for what would change", async () => {
    const mine: Answers<LocationOperations> = {
      "me.location.get": ({ to }) => ({ ...myHome({}), canChange: to === undefined }),
    };
    await open({}, undefined, undefined, at(mine));
    await press("Account");
    await press("Your location");
    await press("Harbour Road");
    says("Ask the front desk to change it.");
    saysNo("What you pay stays the same.");
    saysNo("Make it my location");
  });

  it("with one, nothing names it", async () => {
    await open(timetable, undefined, undefined, at({ "location.shown": oneLocation }));
    await press("Book");
    saysNo("Kestrel Lane");
    expect(asked.at(-1)).toBeUndefined();
    await press("Account");
    saysNo("Your location");
  });
});
