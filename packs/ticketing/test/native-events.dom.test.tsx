// An event in the phone app (stage 183), pressed as a member presses it: free for them and their
// children, a guest paid for and named, what must be agreed to, the limits, giving a place up for
// exactly what was said, and being told when there is a place. The answers are the previews' gym.
import type { PayInAppOperations } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import {
  barbecue,
  eventAnswers,
  place,
  pullOutQuote,
} from "../../../apps/screens/previews/data/events.ts";
import { payInApp } from "../../../apps/screens/previews/data/pay.ts";
import { type Answers, fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { page, says, saysNo } from "../../bookings/test/pressing.tsx";
import { EventPage } from "../blocks/ticketing-native-events/event-page.tsx";
import { EventCard } from "../blocks/ticketing-native-events/events-part.tsx";
import {
  type Coming,
  createTicketingHooks,
  type EventOnSale,
  TICKETING_HOOKS_CALL,
  type TicketingOperations,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const at = page(new Date("2026-03-15T09:00:00Z"));
const [type] = barbecue.ticketTypes;
if (!type) throw new Error("the barbecue has a ticket");

const me = place({ id: "me", kind: "self", personId: "per_priya", name: "Priya Nair" });
const leo = place({ id: "leo", kind: "child", personId: "per_leo", name: "Leo Nair" });
const sam = place({ id: "sam", kind: "guest", name: "Sam Reddy", link: "to_share" });

async function open({
  event = barbecue,
  coming = [] as Coming[],
  answers = {} as Answers<TicketingOperations>,
  pays = {} as Answers<PayInAppOperations>,
  onMessage = undefined as (() => void) | undefined,
  opensFor = null as string | null,
}: {
  event?: EventOnSale;
  coming?: Coming[];
  answers?: Answers<TicketingOperations>;
  pays?: Answers<PayInAppOperations>;
  onMessage?: () => void;
  opensFor?: string | null;
} = {}) {
  const started: PayInAppOperations["order.startInApp"]["input"][] = [];
  const booked = { people: coming };
  const ticketing = createTicketingHooks(
    react,
    fakeClient<TicketingOperations>(TICKETING_HOOKS_CALL, {
      ...eventAnswers(event, () => booked.people),
      ...answers,
    }),
  );
  await at.draw(
    <EventPage
      ticketing={ticketing}
      pay={payInApp({
        "order.startInApp": (input) => {
          started.push(input);
          const guests = (input.lines[0]?.people ?? []).filter((one) => one.name).length;
          return { id: "ord_1", total: guests * 1500, expiresAt: null };
        },
        "order.payInApp": () => {
          booked.people = [me, leo];
          return {
            next: "paid",
            url: null,
            amount: 0,
            currency: "AUD",
            credit: 0,
            expiresAt: null,
          };
        },
        ...pays,
      })}
      facts={event}
      sale={event}
      back="Home"
      onBack={() => {}}
      onMessage={onMessage}
      opensFor={opensFor}
    />,
  );
  return { started, booked };
}

describe("booking an event", () => {
  it("books a member and their child free, at once, and ticks them", async () => {
    const { started } = await open();
    says("Fri 20 Mar, 6:00 to 9:00 pm · The yard out the back");
    // Five days before, only credit is left of the steps.
    says("Until Wed 18 Mar, 6:00 pm");
    says("Business credit");
    await at.press("Book 1");
    // The first press books what stood there: only the member.
    expect(started[0]?.lines).toEqual([
      { object: "ticketing.tickettype", id: type.id, people: [{}] },
    ]);
    says("It's in your calendar.");
    says("Can't make it");
    says("Leo");
  });

  it("opens on the child it was opened for, not the parent", async () => {
    const { started } = await open({ opensFor: "per_leo" });
    await at.press("Book 1");
    expect(started[0]?.lines[0]?.people).toEqual([{ personId: "per_leo" }]);
  });

  it("asks a guest's name before it books, then shows what there is to pay", async () => {
    const { started } = await open();
    await at.press("Increase Leo");
    await at.press("Increase A guest");
    await at.press("Book 3 · $15");
    says("Add each guest's first and last name.");
    expect(started).toHaveLength(0);
    await at.type("Guest 1's first name", "Sam");
    await at.type("Guest 1's last name", "Reddy");
    await at.press("Book 3 · $15");
    expect(started[0]?.lines[0]?.people).toEqual([
      {},
      { personId: "per_leo" },
      { name: "Sam Reddy" },
    ]);
    says("Pay $24.00");
  });

  it("stops at the limit and offers a message", async () => {
    let messaged = 0;
    await open({
      event: { ...barbecue, most: { each: 1, booking: 6, guests: 1 } },
      onMessage: () => {
        messaged += 1;
      },
    });
    await at.press("Increase A guest");
    saysNo("message us");
    await at.press("Increase A guest");
    says("You can bring up to 1. For more, message us.");
    says("Book 2");
    await at.press("Message us");
    expect(messaged).toBe(1);
  });

  it("holds an amount to the least, and adds a gift to the line", async () => {
    const { started } = await open({
      event: {
        ...barbecue,
        cause: "the junior team's trip",
        ticketTypes: [
          { ...type, members: null, yours: 1500, payWhat: { least: 5, suggested: 15 } },
        ],
      },
    });
    await at.type("What you'd like to pay", "2");
    await at.press("Book 1");
    says("The least is $5.");
    await at.type("What you'd like to pay", "12.50");
    await at.type("Give something to the junior team's trip (optional)", "10");
    await at.press("Book 1");
    expect(started[0]?.lines[0]).toMatchObject({ amount: 1250, gift: 1000 });
  });

  it("says the host's own reason when it refuses", async () => {
    await open({
      pays: {
        "order.startInApp": () => {
          throw Object.assign(new Error("Leo has a place already"), {
            code: "invalid_input",
            details: { rule: "people_limit" },
          });
        },
      },
    });
    await at.press("Book 1");
    says("Leo has a place already");
  });
});

describe("an event they can't book", () => {
  it("is told of once, when it is full", async () => {
    const asked: unknown[] = [];
    await open({
      event: { ...barbecue, availability: { status: "sold_out", available: 0 } },
      answers: {
        "x.ticketing.tellMe": (input) => {
          asked.push(input);
          return { asked: input.on !== false };
        },
      },
    });
    says("It's full.");
    saysNo("Who's coming?");
    await at.press("Tell me when there's a place");
    says("We'll tell you when you can have a place.");
    await at.press("Don't tell me");
    expect(asked).toEqual([
      { ticketTypeId: type.id, on: true },
      { ticketTypeId: type.id, on: false },
    ]);
  });

  it("says when it opens for them", async () => {
    await open({
      event: {
        ...barbecue,
        ticketTypes: [{ ...type, opensAt: "2026-03-19T09:00:00Z" }],
      },
    });
    says("You can book from Thu 19 Mar, 9:00 am.");
    says("Tell me when I can book");
  });
});

describe("pulling out", () => {
  const credit = pullOutQuote({ gives: "credit", amount: 4000, paid: 4000 });

  it("says the step first, gives it up for exactly that, and says it is done", async () => {
    const gave: unknown[] = [];
    const { booked } = await open({
      coming: [me],
      answers: {
        "order.pullOutQuote": credit,
        "order.pullOut": (input) => {
          gave.push(input);
          booked.people = [];
          return { gives: "credit", amount: 4000 };
        },
      },
    });
    await at.press("Can't make it");
    says("It's 5 days before, so you'd get $40.00 of business credit.");
    await at.press("Pull out");
    expect(gave).toEqual([
      { object: "ticketing.ticket", id: "tk_me", expect: { gives: "credit", amount: 4000 } },
    ]);
    says("$40.00 of business credit is yours now.");
    says("Book 1");
  });

  it("leaves out whoever still comes", async () => {
    const gave: string[] = [];
    const { booked } = await open({
      coming: [me, sam],
      answers: {
        "order.pullOutQuote": (input) =>
          input.id === "tk_me"
            ? pullOutQuote({ paid: 0, gives: "nothing", amount: 0 })
            : pullOutQuote(),
        "order.pullOut": (input) => {
          gave.push(input.id);
          booked.people = [me];
          return { gives: "money", amount: 1500 };
        },
      },
    });
    await at.press("Can't make it");
    says("you'd get $15.00 back");
    await at.press("Me");
    await at.press("Pull out");
    expect(gave).toEqual(["tk_sam"]);
    says("We'll send $15.00 back the way you paid.");
    says("Can't make it");
  });

  it("offers no press where only staff can", async () => {
    await open({
      coming: [me],
      answers: { "order.pullOutQuote": pullOutQuote({ gives: null, amount: 0, reason: "staff" }) },
    });
    await at.press("Can't make it");
    says("Message us to pull out.");
    expect(at.find("Pull out")).toBeUndefined();
  });
});

describe("the card on Home", () => {
  it("says when it is, and that they're going once booked", async () => {
    const hooks = (coming: Coming[]) =>
      createTicketingHooks(
        react,
        fakeClient<TicketingOperations>(
          TICKETING_HOOKS_CALL,
          eventAnswers(barbecue, () => coming),
        ),
      );
    await at.draw(<EventCard ticketing={hooks([])} event={barbecue} onPress={() => {}} />);
    says("Fri 20 Mar, 6:00 pm");
    saysNo("You're going");
    await at.draw(
      <EventCard key="going" ticketing={hooks([me])} event={barbecue} onPress={() => {}} />,
    );
    says("You're going");
  });
});
