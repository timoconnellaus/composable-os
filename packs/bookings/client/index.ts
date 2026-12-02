// The Bookings pack's headless entry (stage 31a step 3; ADR 0418): functions and hooks over the
// typed client, no markup. A client app imports it as `@composable-os/pack-bookings/client` and
// hands it its generated client; the bookings blocks (web and native) render what it returns.
// Web and native share this logic, not their screens.
//
// As every pack's entry: the operations are typed from the pack's own tool schemas, it takes the
// client and the app's `useQuery` and `useMutation` as arguments (no React or TanStack import),
// and it holds no rules. When booking opens, whether a cancel is late, whether a class type is
// booked by the gym, the places left and what a booking spends are the host's: a block shows the
// host's answer (`book`'s and `cancel`'s), never works one out.
import {
  type ClientHolding,
  formatClock,
  formatClockRange,
  formatDay,
  type GlossaryOperations,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
  wordsHook,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import en from "../messages/en.ts";
import type {
  book,
  bookFor,
  buy,
  cancel,
  cancelClass,
  cancelFor,
  classGet,
  classList,
  day,
  family,
  findPeople,
  leaveWaitlist,
  markAll,
  markAttended,
  markNoShow,
  mine,
  move,
  returnUse,
  roster,
  timetable,
  undoAttended,
} from "../tools.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The operations this entry calls, as the generated client types them. */
export type BookingsOperations = {
  "x.bookings.timetable": { kind: "query" } & Io<typeof timetable>;
  "x.bookings.classGet": { kind: "query" } & Io<typeof classGet>;
  "x.bookings.mine": { kind: "query" } & Io<typeof mine>;
  // Kept for the API contract; the blocks read the host's own family (ADR 0540, as amended).
  "x.bookings.family": { kind: "query" } & Io<typeof family>;
  "me.family": {
    kind: "query";
    input: Record<string, never>;
    output: {
      self: { personId: string; name: string };
      dependants: { personId: string; name: string }[];
      guardians: { personId: string; name: string }[];
    };
  };
  "x.bookings.book": { kind: "mutation" } & Io<typeof book>;
  "x.bookings.cancel": { kind: "mutation" } & Io<typeof cancel>;
  "x.bookings.leaveWaitlist": { kind: "mutation" } & Io<typeof leaveWaitlist>;
  "x.bookings.day": { kind: "query" } & Io<typeof day>;
  "x.bookings.classList": { kind: "query" } & Io<typeof classList>;
  "x.bookings.bookFor": { kind: "mutation" } & Io<typeof bookFor>;
  "x.bookings.cancelFor": { kind: "mutation" } & Io<typeof cancelFor>;
  "x.bookings.returnUse": { kind: "mutation" } & Io<typeof returnUse>;
  "x.bookings.findPeople": { kind: "query" } & Io<typeof findPeople>;
  // What one person holds, beside their name when staff book them in (the host's own read, as a
  // coach has under Members: each pass or membership, the uses left and of how many; no price).
  "person.basics": {
    kind: "query";
    input: { id: string };
    output: {
      id: string;
      name: string | null;
      holds: {
        id: string;
        kind: string;
        title: string | null;
        left: number | null;
        uses: number | null;
        per: "total" | "week" | "month" | null;
      }[];
    };
  };
  // A drop-in (ADR 0560): the booking held with its order, then the provider's page (web only).
  "x.bookings.buy": { kind: "mutation" } & Io<typeof buy>;
  "order.checkout": {
    kind: "mutation";
    input: { id: string; token?: string; returnUrl: string };
    output: { url: string };
  };
  "x.bookings.roster": { kind: "query" } & Io<typeof roster>;
  "x.bookings.markAttended": { kind: "mutation" } & Io<typeof markAttended>;
  "x.bookings.undoAttended": { kind: "mutation" } & Io<typeof undoAttended>;
  "x.bookings.markNoShow": { kind: "mutation" } & Io<typeof markNoShow>;
  "x.bookings.markAll": { kind: "mutation" } & Io<typeof markAll>;
  "x.bookings.move": { kind: "mutation" } & Io<typeof move>;
  "x.bookings.cancelClass": { kind: "mutation" } & Io<typeof cancelClass>;
} & GlossaryOperations;

type Name = keyof BookingsOperations & string;
type In<N extends Name> = BookingsOperations[N]["input"];
type Out<N extends Name> = BookingsOperations[N]["output"];

export type Timetable = Out<"x.bookings.timetable">;
export type TimetableClass = Timetable["classes"][number];
export type MyBookings = Out<"x.bookings.mine">;
export type MyBooking = MyBookings["bookings"][number];
export type Family = Out<"x.bookings.family">;
export type FamilyPerson = Family["people"][number];
export type BookResult = Out<"x.bookings.book">;
export type CancelResult = Out<"x.bookings.cancel">;
export type DayView = Out<"x.bookings.day">;
export type ClassListView = Out<"x.bookings.classList">;
export type RosterView = Out<"x.bookings.roster">;
export type MarkResult = Out<"x.bookings.markAttended">;
export type BookForResult = Out<"x.bookings.bookFor">;
export type BuyResult = Out<"x.bookings.buy">;
export type FoundPeople = Out<"x.bookings.findPeople">;
export type StaffClass = DayView["classes"][number];
export type RosterBooking = RosterView["bookings"][number];
export type Holding = Out<"person.basics">["holds"][number];

/** The client of every operation this entry calls (ADR 0453). */
export type BookingsClient = PackClient<BookingsOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

/**
 * Today's date in a zone and the viewer's own zone, as every screen reads them
 * (`@composable-os/client`, issue #577).
 */
export { todayIn, viewerTimeZone } from "@composable-os/client";

/** A class's start and end in its own zone ("Tue 3 Mar, 6:00 am–7:00 am"), for display. */
export function classTime(
  klass: { startsAt: string | null; endsAt: string | null; timeZone: string | null },
  locale?: string,
): string {
  if (!klass.startsAt) return "";
  const zone = klass.timeZone;
  const day = formatDay(klass.startsAt, { zone, weekday: "short", year: false, locale });
  return `${day}, ${formatClockRange(klass.startsAt, klass.endsAt, zone)}`;
}

/** What a class's places say ("5 places left", "Full"), from the host's numbers. */
export function placesLabel(places: TimetableClass["places"]): string {
  if (places.status === "sold_out") return "Full";
  if (places.available === undefined || places.available === null) return "Places available";
  return places.available === 1 ? "1 place left" : `${places.available} places left`;
}

/** The message to show for a refusal the host gave (with when booking opens, if it said). */
export function refusalMessage(
  result: { message: string; opensAt: string | null; reason: string },
  zone: string | null,
  locale?: string,
): string {
  if (result.reason === "not_open" && result.opensAt) {
    const day = formatDay(result.opensAt, { zone, weekday: "short", year: false, locale });
    return `Booking opens ${day}, ${formatClock(result.opensAt, zone)}.`;
  }
  return result.message;
}

/** Where a class is in the day, by this device's clock: on now, still to come, or over. */
export type ClassPhase = "now" | "next" | "earlier";

/**
 * Whether a class is on now, still to come or over (display only: how a day's list is grouped).
 * A class with no end is on for an hour.
 */
export function classPhase(
  klass: { startsAt: string | null; endsAt: string | null },
  now: number = Date.now(),
): ClassPhase {
  const start = klass.startsAt ? Date.parse(klass.startsAt) : Number.NaN;
  if (Number.isNaN(start)) return "earlier";
  const end = klass.endsAt ? Date.parse(klass.endsAt) : start + 3_600_000;
  return now < start ? "next" : now < end ? "now" : "earlier";
}

/** A day's classes in the three parts a coach reads them in: on now, next, and earlier today. */
export function groupClasses<C extends { startsAt: string | null; endsAt: string | null }>(
  classes: readonly C[],
  now: number = Date.now(),
): Record<ClassPhase, C[]> {
  const groups: Record<ClassPhase, C[]> = { now: [], next: [], earlier: [] };
  for (const klass of classes) groups[classPhase(klass, now)].push(klass);
  return groups;
}

/**
 * The roll of a class from its bookings (display only): who is coming (booked, here, or marked
 * as not come), in the order they booked, and the waitlist in the order they joined. Cancelled
 * and moved bookings are not on a roll.
 */
export function rollOf<B extends { state: string | null }>(
  bookings: readonly B[],
): { coming: B[]; waiting: B[]; here: number } {
  const coming = bookings.filter(
    (b) => b.state === "booked" || b.state === "attended" || b.state === "no_show",
  );
  return {
    coming,
    waiting: bookings.filter((b) => b.state === "waiting"),
    here: coming.filter((b) => b.state === "attended").length,
  };
}

/**
 * The holding a person would most likely book with (display only: what is shown beside their
 * name): one with uses left first, an unlimited one before a counted one. Undefined when they
 * hold nothing. What a booking spends is the host's.
 */
export function mainHolding<H extends { left: number | null }>(holds: readonly H[]): H | undefined {
  return holds.find((h) => h.left === null) ?? holds.find((h) => (h.left ?? 0) > 0) ?? holds[0];
}

/** How full a class is, as the host counted it (display only: which words say it). */
export type ClassFill =
  | { kind: "limited"; booked: number; places: number }
  | { kind: "open"; booked: number };

/** "12 of 16" where places are limited, else how many are booked. The numbers are the host's. */
export function classFill(klass: { booked: number; places: number | null }): ClassFill {
  return klass.places === null
    ? { kind: "open", booked: klass.booked }
    : { kind: "limited", booked: klass.booked, places: klass.places };
}

/**
 * What to say someone holds, beside their name (display only): nothing; unlimited; or the uses
 * left of how many, this week, this month or in all (`left` alone when the host gave no total).
 * `empty` marks a holding with nothing left now; `more` is how many other things they hold.
 */
export type HoldingCount =
  | { kind: "none" }
  | { kind: "unlimited"; more: number }
  | {
      kind: "week" | "month" | "total" | "left";
      left: number;
      uses: number;
      more: number;
      empty: boolean;
    };

export function holdingCount(
  holds: readonly Pick<Holding, "left" | "uses" | "per">[],
): HoldingCount {
  const main = mainHolding(holds);
  if (!main) return { kind: "none" };
  const more = holds.length - 1;
  if (main.left === null) return { kind: "unlimited", more };
  const kind =
    main.uses === null
      ? "left"
      : main.per === "week"
        ? "week"
        : main.per === "month"
          ? "month"
          : "total";
  return { kind, left: main.left, uses: main.uses ?? main.left, more, empty: main.left === 0 };
}

/** An amount the host gave in the minor unit, as a buyer reads it: `$25.00`. Display only. */
export { formatMinor as formatAmount } from "@composable-os/client";

/** The member's live booking of a class, if any (to show Cancel instead of Book). */
export function bookingFor(
  classId: string,
  bookings: readonly MyBooking[] | undefined,
): MyBooking | undefined {
  return bookings?.find((b) => b.classId === classId && b.state === "booked");
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/**
 * The operations each hook calls (ADR 0453). A customer's client gets the member's hooks (the
 * timetable, book, cancel, mine), the public's only the timetable and a class, the staff client
 * all of them.
 */
export const BOOKINGS_HOOKS_CALL = {
  useTimetable: ["x.bookings.timetable"],
  useClass: ["x.bookings.classGet"],
  useMyBookings: ["x.bookings.mine"],
  useFamily: ["me.family"],
  useBook: ["x.bookings.book"],
  useCancel: ["x.bookings.cancel"],
  useLeaveWaitlist: ["x.bookings.leaveWaitlist"],
  useDay: ["x.bookings.day"],
  useClassList: ["x.bookings.classList"],
  useBookFor: ["x.bookings.bookFor"],
  useCancelFor: ["x.bookings.cancelFor"],
  useReturnUse: ["x.bookings.returnUse"],
  useFindPeople: ["x.bookings.findPeople"],
  useHolds: ["person.basics"],
  // Paying for one class (a drop-in): a purchase, so web only (native blocks are noPurchase).
  useBuy: ["x.bookings.buy", "order.checkout"],
  useRoster: ["x.bookings.roster"],
  useMarkAttended: ["x.bookings.markAttended"],
  useUndoAttended: ["x.bookings.undoAttended"],
  useMarkNoShow: ["x.bookings.markNoShow"],
  useMarkAll: ["x.bookings.markAll"],
  useMove: ["x.bookings.move"],
  useCancelClass: ["x.bookings.cancelClass"],
  // The pack's words (stage 86 Part H): there for every client; the product's glossary is read
  // from `glossary.get` when the client holds it, else the neutral words are used.
  useWords: [],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const bookings = createBookingsHooks({ useQuery, useMutation }, api)`. `api` is any generated
 * client: the customer's or the staff one. The hooks it cannot back are not there.
 */
export function createBookingsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, BOOKINGS_HOOKS_CALL, (api: BookingsClient, holds) =>
    allBookingsHooks(react, api, holds),
  );
}

function allBookingsHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: BookingsClient,
  holds: (operation: keyof BookingsOperations & string) => boolean = () => false,
) {
  const { useQuery, useMutation } = react;
  return {
    /**
     * The pack's words in the product's glossary, the app's own words over them:
     * `const { t, errorText } = bookings.useWords(own)`, `own` from `../../messages/bookings.ts`.
     */
    useWords: wordsHook("bookings", en, useQuery, api, holds),
    /** The timetable between two times (default: the next 7 days). */
    useTimetable(input: In<"x.bookings.timetable"> = {}) {
      return useQuery(api.query("x.bookings.timetable", input));
    },
    /** One scheduled class. */
    useClass(input: In<"x.bookings.classGet">) {
      return useQuery(api.query("x.bookings.classGet", input));
    },
    /** The signed-in member's own bookings, or (with personId) a child's linked to them. */
    useMyBookings(input: In<"x.bookings.mine"> = {}) {
      return useQuery(api.query("x.bookings.mine", input));
    },
    /**
     * Who the member may book for: themselves and the children staff linked to them, read from
     * the host's own family (`me.family`, stage 48) in the `family` tool's shape.
     */
    useFamily() {
      const read = api.query("me.family", {});
      return useQuery({
        // Its own key under me.family's: a write that makes me.family stale refreshes it too.
        queryKey: [...read.queryKey, "bookings"],
        queryFn: async (): Promise<Family> => {
          const found = await read.queryFn();
          return {
            people: [
              { ...found.self, self: true },
              ...found.dependants.map((d) => ({ ...d, self: false })),
            ],
          };
        },
      });
    },
    /** Books the member into a class; the host answers booked, waiting (full) or why not. */
    useBook() {
      return useMutation(api.mutation("x.bookings.book"));
    },
    /** Cancels a booking: first the host's preview (in time or late), then with confirm. */
    useCancel() {
      return useMutation(api.mutation("x.bookings.cancel"));
    },
    /** Takes the member off a class's waitlist (a booking that is waiting). */
    useLeaveWaitlist() {
      return useMutation(api.mutation("x.bookings.leaveWaitlist"));
    },
    /** Staff: one local date's classes. */
    useDay(input: In<"x.bookings.day">) {
      return useQuery(api.query("x.bookings.day", input));
    },
    /** Staff: a class's list. */
    useClassList(input: In<"x.bookings.classList">) {
      return useQuery(api.query("x.bookings.classList", input));
    },
    /** Staff: book anyone, a walk-in included. */
    useBookFor() {
      return useMutation(api.mutation("x.bookings.bookFor"));
    },
    /** Staff: cancel a booking, in time or late by the host's clock. */
    useCancelFor() {
      return useMutation(api.mutation("x.bookings.cancelFor"));
    },
    /** A person on the staff: give a booking's use back after the late point (destructive). */
    useReturnUse() {
      return useMutation(api.mutation("x.bookings.returnUse"));
    },
    /**
     * Pay for one class (a drop-in, web only): `start` has the host hold the place and start the
     * order; `checkout` opens the provider's page for it.
     */
    useBuy() {
      return {
        // A visitor's agreements (a name typed, a signature, health answers) go in this call:
        // not kept in the app's cache once it is over (stage 44).
        start: useMutation({ ...api.mutation("x.bookings.buy"), gcTime: 0 }),
        checkout: useMutation(api.mutation("order.checkout")),
      };
    },
    /** Staff: People on file matching a name or email (at least two letters). */
    useFindPeople(input: In<"x.bookings.findPeople">) {
      return useQuery({
        ...api.query("x.bookings.findPeople", input),
        enabled: input.query.trim().length >= 2,
      });
    },
    /** Staff: what one person holds (each pass or membership, the uses left; never a price). */
    useHolds(input: In<"person.basics"> | null) {
      return useQuery({
        ...api.query("person.basics", input ?? { id: "" }),
        enabled: input !== null,
      });
    },
    /** A coach or staff: a class's list with names and marks (nothing of what anyone paid). */
    useRoster(input: In<"x.bookings.roster">) {
      return useQuery(api.query("x.bookings.roster", input));
    },
    /** A coach or staff: tick a name; the host says if someone ticked it first, and who. */
    useMarkAttended() {
      return useMutation(api.mutation("x.bookings.markAttended"));
    },
    /** A coach or staff: untick a name ticked by mistake. */
    useUndoAttended() {
      return useMutation(api.mutation("x.bookings.undoAttended"));
    },
    /** A coach or staff: mark a name as not come, once the class has started. */
    useMarkNoShow() {
      return useMutation(api.mutation("x.bookings.markNoShow"));
    },
    /** A coach or staff: tick everyone still booked on a class. */
    useMarkAll() {
      return useMutation(api.mutation("x.bookings.markAll"));
    },
    /** Staff: move a booking to another class with its use (refused whole when it cannot). */
    useMove() {
      return useMutation(api.mutation("x.bookings.move"));
    },
    /** A person on the staff: cancel a class and its bookings (an AI's call waits for one). */
    useCancelClass() {
      return useMutation(api.mutation("x.bookings.cancelClass"));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<BookingsHooks, "useBook">`. */
export type BookingsHooks = ReturnType<typeof allBookingsHooks>;

// The pack's words (stage 86 Part H): a block reads them as `translator(messages, { overrides })`
// (`@composable-os/client`), the app's own words over them from `../../messages/bookings.ts`.
export { default as messages } from "../messages/en.ts";
