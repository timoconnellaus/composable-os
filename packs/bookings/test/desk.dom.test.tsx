// @vitest-environment happy-dom
// The front desk as each reader has it: staff see how old the people they find are, and add a
// missing date of birth there. A coach reads a person's basics only, so the desk does not ask the
// host for ages it would refuse, nor offer to add a date.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deskDay, foundPeople } from "../../../apps/screens/previews/data/bookings.ts";
import { fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { FrontDesk } from "../blocks/bookings-desk/desk.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "../client/index.ts";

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

// Turns, not a wait in milliseconds: on a busy machine an answer can take longer than any one wait.
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
const words = () => document.body.textContent ?? "";
/** Waits for something to be on the page, however slow the machine: never for a length of time. */
async function until<T>(what: string, read: () => T | null | undefined | false): Promise<T> {
  for (let tries = 0; tries < 200; tries++) {
    const found = read();
    if (found) return found;
    await settle();
  }
  throw new Error(`no ${what} in: ${words()}`);
}
const says = (text: string) => until(`"${text}"`, () => words().includes(text));
const press = async (what: string, read: () => Element | null | undefined) => {
  const target = await until(what, read);
  await act(async () => (target as HTMLElement).click());
  await settle();
};
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);

const first = foundPeople.people[0];
if (!first) throw new Error("the previews have someone on file");

/** The desk with everyone found, after "Find someone on file" is filled in. */
async function desk(basicsOnly: boolean) {
  const ages = vi.fn(({ personIds }: { personIds: string[] }) => ({
    ages: personIds.map((personId) => ({ personId, age: 41 })),
  }));
  const bookings = createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.day": deskDay,
      "x.bookings.findPeople": ({ query }) => (query.length >= 2 ? foundPeople : { people: [] }),
      "person.ages": ages,
      "x.bookings.bookFor": {
        result: "refused",
        reason: "birth_date_needed",
        message: "Add a date of birth first. This class is for 16 and over.",
        ages: { personId: first.id, name: first.name, age: null, words: "16 and over" },
      } as never,
    }),
  );
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <FrontDesk bookings={bookings} basicsOnly={basicsOnly} />
      </QueryClientProvider>,
    ),
  );
  const find = await until("box to find someone in", () =>
    el.querySelector<HTMLInputElement>("#desk-find"),
  );
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(find, "an");
    find.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await until("one found", () => el.querySelector(`[id="desk-person-${first?.id}"]`));
  return ages;
}

/** Books the first person found into the day's first class. */
async function book() {
  await press("class box", () => el.querySelector("#desk-class"));
  await press("class", () => document.querySelector("[role=option]"));
  await press("person", () => el.querySelector(`[id="desk-person-${first?.id}"]`));
  await press("button to book", () => button("Book them in"));
  await says("Add a date of birth first.");
}

describe("the front desk", () => {
  it("shows staff how old someone is, and lets them add a missing date", async () => {
    const ages = await desk(false);
    await says("41 years old");
    expect(ages).toHaveBeenCalled();
    await book();
    expect(button("Add and book")).toBeTruthy();
    expect(button("Book anyway")).toBeTruthy();
  });

  it("asks for no ages for a coach, and offers no date to add", async () => {
    const ages = await desk(true);
    await book();
    // After the whole booking, so an ask that came late would be seen.
    expect(ages).not.toHaveBeenCalled();
    expect(words()).not.toContain("years old");
    expect(button("Add and book")).toBeUndefined();
    expect(button("Book anyway")).toBeTruthy();
  });
});
