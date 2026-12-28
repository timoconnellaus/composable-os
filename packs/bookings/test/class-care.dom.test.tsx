// @vitest-environment happy-dom
// A class's list in an emergency (stage 178): who does not want photos and who still has to sign,
// beside the name, and whom to call for one person. The host records each read, so nothing is asked
// for until somebody presses, and never for a person who has given nothing.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hiitRoster } from "../../../apps/screens/previews/data/bookings.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { ClassList } from "../blocks/bookings-class-list/class-list.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${NOW}Z`) });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function draw(careOf: Answers<BookingsOperations>["x.bookings.careOf"]) {
  const bookings = createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.roster": hiitRoster,
      "x.bookings.careOf": careOf,
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ClassList bookings={bookings} classId="cls_1" />
      </QueryClientProvider>,
    ),
  );
  await settle();
}
const dialog = () => document.querySelector('[role="dialog"]')?.textContent ?? "";
async function callFor(name: string) {
  const button = document.querySelector<HTMLElement>(
    `[aria-label="In an emergency, call for ${name}"]`,
  );
  if (!button) throw new Error(`nobody to call for ${name}: ${el.textContent}`);
  await act(async () => button.click());
  await settle();
}

describe("a class's list, in an emergency", () => {
  it("marks who said no to photos and who has to sign, and reads nothing by itself", async () => {
    const read = vi.fn();
    await draw(read);
    const said = el.textContent ?? "";
    expect(said).toContain("No photos in ads");
    expect(said.match(/No photos(?! in)/g)).toHaveLength(1);
    expect(said).toContain("To sign");
    expect(read).not.toHaveBeenCalled();
  });

  it("shows whom to call and a child's care details for the one person pressed", async () => {
    const read = vi.fn(() => ({
      contact: { name: "Sanjay Nair", relation: "Father", phone: "+61 491 570 159" },
      details: { allergies: "Peanuts", medicine: null, collect: "Priya or Sanjay" },
    }));
    await draw(read as never);
    await callFor("Maya Patel");
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith({ classId: "cls_1", personId: "p_2" });
    expect(dialog()).toContain("Sanjay Nair · Father");
    expect(dialog()).toContain("Peanuts");
    expect(dialog()).not.toContain("Medicine");
    expect(document.querySelector('[role="dialog"] a')?.getAttribute("href")).toBe(
      "tel:+61491570159",
    );
  });

  it("asks for nothing, and records nothing, for somebody who gave nobody", async () => {
    const read = vi.fn();
    await draw(read);
    await callFor("Chris Okafor");
    expect(dialog()).toContain("They have not said who to call.");
    expect(read).not.toHaveBeenCalled();
  });

  it("says so when it could not be read", async () => {
    await draw(() => {
      throw new Error("down");
    });
    await callFor("Maya Patel");
    expect(dialog()).toContain("We could not load this. Try again.");
  });
});
