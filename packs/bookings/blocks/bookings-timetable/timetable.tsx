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
// A class's row opens it (stage 154): its facts, the choice of the room or online, the waitlist of
// a full one, the reason a cancelled one was, and the link of one joined online once it is open.
// The days, the filter and what the list says when it is empty are the phone app's too
// (useClassFinder); what is filtered is the host's to answer, and is kept in this browser.
// A waiter's class says where they are in line, or asks about a place that came free; a full one has
// a bell too, to be told when a place opens without joining (stage 165).
// What the designs do not draw yet keeps the old screen's way (stage 96 step 8, "not designed
// yet" in its Status): the Booking-for choice, the host's answer after a press, the agreements step,
// and the cancel's question are shown around the view until the design editor draws them.
import {
  type AgeRefusal,
  type AgreementsHooks,
  type AgreementsOutcome,
  ageRefusal,
  asksBirthDate,
  forgetAfter,
  formatClock,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
  withAgreements,
} from "@composable-os/client";
import type {
  BookingsHooks,
  BookResult,
  BuyResult,
  DeviceStorage,
  MyBooking,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  answered,
  bellFor,
  bookingFor,
  byDay,
  cancelledLine,
  canJoinWaitlist,
  classFacts,
  classLength,
  classLine,
  classTime,
  linkOpen,
  nextOne,
  opensLabel,
  placeAsk,
  refusalMessage,
  startsLabel,
  streamHex,
  useClassFinder,
  waitingFor,
  waitingNotice,
  waitingStatus,
  waitlistDoes,
  waitlistFull,
  waitlistOpen,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useId, useRef, useState } from "react";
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
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
import { useClassLink, useClock } from "./class-link.ts";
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
  | "useFamily"
  | "useBuy"
  | "useJoinLink"
  | "useLeaveWaitlist"
  | "useAnswerPlace"
  | "useTellMe"
  | "useGiveBirthDate"
>;

/** A cancel the host has answered "in time" or "late" for, waiting for the member to confirm. */
type Preview = { classId: string; state: "cancelled" | "late_cancelled"; message: string };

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
}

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
        press("confirm", "Confirm cancel", () => on.confirmCancel(klass, booked, preview)),
        press("keep", "Keep it", on.keep),
      ];
    } else if (!klass.running && booked.state === "booked") {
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
    if (klass.places.status === "sold_out") {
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

/** A class opened: its facts and what can be done about it. */
export function openedClass(
  klass: TimetableClass,
  data: TimetableState,
  link: { line?: string; action?: TimetableViewAction },
  on: TimetableHandlers,
  now = Date.now(),
): TimetableViewClass {
  const booked = bookingFor(klass.id, data.bookings);
  const waiting = waitingFor(klass.id, data.bookings);
  const page: TimetableViewClass = {
    name: klass.title ?? "Class",
    when: classTime(klass),
    notice: klass.state === "cancelled" ? { title: cancelledLine(klass) } : null,
    facts: classFacts(klass, booked, waiting, now),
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
      ...(klass.running || booked.state !== "booked"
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
}) {
  const now = useClock();
  const [kept] = useState(() => storage ?? browserStorage());
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  // Whose bookings are shown and made: the member's own unless they pick a child.
  const [personId, setPersonId] = useState<string | null>(null);
  const forId = useId();
  const chosen = people.find((p) => p.personId === personId && !p.self);
  const self = people.find((p) => p.self);
  const find = useClassFinder({ useState, useEffect, useRef }, bookings, kept, chosen?.personId);
  const { timetable } = find;
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const buy = bookings.useBuy();
  const leave = bookings.useLeaveWaitlist();
  const place = bookings.useAnswerPlace();
  const tellMe = bookings.useTellMe();
  const [leaving, setLeaving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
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
  const classes = timetable.data?.classes ?? [];
  const opened = classes.find((klass) => klass.id === openId);
  const link = useClassLink(
    bookings,
    (opened && bookingFor(opened.id, mine.data?.bookings)) ?? null,
    now,
  );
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
  const done = (text: string) => {
    setMessage(text);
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

  /** Books; `said` is what agreeing just now told them (where the copy went), said first. */
  async function bookIt(klass: TimetableClass, online = false, said: string | null = null) {
    const name = klass.title ?? "Class";
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({ classId: klass.id, ...forWhom, ...(online ? { online: true } : {}) }),
      );
    } catch (error) {
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not book that just now. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(klass, outcome, online ? "online" : "book") || outcome.kind !== "done")
      return;
    const result = outcome.value;
    if (birthDateAsked(klass, result, online ? "online" : "book")) return;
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
            : refusalMessage(result)),
    );
  }

  async function pay(klass: TimetableClass, said: string | null = null) {
    if (!payReturnUrl) return;
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BuyResult>;
    try {
      outcome = await withAgreements(() =>
        forgetAfter(buy.start, { classId: klass.id, ...forWhom }),
      );
    } catch (error) {
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not start the payment. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(klass, outcome, "pay") || outcome.kind !== "done") return;
    const held = outcome.value;
    if (birthDateAsked(klass, held, "pay")) return;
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
    busy: [book, cancel, buy.start, buy.checkout, leave, place, tellMe].some((w) => w.isPending),
  };
  const on: TimetableHandlers = {
    open(klass) {
      setMessage(null);
      setLeaving(null);
      setOpenId(klass.id);
    },
    book(klass, online) {
      setOpenId(null);
      void bookIt(klass, online);
    },
    pay(klass) {
      setOpenId(null);
      void pay(klass);
    },
    async cancel(klass, booking) {
      setOpenId(null);
      const asked = await cancel.mutateAsync({ bookingId: booking.id });
      if (asked.result === "refused") done(refusalMessage(asked));
      else {
        setPreview({ classId: klass.id, state: asked.state, message: asked.message });
        setMessage(asked.message);
      }
    },
    async confirmCancel(klass, booking, asked) {
      const result = await cancel.mutateAsync({
        bookingId: booking.id,
        confirm: true,
        expect: asked.state,
      });
      setPreview(null);
      done(
        result.result === "refused"
          ? refusalMessage(result)
          : `${klass.title ?? "Class"}: ${result.message}`,
      );
    },
    async answer(waiting, yes) {
      setOpenId(null);
      try {
        const outcome = await withAgreements(() =>
          place.mutateAsync({ bookingId: waiting.id, yes }),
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
        done(purchaseErrorWords(error) ?? t("gym.waitlist.failed"));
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

  // Not designed yet: booking for a child (ADR 0540).
  const chooser =
    people.length > 1 ? (
      <Field className="gap-1 text-sm">
        <FieldLabel htmlFor={forId}>Booking for</FieldLabel>
        <Select
          value={chosen?.personId ?? ""}
          onValueChange={(value) => {
            setPersonId(value || null);
            setMessage(null);
            setNeeds(null);
            // A cancel asked for one person is never confirmed for another.
            setPreview(null);
          }}
          none="Me"
        >
          <SelectTrigger id={forId}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {people
              .filter((person) => !person.self)
              .map((person) => (
                <SelectItem key={person.personId} value={person.personId}>
                  {person.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Field>
    ) : null;

  return (
    <section className="grid gap-4" aria-label="Timetable">
      {/* Not designed yet: the host's answer after a press (and the cancel's question). */}
      {message ? <p role="status">{message}</p> : null}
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
        opened={opened ? openedClass(opened, data, link, on, now) : null}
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
