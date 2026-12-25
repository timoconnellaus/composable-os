// @vitest-environment happy-dom
// The phone app's shell (blocks/native-app), used as a person uses it: sign in with an emailed
// code, the product's first tab opens, another tab is pressed, and Sign out on the Account tab
// ends the session and shows sign-in again.
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type AppSession, AppShell } from "../native-app/app-shell.tsx";
import { StaffAccount } from "../native-app/staff-account.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Screen } from "../native-base/screen.tsx";
import { type TabPartContext, TabParts } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { appState, inputs, Platform, phoneBack } from "./react-native-shim.tsx";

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
  Platform.OS = "web";
  el.remove();
});
const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
  });
const draw = async (node: ReactNode) => {
  await act(async () => root.render(node));
  await settle();
};
async function press(words: string) {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) => (node.textContent ?? "").includes(words))
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
const type = (label: string, text: string) => act(async () => inputs.get(label)?.(text));

function fakeSession(start: boolean) {
  const state = { in: start, asked: [] as string[], out: 0 };
  const session: AppSession = {
    signedIn: async () => state.in,
    requestCode: async (email) => {
      state.asked.push(email);
      return true;
    },
    signIn: async (_email, code) => {
      state.in = code === "123456";
      return state.in;
    },
    signOut: async () => {
      state.out += 1;
      state.in = false;
    },
  };
  return { session, state };
}

const shell = (session: AppSession, cleared: { n: number }) => (
  <AppShell
    session={session}
    onSignedOut={() => {
      cleared.n += 1;
    }}
    tabs={[
      { key: "day", label: "My day", render: () => <Text>2 visits today</Text> },
      { key: "stock", label: "Van stock", render: () => <Text>Van 1</Text> },
      {
        key: "account",
        label: "Account",
        render: ({ email, signOut }) => (
          <StaffAccount email={email} business="Kestrel Electrical" onSignOut={signOut} />
        ),
      },
    ]}
  />
);

/** A tab whose screen opens another, which has a way back. */
function Stock() {
  const [part, setPart] = useState(false);
  return part ? (
    <BackHeader back="Van stock" title="Light switch" onBack={() => setPart(false)} />
  ) : (
    <Button label="Light switch" onPress={() => setPart(true)} />
  );
}

/** A tab whose first screen keeps something, and opens a screen that takes the whole phone. */
function Classes() {
  const [opened, setOpened] = useState(false);
  const [asked, setAsked] = useState(0);
  useWholeScreen(opened);
  return (
    <Screen>
      <Text>{`Asked ${asked}`}</Text>
      <Button label="Ask" onPress={() => setAsked((n) => n + 1)} />
      {opened ? (
        <BackHeader back="Classes" title="Lift" onBack={() => setOpened(false)} />
      ) : (
        <Button label="Open Lift" onPress={() => setOpened(true)} />
      )}
    </Screen>
  );
}

/** A tab's own screen which keeps something, with what other packs put on it underneath. */
function Day() {
  const [asked, setAsked] = useState(0);
  return (
    <Screen title="My day">
      <Button label={`Asked ${asked}`} onPress={() => setAsked(asked + 1)} />
      <TabParts />
    </Screen>
  );
}

/** Android's back: whether the app answered it. */
async function back() {
  let heard = false;
  await act(async () => {
    heard = phoneBack();
  });
  await settle();
  return heard;
}

