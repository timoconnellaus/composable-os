// The Ticketing pack's headless entry (stage 27, step 5; ADR 0418): functions and hooks over the
// typed client, no markup. A client app imports it as `@composable-os/pack-ticketing/client` and
// hands it its generated client; the ticketing blocks render what it returns.
//
// As every pack's entry: the operations are typed from the pack's own tool schemas, it takes the
// client and the app's `useQuery`, `useMutation` and `useState` as arguments (no React or TanStack
// import), and it holds no rules. Prices, limits, places, what may be bought and whether an order
// is paid are the host's. The one sum here, `estimate`, is a preview of what the host will
// charge, shown before the order starts; the order the host returns is what is paid.
import {
  type ClientHolding,
  currencyDigits,
  dateIn,
  formatDayTime,
  type OrderLineExtras,
  type OrderQuoteOperation,
  type PackClient,
  packHooks,
  SIGNING_HOOKS_CALL,
  type SigningOperations,
  sameWallClock,
  signingHooks,
  viewerTimeZone,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { callOff, messageEveryone, tellMe, whoIsComing } from "../events.ts";
import type { checkIn, eventsOnSale, myTickets, orderStart, undoCheckIn } from "../tools.ts";
import type { Coming, PlaceQuote } from "./coming.ts";

export * from "./coming.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** An order as the host shows it to its buyer (order.get, order.view), as far as this uses it. */
export interface BuyerOrder {
  id: string;
  state: "pending" | "part_paid" | "paid" | "cancelled" | "expired" | "refunded";
  currency: string;
  total: number;
  paid: number;
  balance: number;
  pay: "full" | "deposit";
  deposit: number | null;
  balanceDueAt: string | null;
  expiresAt: string | null;
  /**
   * The tax inside what has been paid, as the payment provider calculated it (ADR 0479). Prices
   * include it. Optional: a host from before tax at checkout does not send it.
   */
  taxAmount?: number;
  lines: { id: string; title: string; quantity: number; unitPrice: number; total: number }[];
}

interface FamilyPerson {
  personId: string;
  name: string;
}

/** The operations this entry calls, as the generated client types them. */
export type TicketingOperations = SigningOperations & {
  "x.ticketing.eventsOnSale": { kind: "query" } & Io<typeof eventsOnSale>;
  "x.ticketing.myTickets": { kind: "query" } & Io<typeof myTickets>;
  "x.ticketing.orderStart": { kind: "mutation" } & Io<typeof orderStart>;
  "x.ticketing.checkIn": { kind: "mutation" } & Io<typeof checkIn>;
  "x.ticketing.undoCheckIn": { kind: "mutation" } & Io<typeof undoCheckIn>;
  "x.ticketing.tellMe": { kind: "mutation" } & Io<typeof tellMe>;
  "x.ticketing.whoIsComing": { kind: "query" } & Io<typeof whoIsComing>;
  "x.ticketing.messageEveryone": { kind: "mutation" } & Io<typeof messageEveryone>;
  "x.ticketing.callOff": { kind: "mutation" } & Io<typeof callOff>;
  "me.family": {
    kind: "query";
    input: Record<string, never>;
    output: { self: FamilyPerson; dependants: FamilyPerson[]; guardians: FamilyPerson[] };
  };
  "me.birthDate.set": {
    kind: "mutation";
    input: { birthDate: string; personId?: string | undefined };
    output: unknown;
  };
  // What one ticket costs one person, before any offer: a child's own price (ADR 2430).
  "order.prices": {
    kind: "query";
    input: { object: string; ids: string[]; personId?: string };
    output: { currency: string | null; items: { id: string; yours: number | null }[] };
  };
  "order.people": {
    kind: "query";
    input: { orderId?: string; of?: { object: string; id: string } };
    output: { people: Coming[] };
  };
  "order.guestLink": {
    kind: "mutation";
    input: { id: string };
    output: { url: string | null; emailed: boolean };
  };
  "order.pullOutQuote": {
    kind: "query";
    input: { object: string; id: string };
    output: PlaceQuote;
  };
  "order.pullOut": {
    kind: "mutation";
    input: {
      object: string;
      id: string;
      expect: { gives: "money" | "credit" | "nothing"; amount: number };
    };
    output: { gives: "money" | "credit" | "nothing"; amount: number };
  };
  "order.get": { kind: "query"; input: { id: string }; output: BuyerOrder };
  "order.view": { kind: "query"; input: { id: string; token: string }; output: BuyerOrder };
  // What the tickets chosen come to with an offer or a promo code (stage 170).
  "order.quote": OrderQuoteOperation;
  "order.checkout": {
    kind: "mutation";
    input: { id: string; token?: string; returnUrl: string; amount?: number };
    output: { url: string; amount: number };
  };
};

type Name = keyof TicketingOperations & string;
type In<N extends Name> = TicketingOperations[N]["input"];
type Out<N extends Name> = TicketingOperations[N]["output"];

export type EventsOnSale = Out<"x.ticketing.eventsOnSale">;
export type EventOnSale = EventsOnSale["events"][number];
export type TicketTypeOnSale = EventOnSale["ticketTypes"][number];
export type MyTickets = Out<"x.ticketing.myTickets">;
export type CheckInResult = Out<"x.ticketing.checkIn">;
export type StartedOrder = Out<"x.ticketing.orderStart">;

/**
 * The client of every operation this entry calls. The hooks are written against it; the client an
 * app passes may hold fewer (a customer's, the door role's), and then gets only the hooks it can
 * back (ADR 0453).
 */
export type TicketingClient = PackClient<TicketingOperations>;

// --- Plain functions ------------------------------------------------------------------------------

/**
 * Money and the viewer's zone, as every screen words them (`@composable-os/client`, issue #577):
 * `$450.00`, with the currency's code only where the business takes more than one. `formatMoney`
 * takes the minor unit (an order's amounts), `formatPrice` the major unit (a ticket type's price,
 * as the record holds it). The currency is always the host's, from the data: never the app's.
 */
export {
  currencyDigits,
  formatMajor as formatPrice,
  formatMinor as formatMoney,
  viewerTimeZone,
} from "@composable-os/client";

/**
 * When an event starts (or ends, with `at: "endsAt"`), as a buyer or holder reads it: the day and
 * time in the event's own zone (ADR 0460), never the device's, so a camp in Bangkok reads as
 * Bangkok's time on a phone in Sydney (`1 Mar 2027, 9:00 am`). When the event's zone is not the
 * viewer's, the zone is said (`… (Bangkok time)`). Display only.
 */
export function eventTime(
  event: { startsAt: string | null; endsAt?: string | null; timeZone: string | null },
  options: { at?: "startsAt" | "endsAt"; viewer?: string; locale?: string } = {},
): string {
  const iso = options.at === "endsAt" ? (event.endsAt ?? null) : event.startsAt;
  const viewer = options.viewer ?? viewerTimeZone();
  const zone = event.timeZone ?? viewer;
  const text = formatDayTime(iso, { zone, locale: options.locale });
  if (!iso || !text) return "";
  if (zone === viewer || sameWallClock(iso, zone, viewer)) return text;
  const city = zone.split("/").pop()?.replace(/_/g, " ") ?? zone;
  return `${text} (${city} time)`;
}

/** The day an event starts on in its own zone (`2027-03-01`), for grouping or a calendar. */
export function eventDay(event: { startsAt: string | null; timeZone: string | null }): string {
  return dateIn(event.startsAt, event.timeZone);
}

/** The currency an event's prices are in, as the host gave it with its ticket types. */
export function eventCurrency(event: EventOnSale): string | null {
  return event.ticketTypes.find((type) => type.currency)?.currency ?? null;
}

/** An amount typed with thousands in groups of three: 1,250 or 12,345,678.50. */
const THOUSANDS = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

/**
 * An amount a buyer typed (`120`, `120.50`, `1,250`) in the minor unit of `currency`, or null when it is
 * not one. The host decides whether it may be charged (at least the set minimum, at most the
 * balance).
 */
export function minorFromInput(text: string, currency: string | null = null): number | null {
  const typed = text.trim();
  // Commas in groups of three are thousands ("1,250" is 1250, never 1.25); one comma that is not
  // such a group is a decimal comma ("12,50"). The forms pack reads a typed number the same way.
  const value = Number(THOUSANDS.test(typed) ? typed.replaceAll(",", "") : typed.replace(",", "."));
  return Number.isFinite(value) && value > 0
    ? Math.round(value * 10 ** currencyDigits(currency))
    : null;
}

/** What the picker shows of a ticket type's places: "Sold out", "Only 3 left", or nothing. */
export function availabilityLabel(availability: TicketTypeOnSale["availability"]): string | null {
  if (availability.status === "sold_out") return "Sold out";
  if (availability.status === "low" && typeof availability.available === "number") {
    return `Only ${availability.available} left`;
  }
  return null;
}

const TICKET_STATE_LABELS: Readonly<Record<string, string>> = {
  valid: "Valid",
  used: "Used",
  void: "Cancelled",
};

/** A ticket's state as its holder reads it (a void ticket is "Cancelled"). Display only. */
export function ticketStateLabel(state: string | null): string | null {
  return state === null ? null : (TICKET_STATE_LABELS[state] ?? state);
}

/** Quantities chosen, by ticket type id. */
export type Quantities = Readonly<Record<string, number>>;

/** The lines `orderStart` takes, from what was chosen. */
export function pickerLines(quantities: Quantities): { ticketTypeId: string; quantity: number }[] {
  return Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));
}

