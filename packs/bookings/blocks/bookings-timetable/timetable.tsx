// The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a
// Book or Cancel button on each. A parent the gym linked to a child picks who they are booking
// for (ADR 0540); the child's own membership or pass pays. A member with nothing to spend on a
// class may pay for it instead (a drop-in, when the app passes `payReturnUrl`; web only). Whether
// booking is open, whether the gym books a class, the places left, whether a cancel is in time
// and what it spends are the host's: this shows its answers.
//
// What must be agreed to first (stage 44: a waiver, a health form, a new version to agree to
// again) is the host's answer too: when "Book" or "Pay" is refused with it, the documents are shown
// inline in the class's row (the web-agree block's step), then it is tried again. A child's are
// agreed to by the parent booking for them; a member a parent agrees for is told so.
// A class for some ages says so (stage 144), and needs a date of birth: with none held, it is asked
// for here, once, and the booking goes on.
// A child who needs an adult with them (stage 167) is asked which one is coming, and what the
// business asks to be ticked is ticked, the same way.
// A class's row opens it (stage 154): its facts, the choice of the room or online, the waitlist of
// a full one, the reason a cancelled one was, and the link of one joined online once it is open.
// The days, the filter and what the list says when it is empty are the phone app's too
// (useClassFinder); what is filtered is the host's to answer, and is kept in this browser.
// A waiter's class says where they are in line, or asks about a place that came free; a full one has
// a bell too, to be told when a place opens without joining (stage 165).
// What the designs do not draw yet keeps the old screen's way (stage 96 step 8, "not designed
// yet" in its Status): the host's answer after a press, the agreements step,
// and the cancel's question are shown around the view until the design editor draws them.
import {
  type AgeRefusal,
  type AgreementsHooks,
  type AgreementsOutcome,
  ageRefusal,
  asksBirthDate,
  forgetAfter,
  formatClock,
  locationOn,
  locationsToPick,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  signingHooksOf,
  signingRefusal,
  withAgreements,
} from "@composable-os/client";
import type {
  AdultRefused,
  BookingsHooks,
  BookResult,
  Bring,
  BuyResult,
  DeviceStorage,
  MyBooking,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  adultAsk,
  answered,
  askToCancel,
  bellFor,
  bookingFor,
  byDay,
  cancelledLine,
  canJoinWaitlist,
  classFacts,
  classLength,
  classLine,
  classTime,
  inTheWay,
  linkOpen,
  type NeedsPlace,
  needsPlaces,
  nextOne,
  opensLabel,
  placeAsk,
  refusalMessage,
  startsLabel,
  streamHex,
  useAdultAnswers,
  useBring,
  useClassFinder,
  usePaying,
  waitingFor,
  waitingNotice,
  waitingStatus,
  waitlistDoes,
  waitlistFull,
  waitlistOpen,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useId, useRef, useState } from "react";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { WhoFor } from "../web-family/who-for.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
import { useClassLink, useClock } from "./class-link.ts";
import { PayWith } from "./pay-with.tsx";
import {
  TimetableView,
  type TimetableViewAction,
  type TimetableViewClass,
  type TimetableViewRow,
} from "./timetable-view.tsx";

/** The agreements hooks the inline step uses. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept">;

type Hooks = Pick<
  BookingsHooks,
  | "useTimetable"
  | "useMyBookings"
  | "useBook"
  | "useCancel"
  | "useAskPlace"
  | "useTakeBackAsk"
  | "useFamily"
  | "useBuy"
  | "useJoinLink"
  | "useLeaveWaitlist"
  | "useAnswerFreePlace"
  | "useTellMe"
  | "useGiveBirthDate"
  | "useLocations"
  | "useWhatToBring"
  | "useChangeGear"
> &
  Partial<SigningHooks> &
  Partial<Pick<BookingsHooks, "usePayWith">>;

/** A cancel the host has answered "in time" or "late" for, waiting for the member to confirm. */
type Preview = {
  classId: string;
  state: "cancelled" | "late_cancelled";
  message: string;
  /** The children there with them are cancelled too (stage 167). */
  withChildren?: boolean;
  fee: number | null;
  /** They were told they get a make-up class: said again if they no longer do. */
  makeUp: boolean;
};

