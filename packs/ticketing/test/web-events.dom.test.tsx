// @vitest-environment happy-dom
// An event on a site and on staff's page for it (stage 183), pressed as a visitor, a member and staff
// press it: a visitor pays for guests by name, a free place asks no card, giving a place up for
// exactly what was said, and the list at the door.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  barbecue,
  eventAnswers,
  going,
  place,
  pullOutQuote,
} from "../../../apps/screens/previews/data/events.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { BookEvent } from "../blocks/ticketing-book-event/book-event.tsx";
import { WhoIsComing } from "../blocks/ticketing-who-is-coming/who-is-coming.tsx";
import {
  type Coming,
  createTicketingHooks,
  TICKETING_HOOKS_CALL,
  type TicketingOperations,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
const went: string[] = [];
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-03-15T09:00:00Z"), toFake: ["Date"] });
  went.length = 0;
  vi.spyOn(window.location, "assign").mockImplementation((url) => void went.push(String(url)));
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
const words = () => document.body.textContent ?? "";
async function until<T>(what: string, read: () => T | null | undefined | false): Promise<T> {
  for (let tries = 0; tries < 100; tries++) {
    const found = read();
    if (found) return found;
    await settle();
  }
  throw new Error(`no ${what} in: ${words()}`);
}
const says = (text: string) => until(`"${text}"`, () => words().includes(text));
const press = async (name: string, last = false) => {
  const all = () =>
    [...document.querySelectorAll<HTMLElement>("button")].filter(
      (b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
    );
  const target = await until(`button "${name}"`, () => (last ? all().at(-1) : all()[0]));
  await act(async () => target.click());
  await settle();
};
const labelled = (label: string) =>
  until(`field "${label}"`, () => {
    const found = [...document.querySelectorAll("label")].find((l) =>
      l.textContent?.trim().startsWith(label),
    );
    return found ? document.getElementById(found.htmlFor) : null;
  });
const type = async (label: string, value: string) => {
  const box = await labelled(label);
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
};
const tick = async (label: string) => {
  const box = await labelled(label);
  await act(async () => box.click());
  await settle();
};
const hooks = (answers: Answers<TicketingOperations>) =>
  createTicketingHooks(react, fakeClient<TicketingOperations>(TICKETING_HOOKS_CALL, answers));
const show = async (node: ReactNode) => {
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        {node}
      </QueryClientProvider>,
    ),
  );
  await settle();
};

type Started = TicketingOperations["x.ticketing.orderStart"]["input"];

async function site({
  signedIn = true,
  coming = [] as Coming[],
  event = barbecue,
  answers = {} as Answers<TicketingOperations>,
} = {}) {
  const started: Started[] = [];
  await show(
    <BookEvent
      ticketing={hooks({
        ...eventAnswers(event, () => coming),
        "x.ticketing.orderStart": (input) => {
          started.push(input);
          const guests = (input.lines[0]?.people ?? []).filter((one) => one.name).length;
          return {
            id: "ord_1",
            state: "pending",
            currency: "AUD",
            total: guests * 1500,
            paid: 0,
            balance: guests * 1500,
            pay: "full",
            deposit: null,
            balanceDueAt: null,
            expiresAt: null,
            token: signedIn ? null : "tok",
            lines: [],
          };
        },
        "order.checkout": (input) => ({ url: `https://pay.test/${input.id}`, amount: 0 }),
        ...answers,
      })}
      event={event}
      signedIn={signedIn}
      returnUrl="https://gym.test/order"
      onStarted={() => undefined}
      messageUrl="https://gym.test/contact"
      signInUrl="https://gym.test/sign-in"
    />,
  );
  return started;
}

