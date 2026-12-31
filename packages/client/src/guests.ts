// Bringing a guest, for a client app (stage 181, ADRs 2410 to 2413): the headless entry of
// `web-guests` and `native-guests`. It holds no rules: who may bring somebody, what it costs, how
// often a person has come and whose place goes with whose are the host's answers. A guest's name,
// mobile and email are sent once and never kept in the app's cache.
import { accountErrorWords } from "./account.ts";
import { formatDay, formatDayTime, formatMinor } from "./display.ts";
import { ApiError } from "./errors.ts";
import type { ClientHolding, PackClient, UseMutation, UseQuery } from "./hooks.ts";
import { packHooks } from "./hooks.ts";

/** What somebody is brought to: a class or a room booked, by its record, or a visit on a day. */
export type GuestTarget = { object: string; id: string } | { day: string };

/** What a guest costs whoever brings them. */
export interface GuestCost {
  pay: "free" | "pass" | "price" | "none" | "room";
  /** In the currency's minor units, for `price`. */
  amount: number | null;
  currency: string | null;
  /** The free ones left once this one is used. */
  free: { left: number; of: number; per: "month" | "year" } | null;
  /** The pass that pays, and what is left on it; null: no limit. */
  pass: { title: string; left: number | null } | null;
}

/** Somebody who is coming with them. */
export interface ComingGuest {
  id: string;
  name: string;
  /** The class or the room; null for a visit. */
  title: string | null;
  startsAt: string;
  allDay: boolean;
  timezone: string;
  location: string;
  record: { object: string; id: string } | null;
  /** They have said they are coming. */
  ready: boolean;
  /** Their link was emailed; if not, it is the member's to pass on. */
  emailed: boolean;
}

export interface GuestChoice {
  to: { object: string; id: string };
  title: string;
  startsAt: string;
  timezone: string;
}

export interface MyGuests {
  on: boolean;
  /** A guest may come with nothing booked. */
  visits: boolean;
  memberThere: boolean;
  youngest: number | null;
  free: { plan: string; left: number; of: number; per: "month" | "year"; again: string }[];
  /** What they have booked that somebody could be brought to, soonest first. */
  to: GuestChoice[];
  coming: ComingGuest[];
  before: { visitId: string; name: string }[];
}

/** How the guest gets their page: emailed to them, or an address to pass on. */
export interface GuestLink {
  sent: "email" | "member" | "none";
  url: string | null;
}

export interface GuestCheck {
  title: string;
  startsAt: string;
  allDay: boolean;
  timezone: string;
  /** Their own place is booked with it. */
  bookBoth: boolean;
  cost: GuestCost;
}

/** Somebody new, or one brought before, by that visit. */
export type GuestGiven =
  | { visitId: string }
  | { firstName: string; lastName?: string; mobile?: string; email?: string };

export interface GuestBrought {
  id: string;
  name: string;
  title: string;
  startsAt: string;
  bookedBoth: boolean;
  cost: GuestCost;
  link: GuestLink;
}

/** The operations the guest hooks call, as the generated client types them. */
export type GuestsOperations = {
  "me.guests": { kind: "query"; input: Record<string, never>; output: MyGuests };
  "me.guests.check": {
    kind: "query";
    input: { to: GuestTarget; guest?: { visitId: string } };
    output: GuestCheck;
  };
  "me.guests.bring": {
    kind: "mutation";
    input: {
      to: GuestTarget;
      guest: GuestGiven;
      expect: { pay: GuestCost["pay"]; amount: number | null };
    };
    output: GuestBrought;
  };
  "me.guests.cancel": { kind: "mutation"; input: { id: string }; output: { id: string } };
  "me.guests.link": { kind: "mutation"; input: { id: string }; output: GuestLink };
};

// --- Words (display only) ------------------------------------------------------------------------

const plainDay = (date: string) =>
  formatDay(`${date}T12:00:00.000Z`, { zone: "UTC", weekday: "short", year: false });

