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

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));
const words = () => document.body.textContent ?? "";
const press = async (target: Element | null | undefined) => {
  if (!target) throw new Error(`nothing to press in: ${words()}`);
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
  await settle();
  const find = el.querySelector<HTMLInputElement>("#desk-find");
  if (!find) throw new Error(`no box to find someone in: ${words()}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(find, "an");
    find.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
  expect(words()).toContain(first?.name);
  return ages;
}

/** Books the first person found into the day's first class. */
async function book() {
  await press(el.querySelector("#desk-class"));
  await press(document.querySelector("[role=option]"));
  await press(el.querySelector(`[id="desk-person-${first?.id}"]`));
  await press(button("Book them in"));
  expect(words()).toContain("Add a date of birth first.");
}

describe("the front desk", () => {
  it("shows staff how old someone is, and lets them add a missing date", async () => {
    const ages = await desk(false);
    expect(ages).toHaveBeenCalled();
    expect(words()).toContain("41 years old");
    await book();
    expect(button("Add and book")).toBeTruthy();
    expect(button("Book anyway")).toBeTruthy();
  });

  it("asks for no ages for a coach, and offers no date to add", async () => {
    const ages = await desk(true);
    expect(ages).not.toHaveBeenCalled();
    expect(words()).not.toContain("years old");
    await book();
    expect(button("Add and book")).toBeUndefined();
    expect(button("Book anyway")).toBeTruthy();
  });
});