/** What pressing a class does. */
export interface TimetableHandlers {
  /** A class's row pressed: its own page. */
  open(klass: TimetableClass): void;
  book(klass: TimetableClass, online?: boolean): void;
  pay(klass: TimetableClass): void;
  cancel(klass: TimetableClass, booking: MyBooking): void;
  confirmCancel(klass: TimetableClass, booking: MyBooking, preview: Preview): void;
  keep(): void;
  /** Yes or no to a place that came free for a waiter. */
  answer(waiting: MyBooking, yes: boolean): void;
  /** Leaving a waitlist: asks, then with `sure` leaves. */
  leave(waiting: MyBooking, sure?: boolean): void;
  /** The bell on a full class, on or off. */
  tellMe(klass: TimetableClass, on: boolean): void;
  /** Closes the class and shows another day. */
  see(date: string): void;
  /** Asks for a place in a class nobody books themselves, and takes the ask back. */
  ask(klass: TimetableClass): void;
  takeBack(klass: TimetableClass, askId: string): void;
  /** Where they get what they are missing; none where the page has no way there. */
  goTo?: ((place: NeedsPlace) => (() => void) | null) | undefined;
}

/** Something to press beside what the host answered. */
type Way = { key: string; label: string; href?: string; onPress?: () => void };

/** What was pressed on a class. */
type Then = "book" | "online" | "pay";

/** What the rows and an opened class are drawn from. */
export interface TimetableState {
  bookings: readonly MyBooking[] | undefined;
  /** The classes the host said nothing they hold can pay for. */
  payable: ReadonlySet<string>;
  canPay: boolean;
  preview: Preview | null;
  /** The classes they asked to be told of when a place opens. */
  bells?: readonly { id: string; classId: string }[] | undefined;
  /** The waitlist they are asked about leaving, by their place on it. */
  leaving?: string | null;
  busy: boolean;
}

/** Here or online: which one is theirs to say, on the class's own page. */
const bothWays = (klass: TimetableClass) => Boolean(klass.online && !klass.online.only);

/** One class's row: what it says, and what can be done from it. */
export function classRow(
  klass: TimetableClass,
  data: TimetableState,
  on: TimetableHandlers,
): TimetableViewRow {
  const name = klass.title ?? "Class";
  const when = startsLabel(klass);
  const booked = bookingFor(klass.id, data.bookings);
  const waiting = waitingFor(klass.id, data.bookings);
  const press = (
    key: string,
    label: string,
    onPress: () => void,
    more: Partial<TimetableViewAction> = {},
  ): TimetableViewAction => ({ key, label, onPress, disabled: data.busy, ...more });
  const row: TimetableViewRow = {
    id: klass.id,
    colour: klass.stream ? streamHex(klass.stream.colour) : null,
    time: formatClock(klass.startsAt, klass.timeZone),
    length: classLength(klass),
    name,
    line: classLine(klass),
    said: "",
    cancelled: klass.state === "cancelled",
    onPress: () => on.open(klass),
    actions: [],
  };
  const preview = data.preview?.classId === klass.id ? data.preview : null;
  if (klass.state === "cancelled") row.status = t("gym.classes.cancelled");
  else if (booked) {
    row.status = t("gym.bookings.booked");
    row.mine = true;
    if (preview) {
      row.actions = [
        press(
          "confirm",
          preview.state === "late_cancelled" ? t("gym.app.booking.cancelAnyway") : "Confirm cancel",
          () => on.confirmCancel(klass, booked, preview),
        ),
        press("keep", "Keep it", on.keep),
      ];
    } else if (!klass.running && booked.state === "booked" && !booked.cannotCancel) {
      row.actions = [
        press("cancel", "Cancel", () => on.cancel(klass, booked), {
          said: `Cancel ${name}, ${when}`,
        }),
      ];
    }
  } else if (waiting) {
    row.status = waitingStatus(waiting);
    row.mine = true;
    if (placeAsk(waiting)) {
      const label = t("gym.waitlist.answer");
      row.actions = [
        press("answer", label, () => on.open(klass), { said: `${label}: ${name}, ${when}` }),
      ];
    }
  } else if (!klass.running && !opensLabel(klass)) {
    const way = inTheWay(klass);
    if (way?.kind === "needs") row.status = way.status;
    else if (way?.kind === "asked") {
      row.status = t("gym.needs.asked");
      row.mine = true;
    } else if (way?.kind === "ask") {
      row.actions = [
        press("ask", t("gym.needs.askShort"), () => on.open(klass), {
          said: `${t("gym.needs.ask")}: ${name}, ${when}`,
        }),
      ];
    } else if (way?.kind === "turnUp") {
      // Nobody books it: its line says so, and there is nothing to press.
    } else if (way) {
      // They asked, and the answer was no: its own page says so.
    } else if (klass.places.status === "sold_out") {
      const label = t("gym.classes.waitlist");
      // Its own page says what a waitlist does before they join it.
      if (canJoinWaitlist(klass) || bothWays(klass)) {
        row.actions = [
          press("join", label, () => on.open(klass), { said: `${label}: ${name}, ${when}` }),
        ];
      }
    } else if (data.canPay && data.payable.has(klass.id)) {
      row.actions = [
        press("pay", "Pay", () => on.pay(klass), { said: `Pay for ${name}, ${when}` }),
      ];
    } else {
      const label = t("gym.app.class.book");
      row.actions = [
        press("book", label, () => (bothWays(klass) ? on.open(klass) : on.book(klass)), {
          said: `${label} ${name}, ${when}`,
        }),
      ];
    }
  }
  row.said = [name, when, row.length, row.line, row.status].filter(Boolean).join(", ");
  return row;
}