/**
 * A preview of the order, in the minor unit, from the prices the host published: what to show
 * while choosing. The host prices the order when it starts; show its total after that.
 */
export function estimate(
  event: EventOnSale,
  quantities: Quantities,
): { full: number; deposit: number | null; currency: string | null } {
  const currency = eventCurrency(event);
  const scale = 10 ** currencyDigits(currency);
  let full = 0;
  let deposit = 0;
  let everyLineOffersDeposit = true;
  for (const type of event.ticketTypes) {
    const quantity = quantities[type.id] ?? 0;
    if (quantity <= 0) continue;
    full += Math.round((type.price ?? 0) * scale) * quantity;
    if (type.deposit === null || type.balanceDue === null) everyLineOffersDeposit = false;
    else deposit += Math.round(type.deposit * scale) * quantity;
  }
  return { full, deposit: full > 0 && everyLineOffersDeposit ? deposit : null, currency };
}

/** The most the picker offers of one type: its declared most per order, or 10 as the host does. */
export function pickerMax(type: TicketTypeOnSale): number {
  if (type.availability.status === "sold_out") return 0;
  return type.maxPerOrder ?? 10;
}

/** What the confirmation page says about an order, from its real state. */
export function orderStatus(order: BuyerOrder): {
  kind: "waiting" | "paid" | "part_paid" | "closed";
  title: string;
  /** True while the page should keep asking: the provider's word has not arrived yet. */
  waiting: boolean;
} {
  switch (order.state) {
    case "pending":
      return { kind: "waiting", title: "Waiting for your payment to be confirmed", waiting: true };
    case "paid":
      return {
        kind: "paid",
        title: "Paid. Your tickets are on their way by email.",
        waiting: false,
      };
    case "part_paid":
      return {
        kind: "part_paid",
        title: "Deposit paid. Your tickets are on their way by email.",
        waiting: false,
      };
    default:
      return {
        kind: "closed",
        title: `This order is ${order.state.replace("_", " ")}.`,
        waiting: false,
      };
  }
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The app's `useQuery`, as far as these hooks use it. */
export type UseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  /** Asked again every this many ms while it returns a number (TanStack's refetchInterval). */
  refetchInterval?:
    | ((query: { state: { data: T | undefined } }) => number | false)
    | number
    | false;
  enabled?: boolean;
}) => {
  data: T | undefined;
  isPending: boolean;
  error: unknown;
  refetch?: () => Promise<unknown>;
};

