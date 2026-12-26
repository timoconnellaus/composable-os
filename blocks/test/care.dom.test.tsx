// @vitest-environment happy-dom
// Photos and emergencies, in both skins, pressed as a member, a parent or a child presses it: each
// photo question answered on its own, whom to call written down, and nothing to change on a child's
// own account. The host's answers are stood in for; its rules are packages/core/test/waivers.test.ts.
import { type CareView, NetworkError } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { careView } from "../../apps/screens/previews/data/account.ts";
import { YourCare as NativeCare, type YourCareHooks } from "../native-account-care/care.tsx";
import { YourCare as WebCare } from "../web-account-care/care.tsx";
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
/** Everything pressed that says `label`, in order: hers first, then her child's. */
const presses = (label: string) =>
  [...el.querySelectorAll<HTMLElement>("rn-pressable, button")].filter(
    (n) => n.textContent === label || n.dataset.label === label,
  );
async function press(label: string, at = 0) {
  const found = presses(label)[at];
  if (!found) throw new Error(`nothing to press says "${label}": ${said()}`);
  await act(async () => found.click());
}

function hooks(view: CareView = careView, save = vi.fn(async (_: unknown) => ({}))) {
  const refetch = vi.fn(async () => undefined);
  const account = {
    useCare: () => ({ data: view, isPending: false, error: null, refetch }),
    useUpdateCare: () => ({ mutateAsync: save, isPending: false, reset: () => {} }),
  } as unknown as YourCareHooks;
  return { account, save, refetch };
}

it("answers one photo question and nothing else, on the phone", async () => {
  const { account, save, refetch } = hooks();
  await draw(<NativeCare account={account} />);
  await press("Photos in the app: No");
  expect(save).toHaveBeenLastCalledWith({ photos: { app: false } });
  expect(refetch).toHaveBeenCalledTimes(1);
  // Leo's, never asked yet: his parent answers for him by name.
  await press("Photos in ads and social media: No", 1);
  expect(save).toHaveBeenLastCalledWith({ personId: "per_leo", photos: { ads: false } });
  // The answer already given is not sent again.
  await press("Photos in the app: Yes");
  expect(save).toHaveBeenCalledTimes(2);
});

it("answers one photo question and nothing else, on the web, and never takes an answer back to unasked", async () => {
  const { account, save } = hooks();
  await draw(<WebCare account={account} />);
  // Hers: the app (Yes), ads (No).
  await press("No", 0);
  expect(save).toHaveBeenLastCalledWith({ photos: { app: false } });
  await press("Yes", 0);
  expect(save).toHaveBeenCalledTimes(1);
});

it("writes down whom to call, saying what is missing first", async () => {
  const { account, save } = hooks();
  await draw(<NativeCare account={account} />);
  await press("Add who to call");
  await press("Save");
  expect(save).not.toHaveBeenCalled();
  expect(said()).toContain("Add their phone number");
  const type = (label: string, text: string) =>
    act(async () => {
      const field = [...inputs].find(([name]) => name.startsWith(label))?.[1];
      if (!field) throw new Error(`no field ${label}: ${[...inputs.keys()].join(" | ")}`);
      field(text);
    });
  await type("First name", "Sam ");
  await type("Last name", "Okafor");
  await type("Who they are to you", "Partner");
  await type("Phone", "07700 900127");
  await press("Save");
  expect(save).toHaveBeenLastCalledWith({
    contact: { firstName: "Sam", lastName: "Okafor", relation: "Partner", phone: "07700 900127" },
  });
});

it("says when an answer was not saved", async () => {
  const { account } = hooks(
    careView,
    vi.fn(async () => {
      throw new NetworkError("offline");
    }),
  );
  await draw(<NativeCare account={account} />);
  await press("Photos in the app: No");
  expect(said()).toContain("We could not reach the business just now.");
});

it("lets a child read what their parent said and change none of it", async () => {
  const [, leo] = careView.people;
  if (!leo) throw new Error("no child in the fixture");
  const view: CareView = { ...careView, people: [{ ...leo, self: true, mayChange: false }] };
  for (const Care of [NativeCare, WebCare]) {
    const { account, save } = hooks(view);
    await draw(<Care account={account} />);
    expect(said()).toContain("Your parent or guardian answers these for you.");
    expect(said()).toContain("Sam Okafor");
    expect(presses("Change")).toEqual([]);
    const no = presses("Photos in the app: No")[0] ?? presses("No")[0];
    await act(async () => no?.click());
    expect(save).not.toHaveBeenCalled();
  }
});

it("shows only what the business asks about", async () => {
  const { account } = hooks({ ...careView, asks: { photos: false, emergency: "needed" } });
  await draw(<WebCare account={account} />);
  expect(said()).not.toContain("Photos in the app");
  expect(said()).toContain("In an emergency, call");
});