/** What an opened class says and offers when it cannot be booked with one press (stage 157). */
function wayFoot(
  klass: TimetableClass,
  way: NonNullable<ReturnType<typeof inTheWay>>,
  main: (key: string, label: string, onPress: () => void) => TimetableViewAction,
  on: TimetableHandlers,
): Pick<TimetableViewClass, "line" | "actions"> {
  switch (way.kind) {
    case "needs":
      return {
        line: way.line,
        actions: way.places.flatMap((place) => {
          const go = on.goTo?.(place);
          return go ? [main(place.key, place.label, go)] : [];
        }),
      };
    case "turnUp":
      return { line: t("gym.classes.turnUpLine"), actions: [] };
    case "ask":
      return {
        line: t("gym.needs.askLine"),
        actions: [main("ask", t("gym.needs.ask"), () => on.ask(klass))],
      };
    case "asked":
      return {
        line: t("gym.needs.askedLine"),
        actions: [
          {
            ...main("takeBack", t("gym.needs.takeBack"), () => on.takeBack(klass, way.askId)),
            variant: "outline",
          },
        ],
      };
    default:
      return { line: t("gym.needs.noPlace"), actions: [] };
  }
}

/** A class opened: its facts and what can be done about it. */
export function openedClass(
  klass: TimetableClass,
  data: TimetableState,
  link: { line?: string; action?: TimetableViewAction },
  on: TimetableHandlers,
  now = Date.now(),
  coachHref?: (id: string) => string | undefined,
  /** Whose screen it is: the adult staying is "You" when that is them. */
  me?: string | null,
): TimetableViewClass {
  const coachAt = klass.staffMember ? coachHref?.(klass.staffMember.id) : undefined;
  const booked = bookingFor(klass.id, data.bookings);
  const waiting = waitingFor(klass.id, data.bookings);
  const page: TimetableViewClass = {
    name: klass.title ?? "Class",
    when: classTime(klass),
    notice: klass.state === "cancelled" ? { title: cancelledLine(klass) } : null,
    facts: classFacts(klass, booked, waiting, now, me).map((fact) =>
      coachAt && fact.label === t("gym.bookings.coach") ? { ...fact, href: coachAt } : fact,
    ),
    line: null,
    actions: [],
  };
  const main = (key: string, label: string, onPress: () => void): TimetableViewAction => ({
    key,
    label,
    onPress,
    variant: "default",
    disabled: data.busy,
  });
  if (klass.state === "cancelled") {
    const next = nextOne(klass);
    if (next) page.actions = [main("next", next.see, () => on.see(next.date))];
    return page;
  }
  if (booked) {
    page.line = link.line ?? null;
    page.actions = [
      ...(link.action ? [link.action] : []),
      // Asked on the list, where the host's answer is shown.
      ...(klass.running || booked.state !== "booked" || booked.cannotCancel
        ? []
        : [
            {
              ...main("cancel", t("gym.app.booking.cancel"), () => on.cancel(klass, booked)),
              variant: "outline" as const,
            },
          ]),
    ];
    return page;
  }
  if (klass.running) return { ...page, line: t("gym.classes.started") };
  if (waiting) {
    const ask = placeAsk(waiting);
    const asking = data.leaving === waiting.id;
    const quiet = { variant: "outline" as const };
    const full = klass.places.status === "sold_out";
    page.notice = waitingNotice(waiting);
    if (asking) page.line = t("gym.bookings.leaveWaitlist", { className: page.name });
    page.actions = ask
      ? [
          main("yes", ask.yes, () => on.answer(waiting, true)),
          { ...main("no", ask.no, () => on.answer(waiting, false)), ...quiet },
        ]
      : asking
        ? [
            {
              ...main("leave", t("gym.app.class.leaveWaitlist"), () => on.leave(waiting, true)),
              variant: "destructive",
            },
            { ...main("stay", t("gym.bookings.stayOnWaitlist"), on.keep), ...quiet },
          ]
        : [
            // A place anyone may take now, theirs too.
            ...(full ? [] : [main("book", t("gym.app.class.bookClass"), () => on.book(klass))]),
            {
              ...main("leave", t("gym.app.class.leaveWaitlist"), () => on.leave(waiting)),
              ...quiet,
            },
          ];
    return page;
  }
  // Not open for them yet: the class says when, and offers nothing to press.
  const opens = opensLabel(klass);
  if (opens) return { ...page, line: `${opens}.` };
  const way = inTheWay(klass);
  if (way) return { ...page, ...wayFoot(klass, way, main, on) };
  const online: TimetableViewAction[] = bothWays(klass)
    ? [
        {
          ...main("online", t("gym.classes.joinOnline"), () => on.book(klass, true)),
          variant: "outline",
        },
      ]
    : [];
  if (klass.places.status === "sold_out") {
    // The bell, whether or not the waitlist still takes people: a place may open to anyone.
    const rings = Boolean(bellFor(klass.id, data.bells));
    const says = rings ? t("gym.waitlist.bellIsOn") : null;
    const bell: TimetableViewAction[] = data.bells
      ? [
          {
            ...main("bell", t(rings ? "gym.waitlist.bellOff" : "gym.waitlist.bellOn"), () =>
              on.tellMe(klass, !rings),
            ),
            variant: "outline",
          },
        ]
      : [];
    if (!canJoinWaitlist(klass)) {
      const closed = waitlistFull(klass) && waitlistOpen(klass) ? waitlistDoes(klass) : null;
      return {
        ...page,
        line: [closed, says].filter(Boolean).join(" ") || null,
        actions: [...bell, ...online],
      };
    }
    return {
      ...page,
      line: says ?? waitlistDoes(klass),
      actions: [
        main("join", t("gym.app.class.joinWaitlist"), () => on.book(klass)),
        ...bell,
        ...online,
      ],
    };
  }
  return {
    ...page,
    actions: [
      data.canPay && data.payable.has(klass.id)
        ? main("pay", "Pay", () => on.pay(klass))
        : main("book", t(online.length ? "gym.classes.bookHere" : "gym.app.class.book"), () =>
            on.book(klass),
          ),
      ...online,
    ],
  };
}