/** The app's `useMutation`, as far as these hooks use it. */
export type UseMutation = <I, O>(options: {
  mutationKey: readonly unknown[];
  mutationFn: (input: I) => Promise<O>;
  gcTime?: number;
}) => {
  mutate(input: I): void;
  mutateAsync(input: I): Promise<O>;
  data: O | undefined;
  isPending: boolean;
  error: unknown;
  /** Forgets the call: its variables and its answer (TanStack Query's `reset`). */
  reset?: () => void;
};

/** The app's `useState`. */
export type UseState = <T>(initial: T) => [T, (next: T | ((previous: T) => T)) => void];

/** How often the confirmation page asks again while an order is pending. */
export const WAITING_POLL_MS = 2000;

/**
 * The operations each hook calls (ADR 0453). A client gets the hooks whose operations it holds:
 * the door role's client gets `useCheckIn`, `useUndoCheckIn` and `useTicketPicker`, a customer's
 * client the buying hooks, the staff client all of them.
 */
export const TICKETING_HOOKS_CALL = {
  useEventsOnSale: ["x.ticketing.eventsOnSale"],
  useTicketPicker: [],
  useStartOrder: ["x.ticketing.orderStart"],
  useTicketQuote: ["order.quote"],
  useCheckout: ["order.checkout"],
  useOrder: ["order.view", "order.get"],
  useMyTickets: ["x.ticketing.myTickets"],
  // Booking an event by name (stage 183): who may be booked for, each one's price, and the total.
  useFamily: ["me.family"],
  usePriceFor: ["order.prices"],
  usePlacesQuote: ["order.quote"],
  useComing: ["order.people"],
  useGuestLink: ["order.guestLink"],
  usePullOut: ["order.pullOutQuote", "order.pullOut"],
  useTellMe: ["x.ticketing.tellMe"],
  useGiveBirthDate: ["me.birthDate.set"],
  ...SIGNING_HOOKS_CALL,
  // Staff: one event's list, a line to everyone going, and calling it off.
  useWhoIsComing: ["x.ticketing.whoIsComing"],
  useMessageEveryone: ["x.ticketing.messageEveryone"],
  useCallOff: ["x.ticketing.callOff"],
  useCheckIn: ["x.ticketing.checkIn"],
  useUndoCheckIn: ["x.ticketing.undoCheckIn"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const ticketing = createTicketingHooks({ useQuery, useMutation, useState }, api)`. `api` is any
 * generated client: the customer's, a pack role's (`roles/ticketing.door.ts`) or the staff one.
 * The hooks it cannot back are not there, and calling one does not compile.
 */
export function createTicketingHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation; useState: UseState },
  client: C,
) {
  return packHooks(client, TICKETING_HOOKS_CALL, (api: TicketingClient) =>
    allTicketingHooks(react, api),
  );
}

function allTicketingHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation; useState: UseState },
  api: TicketingClient,
) {
  const { useQuery, useMutation, useState } = react;
  const TICKET = "ticketing.ticket";
  return {
    /** The events on sale (or one), with their ticket types and places. */
    useEventsOnSale(input: In<"x.ticketing.eventsOnSale"> = {}) {
      return useQuery(api.query("x.ticketing.eventsOnSale", input));
    },
    /** Quantities for one event's ticket types, the lines to start with and the preview. */
    useTicketPicker(event: EventOnSale | undefined) {
      const [quantities, setQuantities] = useState<Quantities>({});
      const set = (ticketTypeId: string, quantity: number) => {
        const type = event?.ticketTypes.find((t) => t.id === ticketTypeId);
        const max = type ? pickerMax(type) : 0;
        setQuantities((previous) => ({
          ...previous,
          [ticketTypeId]: Math.max(0, Math.min(Math.trunc(quantity), max)),
        }));
      };
      const lines = pickerLines(quantities);
      return {
        quantities,
        set,
        lines,
        estimate: event ? estimate(event, quantities) : { full: 0, deposit: null, currency: null },
        empty: lines.length === 0,
        max: pickerMax,
        clear: () => setQuantities({}),
      };
    },
    /** Starts the order through the host, which prices it and holds the places. */
    useStartOrder() {
      // A visitor's agreements (a name typed, a signature, health answers) go in this call:
      // not kept in the app's cache once it is over (stage 44, issue #292).
      return useMutation({ ...api.mutation("x.ticketing.orderStart"), gcTime: 0 });
    },
    /** What the tickets chosen come to, with an offer or a code: the host's price of them. */
    useTicketQuote(lines: ReturnType<typeof pickerLines>, code: string | null, enabled = true) {
      return useQuery({
        ...api.query("order.quote", {
          lines: lines.map((line) => ({
            object: "ticketing.tickettype",
            id: line.ticketTypeId,
            quantity: line.quantity,
          })),
          ...(code ? { code } : {}),
        }),
        enabled: enabled && lines.length > 0,
      });
    },
    /** Opens the payment provider's page for an order (the first payment, or a balance). */
    useCheckout() {
      return useMutation(api.mutation("order.checkout"));
    },
    /** One order as its buyer sees it, asked again while it is waiting for the provider. */
    useOrder(order: { id: string; token?: string | null } | null) {
      const options = order
        ? order.token
          ? api.query("order.view", { id: order.id, token: order.token })
          : api.query("order.get", { id: order.id })
        : { queryKey: ["order.none"], queryFn: async () => undefined as never };
      return useQuery<BuyerOrder>({
        ...options,
        enabled: order !== null,
        refetchInterval: (query) =>
          query.state.data && orderStatus(query.state.data).waiting ? WAITING_POLL_MS : false,
      });
    },
    /** The signed-in customer's own tickets. */
    useMyTickets(input: In<"x.ticketing.myTickets"> = {}) {
      return useQuery(api.query("x.ticketing.myTickets", input));
    },
    /** The signed-in person and the children they may book for. */
    useFamily(enabled = true) {
      return useQuery({ ...api.query("me.family", {}), enabled });
    },
    /** What a ticket costs one person: a child on a plan pays their own price. */
    usePriceFor(ticketTypeId: string, personId: string) {
      return useQuery(
        api.query("order.prices", {
          object: "ticketing.tickettype",
          ids: [ticketTypeId],
          personId,
        }),
      );
    },
    /** What the people chosen come to; null: nobody is, or it can't be booked. */
    usePlacesQuote(line: ({ object: string; id: string } & OrderLineExtras) | null) {
      return useQuery({
        ...api.query("order.quote", { lines: line ? [line] : [] }),
        enabled: line !== null,
      });
    },
    /** The places the signed-in person booked at an event. */
    useComing(eventId: string | null) {
      return useQuery({
        ...api.query("order.people", { of: { object: "ticketing.event", id: eventId ?? "" } }),
        enabled: eventId !== null,
      });
    },
    /** A guest's own link: emailed again, or given to pass on. */
    useGuestLink() {
      return useMutation({ ...api.mutation("order.guestLink"), gcTime: 0 });
    },
    /** What giving a ticket up gives back, asked at that moment, and giving it up for that. */
    usePullOut() {
      const pullOut = useMutation(api.mutation("order.pullOut"));
      return {
        quote: (ticketId: string): Promise<PlaceQuote> =>
          api.query("order.pullOutQuote", { object: TICKET, id: ticketId }).queryFn(),
        pullOut: (ticketId: string, shown: PlaceQuote) =>
          pullOut.mutateAsync({
            object: TICKET,
            id: ticketId,
            expect: { gives: shown.gives ?? "nothing", amount: shown.amount },
          }),
      };
    },
    /** Ask to be told once when a ticket can be had, or stop. */
    useTellMe() {
      return useMutation(api.mutation("x.ticketing.tellMe"));
    },
    /** The buyer's date of birth, or a child's, where the host asked for it. */
    useGiveBirthDate() {
      return useMutation({ ...api.mutation("me.birthDate.set"), gcTime: 0 });
    },
    /** A parent signs first (ADR 2232). */
    ...signingHooks(react, api),
    /** Staff: everybody going to one event, by name. */
    useWhoIsComing(eventId: string) {
      return useQuery(api.query("x.ticketing.whoIsComing", { eventId }));
    },
    /** Staff: one line to everyone going. */
    useMessageEveryone() {
      return useMutation(api.mutation("x.ticketing.messageEveryone"));
    },
    /** Staff: call an event off. */
    useCallOff() {
      return useMutation(api.mutation("x.ticketing.callOff"));
    },
    /** Checks a ticket in by its code (staff, or a door account). */
    useCheckIn() {
      return useMutation(api.mutation("x.ticketing.checkIn"));
    },
    /** Undoes a check-in made by mistake. */
    useUndoCheckIn() {
      return useMutation(api.mutation("x.ticketing.undoCheckIn"));
    },
  };
}

/** Every hook of this entry, as a client of all its operations gets them. A block takes the ones it calls: `Pick<TicketingHooks, "useCheckIn">`. */
export type TicketingHooks = ReturnType<typeof allTicketingHooks>;
