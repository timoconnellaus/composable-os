// @vitest-environment happy-dom
// Family, in both skins, pressed as a parent or a child presses it: adding a child, signing for one,
// a birthday too old for a plan, and what a child sees of their parents. The host's answers are
// stood in for; who may do what is the host's, tested in packages/core/test/family.test.ts.
import type { FamilyView } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { familyView, tooOldOptions } from "../../apps/screens/previews/data/account.ts";
import {
  FamilyRows,
  FamilyScreen,
  hasFamilyPage,
  type YourFamilyHooks,
} from "../native-account-family/family.tsx";
import { YourFamily } from "../web-account-family/family.tsx";
import { inputs } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  inputs.clear();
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
  const found = [...el.querySelectorAll<HTMLElement>("rn-pressable, button, label")].find(
    (n) => n.textContent === label || n.dataset.label === label || n.textContent?.startsWith(label),
  );
  if (!found) throw new Error(`nothing to press says "${label}": ${said()}`);
  await act(async () => found.click());
}

function family(view: FamilyView = familyView) {
  const calls: Record<string, ReturnType<typeof vi.fn>> = {
    add: vi.fn(async () => ({
      state: "added",
      personId: "per_ava",
      says: "Ava is on your account.",
    })),
    sign: vi.fn(async () => ({ state: "signed", by: "Hannah" })),
    answer: vi.fn(async () => ({ what: "move" })),
    remove: vi.fn(async () => ({ state: "asked" })),
    keep: vi.fn(async () => ({ kept: true })),
  };
  const refetch = vi.fn(async () => undefined);
  const query = (data: unknown) => ({ data, isPending: false, error: null, refetch });
  const call = (name: string) => () => ({
    mutateAsync: calls[name],
    isPending: false,
    reset: () => {},
  });
  const hooks = {
    useFamily: () => query({ self: { personId: "p", name: "H" }, dependants: [], guardians: [] }),
    useFamilyView: () => query(view),
    useAddChild: call("add"),
    useRemoveChild: call("remove"),
    useGiveSignIn: call("add"),
    useSignStatement: () => query({ statement: "I agree for Maya to join." }),
    useSignForChild: call("sign"),
    useAskToSign: call("sign"),
    useKeepParent: call("keep"),
    useTooOldOptions: () => query({ options: tooOldOptions, currency: "GBP" }),
    useTooOldAnswer: call("answer"),
  } as unknown as YourFamilyHooks;
  return { hooks, calls, refetch };
}

const grown: FamilyView = {
  ...familyView,
  mayAdd: false,
  children: [],
  tooOld: [],
  self: {
    signing: { state: "none", by: null },
    turns18On: "2026-04-01",
    parents: [{ personId: "per_hannah", name: "Hannah Okafor", access: "now", kept: false }],
    mayChoose: true,
  },
};

it("the account's rows say each child's age, plan and what waits for an answer", async () => {
  const open = vi.fn();
  await draw(<FamilyRows family={familyView} onOpen={open} />);
  for (const words of ["Leo", "12 years old", "Junior", "Maya", "Sign for Maya", "Add a child"]) {
    expect(said()).toContain(words);
  }
  await press("Add a child");
  expect(open).toHaveBeenCalledWith("add");
  expect(hasFamilyPage(familyView)).toBe(false);
  expect(hasFamilyPage(grown)).toBe(true);
});

it("on the phone, the payer chooses what a birthday does, once something is picked", async () => {
  const { hooks, calls } = family();
  await draw(
    <FamilyScreen account={hooks} at={{ child: "per_leo" }} back="Account" onBack={() => {}} />,
  );
  expect(said()).toContain("Leo turns 13 on 24 March");
  await press("Choose what's next");
  await press("Save");
  expect(said()).toContain("Choose a plan, or end this one");
  expect(calls.answer).not.toHaveBeenCalled();
  await press("Move to Teens");
  await press("Save");
  expect(calls.answer).toHaveBeenCalledWith({
    id: "old_leo",
    what: "move",
    planId: "plan_teens",
    priceId: "price_teens",
  });
});

it("on the phone, a child is not added without a date of birth, and the note is staff's", async () => {
  const { hooks, calls } = family();
  await draw(<FamilyScreen account={hooks} at="add" back="Account" onBack={() => {}} />);
  expect(said()).toContain("Only staff read this");
  for (const [name, set] of [...inputs]) {
    if (name.startsWith("First name")) await act(async () => set("Ava"));
  }
  for (const [name, set] of [...inputs]) {
    if (name.startsWith("Last name")) await act(async () => set("Okafor"));
  }
  await press("Add them");
  expect(said()).toContain("Choose their date of birth");
  expect(calls.add).not.toHaveBeenCalled();
});

it("on the phone, a child with a plan is asked about, not taken off", async () => {
  const back = vi.fn();
  const { hooks, calls } = family();
  await draw(
    <FamilyScreen account={hooks} at={{ child: "per_leo" }} back="Account" onBack={back} />,
  );
  await press("Take Leo off my account");
  expect(said()).toContain("we'll check with you first");
  expect(calls.remove).not.toHaveBeenCalled();
  await press("Ask to take them off");
  expect(calls.remove).toHaveBeenCalledWith({ personId: "per_leo" });
  expect(back).not.toHaveBeenCalled();
});

it("someone nearly 18 says who keeps seeing and booking for them", async () => {
  const { hooks, calls } = family(grown);
  await draw(<FamilyScreen account={hooks} back="Account" onBack={() => {}} />);
  expect(said()).toContain("You turn 18 on 1 Apr");
  await press("Hannah Okafor");
  expect(calls.keep).toHaveBeenCalledWith({ guardianId: "per_hannah", keep: true });
});

it("on the website, a parent signs for one child and chooses for the other", async () => {
  const { hooks, calls } = family();
  await draw(<YourFamily account={hooks} />);
  expect(said()).toContain("£18 a week");
  await press("Choose what's next");
  await press("Save");
  expect(said()).toContain("Choose a plan, or end this one");
  await press("Back");
  await press("Sign for Maya");
  expect(said()).toContain("I agree for Maya to join.");
  // Nothing is chosen for them: what they are to the child is theirs to say.
  expect(el.querySelector('[role="radio"][aria-checked="true"]')).toBeNull();
  expect(calls.sign).not.toHaveBeenCalled();
});

it("on the website, a business that doesn't let parents add a child says how to have one linked", async () => {
  const { hooks } = family({ ...familyView, mayAdd: false, children: [], tooOld: [] });
  await draw(<YourFamily account={hooks} />);
  expect(said()).toContain("ask us to link them");
  expect(said()).not.toContain("Add a child");
});