/** "Tue 9 Mar, 5:30 pm"; a visit has its day alone. */
export const guestWhen = (at: { startsAt: string; timezone: string; allDay?: boolean }): string =>
  at.allDay
    ? formatDay(at.startsAt, { zone: at.timezone, weekday: "short", year: false })
    : formatDayTime(at.startsAt, { zone: at.timezone, weekday: "short", year: false });

/** What the free ones are: "1 of 4 free visits left this month". */
export const guestFreeLine = (free: { left: number; of: number; per: "month" | "year" }): string =>
  `${free.left} of ${free.of} free ${free.of === 1 ? "visit" : "visits"} left this ${free.per}`;

/** "Start again on Thu 1 Apr". */
export const guestFreeAgain = (again: string): string => `Start again on ${plainDay(again)}`;

/** What a guest costs, before they are booked. */
export function guestCostLine(cost: GuestCost): string {
  switch (cost.pay) {
    case "free":
      return cost.free ? `Free. After this, ${guestFreeLine(cost.free)}.` : "Free";
    case "pass":
      return cost.pass ? `Uses a visit from ${cost.pass.title}.` : "Uses a visit from your pass.";
    case "price":
      return cost.amount !== null && cost.currency
        ? `${formatMinor(cost.amount, cost.currency)}, charged to you once they've come.`
        : "There is a price, charged to you once they've come.";
    case "room":
      return "Nothing more to pay. The room is for everyone it's booked for.";
    default:
      return "Free";
  }
}

/** Who may come, said under the form. Empty when there is nothing to say. */
export function guestRules(mine: Pick<MyGuests, "memberThere" | "youngest">): string {
  return [
    mine.memberThere ? "You need to check in first, and they leave when you do." : "",
    mine.youngest ? `Guests are ${mine.youngest} and over.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** How a guest who is coming stands: what is left for them to do, and whose turn it is. */
export function guestStands(guest: ComingGuest): string {
  if (guest.ready) return "Ready to come";
  return guest.emailed ? "We've sent them a link to sign" : "Send them their link to sign";
}

/** What happened, once they are booked. */
export function guestBroughtLine(done: GuestBrought): string {
  const both = done.bookedBoth ? "You're both booked." : `${done.name} is booked.`;
  if (done.link.sent === "email") {
    return `${both} We've emailed ${done.name} a link to sign before you come.`;
  }
  if (done.link.url)
    return `${both} Send ${done.name} this link, so they can sign before you come.`;
  return `${both} ${done.name} gives their details at the desk.`;
}

/** What goes with the link when it is passed on. */
export const guestInvite = (done: { name: string; url: string }): string =>
  `Hi ${done.name}, you're coming with me. Fill this in before we go: ${done.url}`;

/** Why it was refused, in the host's words where it says what is wrong. */
export function guestErrorWords(error: unknown): string {
  const said =
    error instanceof ApiError &&
    ["invalid_input", "conflict", "limit_reached", "rate_limited", "forbidden"].includes(
      error.code,
    );
  return said && error.message ? error.message : accountErrorWords(error);
}

