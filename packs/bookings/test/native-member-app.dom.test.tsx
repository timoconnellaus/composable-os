// @vitest-environment happy-dom
// The gym's phone app as a member presses it (bookings-native-member-app on the shared shell):
// the four tabs, a class opened over them, "See classes" from Bookings, Account's rows with the
// check-in code and PIN, and signing out. The host's answers are the screen previews' made-up
// gym; React Native is drawn with plain elements (blocks/test/react-native-shim.tsx).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  accountHooks,
  agreementsHooks,
  deletePreview,
  portal,
  signIn,
} from "../../../apps/screens/previews/data/account.ts";
import { justMe, myWeek, week } from "../../../apps/screens/previews/data/bookings.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { inputs, Platform, phoneBack } from "../../../blocks/test/react-native-shim.tsx";
import { memberTabs } from "../blocks/bookings-native-member-app/member-app.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

async function open(answers: Answers<BookingsOperations> = {}, signOut = async () => {}) {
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
    agreements: agreementsHooks(),
    Qr: Code,
    websiteUrl: "https://www.example.com/account",
    signIn,
    endSession: async () => {
      signedIn = false;
    },
    onDeleted: () => {},
  });
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AppShell
          session={{
            signedIn: async () => signedIn,
            requestCode: async () => true,
            signIn: async () => true,
            signOut: async () => {
              await signOut();
              signedIn = false;
            },
          }}
          onSignedOut={() => {}}
          tabs={tabs}
        />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

describe("the gym's phone app", () => {
  it("opens on Training, with the four tabs in order", async () => {
    await open();
    says("Lower body");
    expect(el.textContent).toMatch(/Training.*Classes.*Bookings.*Account/);
  });

  it("a class opens over the tabs, and Android's back closes it, then goes to Training", async () => {
    await open();
    await press("Classes");
    says("Evening Spin");
    await press("Evening Spin");
    says("Book class");
    saysNo("Training");
    expect(await back()).toBe(true);
    says("Training");
    says("Morning HIIT");
    expect(await back()).toBe(true);
    says("Lower body");
    expect(await back()).toBe(false);
  });

  it("the classes wait for the member's bookings: one of theirs never looks unbooked", async () => {
    let answer: (mine: typeof myWeek) => void = () => {};
    const mine = new Promise<typeof myWeek>((done) => {
      answer = done;
    });
    await open({ "x.bookings.mine": () => mine as unknown as typeof myWeek });
    await press("Classes");
    saysNo("Morning HIIT");
    await act(async () => answer(myWeek));
    await settle();
    says("Morning HIIT");
    says("Booked");
  });

  it("nothing booked: See classes opens the Classes tab", async () => {
    await open({ "x.bookings.mine": { bookings: [] } });
    await press("Bookings");
    await press("See classes");
    says("Evening Spin");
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
    await press("Classes");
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
});