/** An opened class with what its gear costs, and a press that first asks what is not said. */
function withGear(page: TimetableViewClass, bring: Bring): TimetableViewClass {
  const books = (key: string) => key === "book" || key === "pay";
  if (!page.actions.some((a) => books(a.key))) {
    return { ...page, line: [page.line, bring.line].filter(Boolean).join(" ") || null };
  }
  const pays = page.actions.some((a) => a.key === "pay");
  return {
    ...page,
    line: bring.missing ?? (pays ? bring.added : bring.line) ?? page.line,
    actions: page.actions.map((a) =>
      books(a.key)
        ? {
            ...a,
            label: a.key === "book" ? bring.withPrice(a.label) : a.label,
            onPress: () => {
              if (bring.ready()) a.onPress?.();
            },
          }
        : a,
    ),
  };
}

/** This browser's own storage; none where the page may not use it. */
function browserStorage(): DeviceStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function Timetable({
  bookings,
  agreements,
  credit,
  storage,
  payReturnUrl,
  coachHref,
  onOneToOne,
  offerHref,
}: {
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks;
  /** Where what the classes are filtered by is kept; this browser's own storage unless given. */
  storage?: DeviceStorage | undefined;
  /** Where the payment provider sends a member back after paying for a class (a drop-in). */
  payReturnUrl?: string;
  /** The address of a coach's own page (the CoachList block); undefined for one who has none. */
  coachHref?: (id: string) => string | undefined;
  /** Opens the one to one somebody gets a skill in. Without it, its button is left out. */
  onOneToOne?: (serviceId: string) => void;
  /**
   * The page a plan or a pass is bought on, for one that covers a class nothing they hold does.
   * Without it, the plans are only named.
   */
  offerHref?: (offer: { kind: "plan" | "pass"; id: string }) => string;
}) {
  // Which location's classes: the one picked, else the member's home. Nothing with one location.
  const places = bookings.useLocations();
  const [picked, setPicked] = useState<string | null>(null);
  const locations = locationsToPick(places.data?.items);
  const location = locationOn(places.data?.items, picked, places.data?.home);
  const placeId = useId();
  const now = useClock();
  const [kept] = useState(() => storage ?? browserStorage());
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  // Whose bookings are shown and made: the member's own unless they pick a child.
  const [personId, setPersonId] = useState<string | null>(null);
  const chosen = people.find((p) => p.personId === personId && !p.self);
  const self = people.find((p) => p.self);
  const find = useClassFinder(
    { useState, useEffect, useRef },
    bookings,
    kept,
    chosen?.personId,
    location,
  );
  const { timetable } = find;
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const buy = bookings.useBuy();
  const ask = bookings.useAskPlace();
  const takeBack = bookings.useTakeBackAsk();
  const leave = bookings.useLeaveWaitlist();
  const answerPlace = bookings.useAnswerFreePlace();
  const tellMe = bookings.useTellMe();
  const [leaving, setLeaving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // With the message: the plans and passes a class is in, or where they get what they are missing.
  const [ways, setWays] = useState<Way[]>([]);
  // The classes the host said nothing they hold can pay for: they may pay for that one class.
  const [payable, setPayable] = useState<ReadonlySet<string>>(new Set());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // What the host said must be agreed to first, for which class, and whether booking or paying.
  const [due, setDue] = useState<{
    klass: TimetableClass;
    documents: RefusedDocument[];
    then: Then;
  } | null>(null);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // Whose date of birth the host needs first, for which class, and what was pressed.
  const [needs, setNeeds] = useState<{
    klass: TimetableClass;
    asked: AgeRefusal & { personId: string };
    then: Then;
  } | null>(null);
  // Who a parent or guardian has to sign for first (ADR 2232), for which class.
  const [signs, setSigns] = useState<{
    klass: TimetableClass;
    asked: SigningRefusal;
    then: Then;
  } | null>(null);
  // Which adult comes with a child, or a tick (stage 167): asked for, and what they answered.
  const [adult, setAdult] = useState<{
    klass: TimetableClass;
    asked: AdultRefused;
    then: Then;
  } | null>(null);
  const answers = useAdultAnswers({ useRef });
  const signing = signingHooksOf(bookings);
  const classes = timetable.data?.classes ?? [];
  const opened = classes.find((klass) => klass.id === openId);
  const link = useClassLink(
    bookings,
    (opened && bookingFor(opened.id, mine.data?.bookings)) ?? null,
    now,
  );
  // What pays for the opened class, while it is still to book.
  const paysWith = usePaying(
    { useState },
    bookings,
    opened &&
      mine.data &&
      opened.state !== "cancelled" &&
      !opened.running &&
      !opensLabel(opened) &&
      !bookingFor(opened.id, mine.data.bookings)
      ? { classId: opened.id, forPersonId: chosen?.personId }
      : null,
  );
  // What the opened class needs: before it is booked, and on the booking.
  const place =
    opened &&
    (bookingFor(opened.id, mine.data?.bookings) ?? waitingFor(opened.id, mine.data?.bookings));
  const bring = useBring(
    { useState },
    bookings,
    opened && opened.state !== "cancelled" && mine.data
      ? place
        ? { bookingId: place.id }
        : { classId: opened.id, ...(chosen ? { forPersonId: chosen.personId } : {}) }
      : null,
    {
      locked: Boolean(opened?.running),
      who: chosen?.name ?? null,
      later: Boolean(opened && !place && inTheWay(opened)),
    },
  );
  // What they picked on the class's page, kept while something else is asked first.
  const [said, setSaid] = useState<{ classId: string; gear: Bring["gear"] } | null>(null);
  const gearFor = (klass: TimetableClass): Bring["gear"] =>
    openId === klass.id ? bring.gear : said?.classId === klass.id ? said.gear : {};
  // A class that has started or ended since it was read: the host says what is on now.
  const passed = classes.some(
    (k) =>
      k.state === "scheduled" &&
      ((!k.running && k.startsAt && Date.parse(k.startsAt) <= now) ||
        (k.endsAt && Date.parse(k.endsAt) <= now)),
  );
  const fresh = useRef(find.refetch);
  fresh.current = find.refetch;
  useEffect(() => {
    if (passed && now) void fresh.current().catch(() => undefined);
  }, [passed, now]);
  if (paying && credit && payReturnUrl) {
    return (
      <PayOrder
        credit={credit}
        order={paying}
        returnUrl={payReturnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }
  const forPerson = chosen ? { id: chosen.personId, name: chosen.name } : null;
  const forWhom = forPerson ? { forPersonId: forPerson.id } : {};
  const done = (text: string, next: Way[] = []) => {
    setMessage(text);
    setWays(next);
    void find.refetch().catch(() => undefined);
    mine.refetch?.();
  };

  /** What a refusal for agreements becomes: the inline step, or the host's words. */
  function agreementsRefused(
    klass: TimetableClass,
    outcome: AgreementsOutcome<unknown>,
    then: Then,
  ): boolean {
    if (outcome.kind === "due") {
      if (agreements) setDue({ klass, documents: outcome.documents, then });
      else {
        done(
          `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
        );
      }
      return true;
    }
    if (outcome.kind === "minor_payer") {
      done(outcome.message);
      return true;
    }
    return false;
  }

  /** A refusal for want of a date of birth: asked for here. */
  function birthDateAsked(klass: TimetableClass, result: unknown, then: Then): boolean {
    const asked = ageRefusal(result);
    if (!asksBirthDate(asked)) return false;
    setMessage(null);
    setNeeds({ klass, asked, then });
    return true;
  }

  /** A refusal until they say which adult comes, or tick something: asked for here. */
  function adultAsked(klass: TimetableClass, result: BookResult | BuyResult, then: Then): boolean {
    const asked = adultAsk(result);
    if (!asked) return false;
    setMessage(null);
    setAdult({ klass, asked, then });
    return true;
  }

  /** Pressed on its row, and it needs something: its own page asks how they have it. */
  function gearAsked(klass: TimetableClass, result: BookResult | BuyResult): boolean {
    if (result.result !== "refused" || result.reason !== "gear" || openId === klass.id) {
      return false;
    }
    setMessage(null);
    setOpenId(klass.id);
    return true;
  }

  /** A refusal until a parent or guardian signs: signed here, or a link sent. */
  function signingAsked(klass: TimetableClass, error: unknown, then: Then): boolean {
    const asked = signingRefusal(error);
    if (!asked) return false;
    if (signing) {
      setMessage(null);
      setSigns({ klass, asked, then });
    } else done(asked.message);
    return true;
  }

  /** Books; `said` is what agreeing just now told them (where the copy went), said first. */
  async function bookIt(klass: TimetableClass, online = false, said: string | null = null) {
    const name = klass.title ?? "Class";
    const first = said ? `${said} ` : "";
    const holderId = paysWith.holderFor(klass.id, forPerson?.id);
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          classId: klass.id,
          ...forWhom,
          ...(holderId ? { holderId } : {}),
          ...(online ? { online: true } : {}),
          ...answers.of(klass.id, forPerson?.id),
          ...gearFor(klass),
        }),
      );
    } catch (error) {
      if (signingAsked(klass, error, online ? "online" : "book")) return;
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not book that just now. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(klass, outcome, online ? "online" : "book") || outcome.kind !== "done")
      return;
    const result = outcome.value;
    if (birthDateAsked(klass, result, online ? "online" : "book")) return;
    if (adultAsked(klass, result, online ? "online" : "book")) return;
    if (gearAsked(klass, result)) return;
    if (result.result !== "refused") answers.forget(klass.id, forPerson?.id);
    const noUse =
      result.result === "refused" && (result.reason === "no_use" || result.reason === "used_up");
    setPayable((was) => {
      const next = new Set(was);
      if (noUse) next.add(klass.id);
      else next.delete(klass.id);
      return next;
    });
    // Joining online with the link open already, the class stays open: it has the link now.
    if (result.result === "booked" && online && linkOpen(klass.online, Date.now())) {
      setOpenId(klass.id);
    }
    done(
      first +
        (result.result === "booked"
          ? `Booked${forPerson ? ` for ${forPerson.name}` : ""}: ${name}, ${classTime(klass)}.`
          : result.result === "waiting"
            ? `${name}: ${result.message}`
            : result.result === "refused"
              ? refusalMessage(result)
              : // Held to pay for is the phone app's (stage 171); this never asks for it.
                ""),
      result.result === "refused" ? waysOf(result) : [],
    );
  }

  /** Where somebody can press to get what they are missing: the page it is on, or its classes. */
  const goTo = (place: NeedsPlace): (() => void) | null => {
    if (place.kind === "oneToOne") return onOneToOne ? () => onOneToOne(place.id) : null;
    return () => {
      setOpenId(null);
      setMessage(null);
      find.seeOnly(place.id);
    };
  };

  /** What a refusal offers: each plan and pass that covers the class, or what comes first. */
  function waysOf(refusal: Extract<BookResult, { result: "refused" }>): Way[] {
    return [
      ...(offerHref ? (refusal.offers ?? []) : []).map((offer) => ({
        key: offer.id,
        label: offer.title,
        href: offerHref?.(offer) ?? "",
      })),
      ...needsPlaces(refusal.needs?.from ?? []).flatMap((place) => {
        const onPress = goTo(place);
        return onPress ? [{ key: place.key, label: place.label, onPress }] : [];
      }),
    ];
  }

  /** Asks for a place, or takes the ask back. */
  async function asking(run: () => Promise<{ result: string; message?: string }>, said: string) {
    try {
      const answer = await run();
      done(answer.result === "refused" ? (answer.message ?? "") : said);
    } catch (error) {
      done(purchaseErrorWords(error) ?? t("gym.needs.couldNot"));
    }
  }

  async function pay(klass: TimetableClass, said: string | null = null) {
    if (!payReturnUrl) return;
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BuyResult>;
    try {
      outcome = await withAgreements(() =>
        forgetAfter(buy.start, {
          classId: klass.id,
          ...forWhom,
          ...answers.of(klass.id, forPerson?.id),
          ...gearFor(klass),
        }),
      );
    } catch (error) {
      if (signingAsked(klass, error, "pay")) return;
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not start the payment. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(klass, outcome, "pay") || outcome.kind !== "done") return;
    const held = outcome.value;
    if (birthDateAsked(klass, held, "pay")) return;
    if (adultAsked(klass, held, "pay")) return;
    if (gearAsked(klass, held)) return;
    if (held.result === "refused") {
      done(refusalMessage(held));
      return;
    }
    if (credit) {
      setPaying({ id: held.orderId });
      return;
    }
    const page = await buy.checkout.mutateAsync({ id: held.orderId, returnUrl: payReturnUrl });
    window.location.assign(page.url);
  }

  const data: TimetableState = {
    bookings: mine.data?.bookings,
    payable,
    canPay: Boolean(payReturnUrl),
    preview,
    bells: mine.data?.placeAlerts,
    leaving,
    busy: [ask, takeBack, book, cancel, buy.start, buy.checkout, leave, answerPlace, tellMe].some(
      (w) => w.isPending,
    ),
  };
  const on: TimetableHandlers = {
    open(klass) {
      setMessage(null);
      setLeaving(null);
      setOpenId(klass.id);
      // A coach may have ticked it off a moment ago: ask again.
      if (klass.needs?.met === false) void find.refetch().catch(() => undefined);
    },
    book(klass, online) {
      setSaid(openId === klass.id ? { classId: klass.id, gear: bring.gear } : null);
      setOpenId(null);
      void bookIt(klass, online);
    },
    pay(klass) {
      setSaid(openId === klass.id ? { classId: klass.id, gear: bring.gear } : null);
      setOpenId(null);
      void pay(klass);
    },
    async cancel(klass, booking) {
      setOpenId(null);
      const { answer, withChildren } = await askToCancel(cancel.mutateAsync, booking.id);
      if (answer.result === "refused") done(refusalMessage(answer));
      else {
        const { state, message, fee = null } = answer;
        setPreview({
          classId: klass.id,
          state,
          message,
          fee,
          makeUp: Boolean(answer.makeUp),
          withChildren,
        });
        setMessage(message);
      }
    },
    async confirmCancel(klass, booking, asked) {
      const result = await cancel.mutateAsync({
        bookingId: booking.id,
        confirm: true,
        expect: asked.state,
        ...(asked.withChildren ? { withChildren: true } : {}),
        expectFee: asked.fee ?? 0,
        ...(asked.makeUp ? { expectMakeUp: true } : {}),
      });
      setPreview(null);
      done(
        result.result === "refused"
          ? refusalMessage(result)
          : `${klass.title ?? "Class"}: ${result.message}`,
      );
    },
    async answer(waiting, yes) {
      // A must-have asked for since they joined the waitlist: said on this page first.
      if (yes && !bring.ready()) return;
      setOpenId(null);
      try {
        const outcome = await withAgreements(() =>
          answerPlace.mutateAsync({ bookingId: waiting.id, yes }),
        );
        done(
          outcome.kind === "done"
            ? answered(outcome.value, waiting)
            : outcome.kind === "due"
              ? t("gym.waitlist.agreeFirst", {
                  names: outcome.documents.map((d) => d.title).join(", "),
                })
              : outcome.message,
        );
      } catch (error) {
        done(
          signingRefusal(error)?.message || (purchaseErrorWords(error) ?? t("gym.waitlist.failed")),
        );
      }
    },
    async leave(waiting, sure = false) {
      if (!sure) {
        setLeaving(waiting.id);
        return;
      }
      setOpenId(null);
      setLeaving(null);
      try {
        const left = await leave.mutateAsync({ bookingId: waiting.id });
        done(
          left.result === "refused"
            ? refusalMessage(left)
            : `${waiting.title ?? "Class"}: you left the waitlist.`,
        );
      } catch {
        done(t("gym.waitlist.failed"));
      }
    },
    async tellMe(klass, turnOn) {
      try {
        const told = await tellMe.mutateAsync({ classId: klass.id, on: turnOn, ...forWhom });
        if (told.result === "refused") {
          setOpenId(null);
          done(refusalMessage(told));
        } else mine.refetch?.();
      } catch {
        setOpenId(null);
        done(t("gym.waitlist.bellFailed"));
      }
    },
    ask(klass) {
      setOpenId(null);
      void asking(
        () => ask.mutateAsync({ classId: klass.id, ...forWhom }),
        `${klass.title ?? "Class"}: ${t("gym.needs.askedLine")}`,
      );
    },
    takeBack(klass, askId) {
      setOpenId(null);
      void asking(
        () => takeBack.mutateAsync({ askId }),
        t("gym.needs.takenBack", { className: klass.title ?? "Class" }),
      );
    },
    goTo,
    keep() {
      setLeaving(null);
      setPreview(null);
      setMessage(null);
    },
    see(date) {
      setOpenId(null);
      find.pickDay(date);
    },
  };

  // Who a class is booked for: the member, or a child linked to them (ADR 0540).
  const children = people.filter((p) => !p.self);
  const chooser = children.length ? (
    <WhoFor
      people={children}
      value={chosen?.personId ?? null}
      onChange={(id) => {
        setPersonId(id);
        setMessage(null);
        setNeeds(null);
        setSigns(null);
        setAdult(null);
        // A cancel asked for one person is never confirmed for another.
        setPreview(null);
      }}
    />
  ) : null;

  return (
    <section className="grid gap-4" aria-label="Timetable">
      {location ? (
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={placeId}>Location</FieldLabel>
          <Select
            value={location}
            onValueChange={(value) => {
              setPicked(value);
              setMessage(null);
              setPreview(null);
              setOpenId(null);
            }}
          >
            <SelectTrigger id={placeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {/* Not designed yet: the host's answer after a press (and the cancel's question). */}
      {message ? (
        <div className="grid gap-2">
          <p role="status">{message}</p>
          {ways.length ? (
            <div className="flex flex-wrap gap-2">
              {ways.map((way) =>
                way.href ? (
                  <Button key={way.key} asChild variant="outline" size="touch">
                    <a href={way.href}>{way.label}</a>
                  </Button>
                ) : (
                  <Button key={way.key} variant="outline" size="touch" onClick={way.onPress}>
                    {way.label}
                  </Button>
                ),
              )}
            </div>
          ) : null}
        </div>
      ) : null}
      {/* Not designed yet: what must be agreed to before booking or paying. */}
      {due && agreements ? (
        <MemberAgreementStep
          agreements={agreements}
          documents={due.documents}
          continueLabel={due.then === "pay" ? "Agree and pay" : "Agree and book"}
          onCancel={() => setDue(null)}
          onAgreed={(said) => {
            const { klass, then } = due;
            setDue(null);
            void (then === "pay" ? pay(klass, said) : bookIt(klass, then === "online", said));
          }}
        />
      ) : null}
      {needs ? (
        <BirthDateStep
          key={`${needs.klass.id}:${needs.asked.personId}`}
          asked={needs.asked}
          hooks={bookings}
          onCancel={() => setNeeds(null)}
          onGiven={() => {
            const { klass, then } = needs;
            setNeeds(null);
            void (then === "pay" ? pay(klass) : bookIt(klass, then === "online"));
          }}
        />
      ) : null}
      {adult ? (
        <AdultStep
          key={`${adult.klass.id}:${adult.asked.name}:${adult.asked.reason}`}
          asked={adult.asked}
          gear={{ bookings, classId: adult.klass.id }}
          {...(adult.then === "pay" ? { continueLabel: "Pay" } : {})}
          onCancel={() => setAdult(null)}
          onAnswer={(answer) => {
            const { klass, then } = adult;
            answers.add(klass.id, forPerson?.id, answer);
            setAdult(null);
            void (then === "pay" ? pay(klass) : bookIt(klass, then === "online"));
          }}
        />
      ) : null}
      {signs && signing ? (
        <SignStep
          key={`${signs.klass.id}:${signs.asked.personId}`}
          asked={signs.asked}
          hooks={signing}
          onCancel={() => setSigns(null)}
          onSigned={() => {
            const { klass, then } = signs;
            setSigns(null);
            void (then === "pay" ? pay(klass) : bookIt(klass, then === "online"));
          }}
        />
      ) : null}
      <TimetableView
        summary={(chosen ?? self)?.name ?? ""}
        above={chooser}
        days={find.days(mine.data?.bookings)}
        picked={find.day}
        onDay={(date) => {
          find.pickDay(date);
          setMessage(null);
        }}
        chosen={find.chosen}
        onClear={find.clear}
        onFilter={find.openFilter}
        groups={byDay(classes).map((one) => ({
          id: one.date,
          // The strip says which day it is; with a filter the list runs over several.
          label: find.filtered ? one.label : null,
          rows: one.items.map((klass) => classRow(klass, data, on)),
        }))}
        loading={!timetable.data && !timetable.error}
        failed={
          !timetable.data && timetable.error
            ? {
                title: t("gym.classes.notLoaded"),
                onAgain: () => void find.refetch().catch(() => undefined),
              }
            : null
        }
        empty={find.empty()}
        more={find.more}
        opened={
          opened
            ? withGear(openedClass(opened, data, link, on, now, coachHref, self?.personId), bring)
            : null
        }
        openedMore={
          <>
            {opened ? <PayWith paying={paysWith} zone={opened.timeZone} /> : null}
            <WhatToBring bring={bring} />
          </>
        }
        onClose={() => setOpenId(null)}
        sheet={{
          ...find.sheet,
          onShow: () => {
            find.sheet.onShow();
            setMessage(null);
          },
        }}
      />
    </section>
  );
}
