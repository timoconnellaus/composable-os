// Dummy data the event previews share (stage 183): the made-up gym's barbecue, free for members and
// $15 for a guest, a member with two children, and what their answers are while they choose.
import type {
  Coming,
  EventOnSale,
  PlaceQuote,
  TicketingOperations,
} from "@composable-os/pack-ticketing/client";
import { type Answers, at, dayAfter, TIME_ZONE } from "../../src/fake.ts";
import { familyOfThree } from "./one-to-ones.ts";

const CURRENCY = "AUD";
const day = dayAfter(18);

export const barbecue: EventOnSale = {
  id: "ev_barbecue",
  name: "Sunset barbecue",
  startsAt: at("18:00", day),
  endsAt: at("21:00", day),
  timeZone: TIME_ZONE,
  venue: "The yard out the back",
  description: null,
  image: "/api/v1/media/med_barbecue",
  know: ["Bring a chair and something to drink."],
  availability: { status: "available" },
  most: { each: 1, booking: 6, guests: 4 },
  friend: false,
  cause: null,
  ticketTypes: [
    {
      id: "tt_barbecue",
      name: "Place",
      description: null,
      price: 15,
      currency: CURRENCY,
      onSaleFrom: null,
      onSaleUntil: null,
      maxPerOrder: null,
      deposit: null,
      balanceDue: null,
      availability: { status: "available" },
      members: 0,
      somePlans: false,
      yours: 0,
      opensAt: null,
      over: false,
      pullOut: [
        { gives: "money", part: 100, until: at("18:00", dayAfter(11)) },
        { gives: "credit", part: 100, until: at("18:00", dayAfter(16)) },
        { gives: "nothing", part: 0, until: at("18:00", day) },
      ],
      payWhat: null,
      asked: false,
      who: { words: null, fits: true, needs: null, proofs: [] },
      offer: null,
    },
  ],
};

export const place = (p: Partial<Coming> & Pick<Coming, "id" | "kind">): Coming => ({
  orderId: "ord_1",
  personId: null,
  name: null,
  state: "going",
  record: { object: "ticketing.ticket", id: `tk_${p.id}` },
  link: "none",
  ...p,
});

export const pullOutQuote = (q: Partial<PlaceQuote> = {}): PlaceQuote => ({
  currency: CURRENCY,
  paid: 1500,
  gives: "money",
  amount: 1500,
  startsAt: barbecue.startsAt,
  reason: null,
  ...q,
});

/** The host's answers: members and their children free, each guest at the event's price. */
export const eventAnswers = (
  event: EventOnSale = barbecue,
  coming: () => Coming[] = () => [],
): Answers<TicketingOperations> => ({
  "x.ticketing.eventsOnSale": { events: [event] },
  "me.family": familyOfThree,
  "order.prices": (input) => ({
    currency: CURRENCY,
    items: input.ids.map((id) => ({ id, yours: 0 })),
  }),
  "order.people": () => ({ people: coming() }),
  "order.quote": (input) => {
    const guests = input.lines.flatMap((line) =>
      (line.people ?? []).filter((one) => one.name !== undefined),
    ).length;
    return {
      currency: CURRENCY,
      lines: [],
      discount: 0,
      deal: null,
      codeApplied: null,
      total: guests * 1500,
      ready: true,
      problems: [],
    };
  },
});

/** Staff's list for the barbecue: one here, a guest still to sign, two asking to be told. */
export const going: TicketingOperations["x.ticketing.whoIsComing"]["output"] = {
  event: {
    id: barbecue.id,
    name: barbecue.name,
    startsAt: barbecue.startsAt,
    endsAt: barbecue.endsAt,
    timeZone: TIME_ZONE,
    venue: barbecue.venue,
    status: "on_sale",
    places: 40,
    message: "We're out the front this time",
    messageAt: at("09:00", day),
  },
  people: [
    { id: "leo", name: "Leo Nair", kind: "child" as const, toSign: false, cameAt: null },
    { id: "marcus", name: "Marcus Bell", kind: "self" as const, toSign: false, cameAt: null },
    {
      id: "priya",
      name: "Priya Nair",
      kind: "self" as const,
      toSign: false,
      cameAt: at("17:55", day),
    },
    { id: "sam", name: "Sam Reddy", kind: "guest" as const, toSign: true, cameAt: null },
  ].map(({ id, ...one }) => ({
    ticketId: `tk_${id}`,
    personId: `per_${id}`,
    ticketType: "Place",
    ...one,
  })),
  waiting: 2,
  more: false,
};
