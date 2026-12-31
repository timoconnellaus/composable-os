// @vitest-environment happy-dom
// Needs and "Ask first" as staff use them (stage 157): answering who asked on Today, and saying on
// a class type's page who books it and what somebody needs first. The host decides both; these are
// what is sent to it and what is said of its answer.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { needsLists, placeAsks } from "../../../apps/screens/previews/data/bookings.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { ClassTypeRules } from "../blocks/bookings-settings/class-type-rules.tsx";
import { TodayAsks } from "../blocks/bookings-today/place-asks.tsx";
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

const words = () => document.body.textContent ?? "";
/** Waits for something to be on the page, however slow the machine: never for a length of time. */
async function until<T>(what: string, read: () => T | null | undefined | false): Promise<T> {
  for (let tries = 0; tries < 200; tries++) {
    const found = read();
    if (found) return found;
    await act(async () => void (await new Promise((done) => setTimeout(done, 10))));
  }
  throw new Error(`no ${what} in: ${words()}`);
}
const says = (text: string) => until(`"${text}"`, () => words().includes(text));
const press = async (name: string) => {
  const target = await until(`button ${name}`, () =>
    [...document.querySelectorAll<HTMLElement>("button, [role=option]")].find(
      (b) => b.getAttribute("aria-label") === name || b.textContent?.trim() === name,
    ),
  );
  await act(async () => target.click());
};
const choose = async (label: string, option: string) => {
  await press(label);
  await press(option);
};
const show = (answers: Answers<BookingsOperations>, of: (b: Hooks) => ReactNode) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        {of(
          createBookingsHooks(react, fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, answers)),
        )}
      </QueryClientProvider>,
    ),
  );
type Hooks = ReturnType<typeof createBookingsHooks>;
type Answer = BookingsOperations["x.bookings.answerPlace"];

describe("who asked for a place, on Today", () => {
  const refused = (reason: string, message: string, more = {}) =>
    ({ result: "refused", reason, message, ...more }) as Answer["output"];
  const today = async (answer: (input: Answer["input"]) => Answer["output"]) => {
    const said = vi.fn(answer);
    await show(
      { "x.bookings.placeAsks": placeAsks, "x.bookings.answerPlace": said },
      (bookings) => <TodayAsks bookings={bookings} />,
    );
    await says("Masters Weightlifting");
    return said;
  };
  const done = (answer: "yes" | "no"): Answer["output"] => ({
    result: "answered",
    askId: "ask_1",
    answer,
    booking: null,
  });

  it("says yes, and no", async () => {
    const said = await today(({ answer }) => done(answer));
    await press("Yes to Priya Nair");
    await says("Priya Nair is booked in.");
    await press("No to Priya Nair");
    await says("Priya Nair is told no.");
    expect(said.mock.calls.map(([input]) => input)).toEqual([
      { askId: "ask_1", answer: "yes" },
      { askId: "ask_1", answer: "no" },
    ]);
  });

  it("nothing pays for it: the desk takes the money, on another press", async () => {
    const said = await today((input) =>
      input.paidAtDesk ? done("yes") : refused("no_use", "They have no plan or pass for this."),
    );
    await press("Yes to Priya Nair");
    await says("They have no plan or pass for this.");
    await press("Yes, they pay at the desk");
    await says("Priya Nair is booked in.");
    expect(said).toHaveBeenLastCalledWith({ askId: "ask_1", answer: "yes", paidAtDesk: true });
  });

  it("without what the class needs: the orange line and Book anyway", async () => {
    const said = await today((input) =>
      input.anyway
        ? done("yes")
        : refused("needs", "Priya needs Barbell Basics first.", { anyway: "needs" }),
    );
    await press("Yes to Priya Nair");
    await says("Priya needs Barbell Basics first.");
    await press("Book anyway");
    await says("Priya Nair is booked in.");
    expect(said).toHaveBeenLastCalledWith({
      askId: "ask_1",
      answer: "yes",
      anyway: { rules: ["needs"] },
    });
  });

  it("nobody asked: nothing is shown", async () => {
    await show({ "x.bookings.placeAsks": { asks: [] } }, (bookings) => (
      <TodayAsks bookings={bookings} />
    ));
    expect(words()).toBe("");
  });
});

describe("who can book, on a class type's page", () => {
  const page = async (values: Record<string, unknown> = {}, lists = needsLists) => {
    const saved = vi.fn(({ id, values: changed }) => ({ id, values: changed }));
    await show(
      {
        "record.get": { id: "ct_1", values: { name: "Barbell Strength", ...values } },
        "record.update": saved,
        "needs.choices": lists,
        "settings.get": { baseCurrency: "AUD" },
      },
      (bookings) => <ClassTypeRules bookings={bookings} classTypeId="ct_1" />,
    );
    await says("Who can book");
    return () => saved.mock.lastCall?.[0]?.values;
  };

  it("has anyone book it until it is staff only, or asked for", async () => {
    const saved = await page();
    await choose("Who books it", "staff only");
    expect(saved()).toEqual({ staffOnly: true, askFirst: false, turnUp: false });
    await choose("Who books it", "customers, once staff say yes");
    expect(saved()).toEqual({ staffOnly: false, askFirst: true, turnUp: false });
    await says("press Yes or No on Today");
  });

  it("needs a skill, and takes it off again", async () => {
    const saved = await page();
    await press("Needs");
    await choose("What it needs", "Barbell Basics");
    expect(saved()).toEqual({
      needs: { match: "all", items: [{ of: "levels.skill", id: "skl_basics" }] },
    });
    await press("Take it off");
    expect(saved()).toEqual({ needs: null });
  });

  it("offers no needs where nothing says what people have", async () => {
    await page({}, { lists: [] });
    expect([...document.querySelectorAll("button")].map((b) => b.textContent)).not.toContain(
      "Needs",
    );
  });
});