describe("booking an event on a site", () => {
  it("books a member and their child free, with no card asked", async () => {
    const started = await site();
    await tick("Leo");
    await press("Book 2");
    expect(started[0]?.lines).toEqual([
      { ticketTypeId: "tt_barbecue", people: [{}, { personId: expect.any(String) }] },
    ]);
    expect(went).toEqual(["https://pay.test/ord_1"]);
  });

  it("names each guest and says the price before it is pressed", async () => {
    const started = await site();
    await press("Add a guest · $15");
    await says("Book 2 · $15");
    await press("Book 2 · $15");
    await says("Add each guest's first and last name.");
    expect(started).toHaveLength(0);
    await type("Guest 1's first name", "Sam");
    await type("Guest 1's last name", "Reddy");
    await press("Book 2 · $15");
    expect(started[0]?.lines[0]?.people).toEqual([{}, { name: "Sam Reddy" }]);
  });

  it("stops at the event's limit and says to message them", async () => {
    await site();
    for (let i = 0; i < 5; i++) await press("Add a guest · $15");
    await says("You can bring up to 4. For more, message us.");
    expect(document.querySelectorAll("input[type=email]")).toHaveLength(4);
    expect(document.querySelector("a[href='https://gym.test/contact']")).not.toBeNull();
  });

  it("asks a visitor for their email, and tells them where a member's price is", async () => {
    const started = await site({ signedIn: false });
    await says("On a plan here? Sign in to get your price.");
    await says("Business credit");
    await type("Your email", "sam@example.com");
    await press("Book 1");
    expect(started[0]).toMatchObject({ email: "sam@example.com", lines: [{ people: [{}] }] });
  });

  it("gives a place up for exactly what was said", async () => {
    const gave: unknown[] = [];
    await site({
      coming: [place({ id: "me", kind: "self", name: "Priya Nair" })],
      answers: {
        "order.pullOutQuote": () =>
          pullOutQuote({
            gives: "credit",
            amount: 4000,
            paid: 4000,
            startsAt: "2026-03-20T10:00:00Z",
          }),
        "order.pullOut": (input) => {
          gave.push(input.expect);
          return { gives: "credit", amount: 4000 };
        },
      },
    });
    await press("Can't make it");
    await says("It's 5 days before, so you'd get $40.00 of business credit.");
    expect(gave).toEqual([]);
    await press("Pull out");
    expect(gave).toEqual([{ gives: "credit", amount: 4000 }]);
    await says("$40.00 of business credit is yours now.");
  });

  it("lets a member ask to be told when it is full", async () => {
    const asked: unknown[] = [];
    await site({
      event: { ...barbecue, availability: { status: "sold_out" } },
      answers: {
        "x.ticketing.tellMe": (input) => {
          asked.push(input);
          return { asked: input.on ?? true };
        },
      },
    });
    await says("It's full.");
    await press("Tell me when there's a place");
    await says("We don't keep one for you.");
    expect(asked).toEqual([{ ticketTypeId: "tt_barbecue", on: true }]);
  });
});

describe("staff's list of who is coming", () => {
  it("ticks somebody in, and says why when the host refuses", async () => {
    const list = structuredClone(going);
    const ticked: unknown[] = [];
    await show(
      <WhoIsComing
        eventId="ev_barbecue"
        ticketing={hooks({
          "x.ticketing.whoIsComing": () => list,
          "x.ticketing.checkIn": (input) => {
            ticked.push(input);
            return {
              result: "void",
              accepted: false,
              message: "This ticket was cancelled.",
              ticket: null,
              balanceOwing: null,
            };
          },
        })}
      />,
    );
    await says("1 of 4 here");
    await says("Still to sign");
    await tick("Sam Reddy");
    expect(ticked).toEqual([{ ticketId: "tk_sam" }]);
    await says("This ticket was cancelled.");
  });

  it("sends one line to everyone, and calls it off only with a reason", async () => {
    const sent: unknown[] = [];
    await show(
      <WhoIsComing
        eventId="ev_barbecue"
        ticketing={hooks({
          "x.ticketing.whoIsComing": going,
          "x.ticketing.messageEveryone": (input) => {
            sent.push(input);
            return { sent: true };
          },
          "x.ticketing.callOff": (input) => {
            sent.push(input);
            return { calledOff: true };
          },
        })}
      />,
    );
    await press("Message everyone");
    await type("Your message", "Bring a chair");
    await press("Send");
    await says("Sent to everyone going.");
    await press("Call it off");
    await press("Call it off", true);
    expect(sent).toHaveLength(1);
    await type("Why it's off", "A storm is coming");
    await press("Call it off", true);
    await says("It's off, and everyone going is being told.");
    expect(sent).toEqual([
      { eventId: "ev_barbecue", message: "Bring a chair" },
      { eventId: "ev_barbecue", reason: "A storm is coming" },
    ]);
  });
});