describe("the phone app's shell", () => {
  it("signs in with a code, opens the first tab, and signs out from Account", async () => {
    const { session, state } = fakeSession(false);
    const cleared = { n: 0 };
    await draw(shell(session, cleared));
    expect(el.textContent).toContain("Sign in");
    expect(el.textContent).not.toContain("My day");
    await type("Email", "sam@example.com");
    await press("Email me a code");
    expect(state.asked).toEqual(["sam@example.com"]);
    await type("The code we emailed you", "000000");
    await press("Sign in");
    expect(el.textContent).toContain("That code did not work");
    await type("The code we emailed you", "123456");
    await press("Sign in");
    expect(el.textContent).toContain("2 visits today");
    await press("Van stock");
    expect(el.textContent).toContain("Van 1");
    expect(el.textContent).not.toContain("2 visits today");
    await press("Account");
    expect(el.textContent).toContain("sam@example.com");
    expect(el.textContent).toContain("Kestrel Electrical");
    await press("Sign out");
    expect(state.out).toBe(1);
    expect(cleared.n).toBe(1);
    expect(el.textContent).toContain("Email me a code");
    expect(el.textContent).not.toContain("Kestrel Electrical");
  });

  it("opens straight on the first tab for a phone already signed in", async () => {
    const { session } = fakeSession(true);
    await draw(shell(session, { n: 0 }));
    expect(el.textContent).toContain("2 visits today");
    expect(el.textContent).not.toContain("Email me a code");
  });

  it("forgets the account on this phone even when the host cannot be told", async () => {
    const { session, state } = fakeSession(true);
    // As the session does it: the tokens are dropped, then the host's silence is reported.
    session.signOut = async () => {
      state.in = false;
      throw new Error("No signal");
    };
    const cleared = { n: 0 };
    await draw(shell(session, cleared));
    await press("Account");
    await press("Sign out");
    expect(cleared.n).toBe(1);
    expect(el.textContent).toContain("Email me a code");
  });

  it("signing in again after signing out opens the first tab", async () => {
    const { session } = fakeSession(true);
    await draw(shell(session, { n: 0 }));
    await press("Account");
    await press("Sign out");
    await type("Email", "dale@example.com");
    await press("Email me a code");
    await type("The code we emailed you", "123456");
    await press("Sign in");
    expect(el.textContent).toContain("2 visits today");
    await press("Account");
    expect(el.textContent).toContain("dale@example.com");
  });

  it("a phone that cannot read its session shows sign-in", async () => {
    const { session } = fakeSession(true);
    session.signedIn = async () => {
      throw new Error("The secure store is locked");
    };
    await draw(shell(session, { n: 0 }));
    expect(el.textContent).toContain("Email me a code");
  });

  it("says so and stays when the phone could not forget the account", async () => {
    const { session } = fakeSession(true);
    session.signOut = async () => {
      throw new Error("The secure store refused");
    };
    session.signedIn = async () => true;
    const cleared = { n: 0 };
    await draw(shell(session, cleared));
    await press("Account");
    await press("Sign out");
    expect(el.textContent).toContain("We could not sign you out. Try again.");
    expect(el.textContent).toContain("Kestrel Electrical");
    expect(cleared.n).toBe(0);
  });

  it("shows sign-in when the host ended the session while the app was away", async () => {
    const { session, state } = fakeSession(true);
    const cleared = { n: 0 };
    await draw(shell(session, cleared));
    expect(el.textContent).toContain("2 visits today");
    // A removed account: the refresh was refused and the phone has no tokens left.
    state.in = false;
    await act(async () => appState.change("active"));
    await settle();
    expect(el.textContent).toContain("Email me a code");
    expect(el.textContent).not.toContain("2 visits today");
    expect(cleared.n).toBe(1);
  });

  it("a tab that draws its own screen is not put inside another", async () => {
    const { session } = fakeSession(true);
    await draw(
      <AppShell
        session={session}
        onSignedOut={() => {}}
        tabs={[
          { key: "day", label: "My day", render: () => <Text>2 visits today</Text> },
          {
            key: "stock",
            label: "Van stock",
            ownScreen: true,
            render: () => (
              <Screen>
                <Text>Van 1</Text>
              </Screen>
            ),
          },
        ]}
      />,
    );
    expect(el.querySelectorAll("rn-scroll")).toHaveLength(1);
    await press("Van stock");
    expect(el.textContent).toContain("Van 1");
    expect(el.querySelectorAll("rn-scroll")).toHaveLength(1);
  });

  it("a tab opens another, and Android's back leaves a screen, then the tab, then the app", async () => {
    Platform.OS = "android";
    const { session } = fakeSession(true);
    await draw(
      <AppShell
        session={session}
        onSignedOut={() => {}}
        tabs={[
          {
            key: "day",
            label: "My day",
            render: ({ open }) => <Button label="See the van" onPress={() => open("stock")} />,
          },
          { key: "stock", label: "Van stock", render: () => <Stock /> },
        ]}
      />,
    );
    await press("See the van");
    await press("Light switch");
    expect(el.textContent).not.toContain("See the van");
    expect(el.querySelector('[data-label="Back to Van stock"]')).not.toBeNull();
    expect(await back()).toBe(true);
    expect(el.querySelector('[data-label="Back to Van stock"]')).toBeNull();
    expect(el.textContent).toContain("Light switch");
    expect(await back()).toBe(true);
    expect(el.textContent).toContain("See the van");
    // On the first tab the phone answers it: out of the app.
    expect(await back()).toBe(false);
  });

  it("a screen that takes the whole phone hides the tabs, and leaving it brings them back", async () => {
    const { session } = fakeSession(true);
    for (const inset of [undefined, 24]) {
      await draw(
        <AppShell
          key={String(inset)}
          session={session}
          onSignedOut={() => {}}
          {...(inset === undefined ? {} : { inset })}
          tabs={[
            { key: "classes", label: "Timetable", ownScreen: true, render: () => <Classes /> },
            { key: "account", label: "Account", render: () => <Text>Your details</Text> },
          ]}
        />,
      );
      expect(el.textContent).toContain("Account");
      await press("Ask");
      await press("Open Lift");
      expect(el.textContent).not.toContain("Account");
      // The same screen all along: what it kept is still there.
      expect(el.textContent).toContain("Asked 1");
      await act(async () =>
        el.querySelector<HTMLElement>('[data-label="Back to Classes"]')?.click(),
      );
      expect(el.textContent).toContain("Asked 1");
      await press("Account");
      expect(el.textContent).toContain("Your details");
    }
  });

  it("a part of a tab opens a screen over it, and the tab is as it was on the way back", async () => {
    Platform.OS = "android";
    const { session } = fakeSession(true);
    const post = {
      key: "news",
      render: ({ from, show, open }: TabPartContext) => (
        <>
          <Button
            label="Read the news"
            onPress={() =>
              show((onBack) => <BackHeader back={from} title="The sauna is open" onBack={onBack} />)
            }
          />
          <Button label="To nowhere" onPress={() => open("rooms")} />
          <Button label="To the van" onPress={() => open("stock", "van_1")} />
        </>
      ),
    };
    await draw(
      <AppShell
        session={session}
        onSignedOut={() => {}}
        headerRight={(tab) => <Text>{`Beside ${tab}`}</Text>}
        tabs={[
          { key: "day", label: "My day", ownScreen: true, parts: [post], render: () => <Day /> },
          { key: "stock", label: "Van stock", render: ({ at }) => <Text>{`At ${at}`}</Text> },
        ]}
      />,
    );
    expect(el.textContent).toContain("Beside day");
    await press("Asked 0");
    await press("Read the news");
    const behind = el.querySelector("[data-hidden=true]");
    expect(behind?.textContent).toContain("Asked 1");
    expect(behind?.textContent).not.toContain("The sauna is open");
    expect(el.textContent).not.toContain("Beside day");
    expect(await back()).toBe(true);
    expect(el.textContent).toContain("Asked 1");
    expect(el.textContent).not.toContain("The sauna is open");
    // A tab this app has not got opens nothing.
    await press("To nowhere");
    expect(el.textContent).toContain("Asked 1");
    await press("To the van");
    expect(el.textContent).toContain("At van_1");
  });

  it("a link that opened the app is followed once the person has signed in", async () => {
    const { session } = fakeSession(false);
    const app = (link: { tab: "day" | "stock"; at?: string } | null) => (
      <AppShell
        session={session}
        onSignedOut={() => {}}
        link={link}
        tabs={[
          { key: "day", label: "My day", render: () => <Text>2 visits today</Text> },
          { key: "stock", label: "Van stock", render: ({ at }) => <Text>{`At ${at}`}</Text> },
        ]}
      />
    );
    // The phone tells the app the address a moment after it opens.
    await draw(app(null));
    await draw(app({ tab: "stock", at: "van_1" }));
    await type("Email", "dale@example.com");
    await press("Email me a code");
    await type("The code we emailed you", "123456");
    await press("Sign in");
    expect(el.textContent).toContain("At van_1");
  });
});
