// @vitest-environment happy-dom
// The phone app's shell (blocks/native-app), used as a person uses it: sign in with an emailed
// code, the product's first tab opens, another tab is pressed, and Sign out on the Account tab
// ends the session and shows sign-in again.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type AppSession, AppShell } from "../native-app/app-shell.tsx";
import { StaffAccount } from "../native-app/staff-account.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { appState, inputs } from "./react-native-shim.tsx";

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
});