/** The next days a visit can be on, today first, as the phone's own calendar has them. */
export function guestDays(now: Date = new Date(), count = 7): { day: string; label: string }[] {
  return Array.from({ length: count }, (_, i) => {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()]
      .map((n) => String(n).padStart(2, "0"))
      .join("-");
    return { day, label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : plainDay(day) };
  });
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). */
export const GUESTS_HOOKS_CALL = {
  useGuests: ["me.guests"],
  useGuestCheck: ["me.guests.check"],
  useBringGuest: ["me.guests.bring"],
  useCancelGuest: ["me.guests.cancel"],
  useGuestLink: ["me.guests.link"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const guests = createGuestsHooks({ useQuery, useMutation }, api)`, with the customer's generated
 * client. The hooks it cannot back are not there.
 */
export function createGuestsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, GUESTS_HOOKS_CALL, (api: PackClient<GuestsOperations>) =>
    allGuestsHooks(react, api),
  );
}

function allGuestsHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<GuestsOperations>,
) {
  return {
    /** Whether they may bring somebody, who is coming, and the free ones left. */
    useGuests() {
      return useQuery(api.query("me.guests", {}));
    },
    /** What it costs, or why not. `null` asks nothing yet. */
    useGuestCheck(input: { to: GuestTarget; guest?: { visitId: string } } | null) {
      return useQuery({
        ...api.query("me.guests.check", input ?? { to: { day: "" } }),
        enabled: input !== null,
      });
    },
    /** Who was typed is not kept in the app's cache. */
    useBringGuest() {
      return useMutation({ ...api.mutation("me.guests.bring"), gcTime: 0 });
    },
    useCancelGuest() {
      return useMutation(api.mutation("me.guests.cancel"));
    },
    useGuestLink() {
      return useMutation({ ...api.mutation("me.guests.link"), gcTime: 0 });
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls. */
export type GuestsHooks = ReturnType<typeof allGuestsHooks>;

// --- The form, the same on the web and the phone -------------------------------------------------

type UseState = <S>(initial: S | (() => S)) => [S, (next: S | ((was: S) => S)) => void];

interface Typed {
  firstName: string;
  lastName: string;
  mobile: string;
  email: string;
}
const NOBODY: Typed = { firstName: "", lastName: "", mobile: "", email: "" };

/**
 * Bringing somebody, step by step: what to (`fixed` when it was opened from a class or a room), who,
 * what it costs, and what to do next. The host is asked again with every choice.
 */
export function useBringing(
  { useState }: { useState: UseState },
  guests: Pick<GuestsHooks, "useGuests" | "useGuestCheck" | "useBringGuest">,
  fixed: GuestTarget | null,
  onBooked?: () => void,
) {
  const mine = guests.useGuests();
  const [picked, setPicked] = useState<GuestTarget | null>(null);
  const [before, setBefore] = useState<string | null>(null);
  const [typed, setTyped] = useState<Typed>(NOBODY);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<GuestBrought | null>(null);
  const bring = guests.useBringGuest();
  const to = fixed ?? picked;
  const check = guests.useGuestCheck(
    to && !done ? { to, ...(before ? { guest: { visitId: before } } : {}) } : null,
  );

  /** What is missing, or null once it can be sent. */
  const missing = (): string | null => {
    if (!to) return "Choose what you're bringing them to.";
    if (before) return null;
    if (!typed.firstName.trim()) return "Add their first name.";
    if (!typed.mobile.trim() && !typed.email.trim()) return "Add their mobile or their email.";
    return null;
  };

  async function book() {
    const said = missing();
    if (said || !to || !check.data) {
      setProblem(said);
      return;
    }
    setProblem(null);
    const { firstName, lastName, mobile, email } = typed;
    try {
      const booked = await bring.mutateAsync({
        to,
        guest: before
          ? { visitId: before }
          : {
              firstName: firstName.trim(),
              ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
              ...(mobile.trim() ? { mobile: mobile.trim() } : {}),
              ...(email.trim() ? { email: email.trim() } : {}),
            },
        expect: { pay: check.data.cost.pay, amount: check.data.cost.amount },
      });
      setDone(booked);
      mine.refetch?.();
      onBooked?.();
    } catch (error) {
      setProblem(guestErrorWords(error));
      // What it costs may have changed meanwhile: shown before they press again.
      check.refetch?.();
    }
  }

  return {
    mine,
    to,
    fixed: fixed !== null,
    pick: (next: GuestTarget) => {
      setPicked(next);
      setProblem(null);
    },
    /** Somebody brought before, by that visit; null: somebody new. */
    before,
    pickBefore: (visitId: string | null) => {
      setBefore(visitId);
      setProblem(null);
    },
    typed,
    type: (change: Partial<Typed>) => setTyped((was) => ({ ...was, ...change })),
    check: to ? (check.data ?? null) : null,
    /** Why they can't, from the host's check or from the press. */
    problem: problem ?? (to && check.error ? guestErrorWords(check.error) : null),
    /** The host said no to what is chosen, so there is nothing to press. */
    refused: Boolean(to && check.error),
    busy: bring.isPending,
    book,
    done,
  };
}

export type Bringing = ReturnType<typeof useBringing>;
