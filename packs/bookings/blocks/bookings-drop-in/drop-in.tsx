// Paying for one class on a gym's site (stage 31a step 8, a drop-in): the week's classes for a
// visitor, each with "Pay for this class". The host holds a place while they pay, prices it, and
// books them when the payment provider confirms it; an unpaid order lets the place go after a few
// minutes. Whether a class can be paid for, its price, the places left and the rules are the
// host's: this shows its answers and sends the buyer to the provider's page. Web only: a native
// block never buys (the block lint).
//
// What must be agreed to first (a waiver, a health form: stage 44) is the host's answer too: when
// "Pay" is refused with it, the documents are shown inline (the web-agree block's step) and "Pay"
// is tried again. A visitor's agreements travel in the buying call and are recorded with the order;
// a member's are recorded as they agree. What a visitor typed, drew and answered is held in memory
// only until that call. A minor whose purchase needs the payer's agreement is told a parent or
// guardian buys it.
import {
  type AgeRefusal,
  type AgreeInput,
  type AgreementsHooks,
  ageRefusal,
  agreementRefusal,
  asksBirthDate,
  forgetAfter,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  signingHooksOf,
  signingRefusal,
  withAgreements,
} from "@composable-os/client";
import type { BookingsHooks, TimetableClass } from "@composable-os/pack-bookings/client";
import {
  type AdultRefused,
  adultAsk,
  cancelledLine,
  classTime,
  coachOf,
  formatAmount,
  onlinePart,
  opensLabel,
  placesLabel,
  refusalMessage,
  useAdultAnswers,
  useBring,
} from "@composable-os/pack-bookings/client";
import { type FormEvent, useRef, useState } from "react";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type DropInAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

/** `useGiveBirthDate` is a signed-in member's: a visitor signs in for a class with ages. */
type Hooks = Pick<BookingsHooks, "useTimetable" | "useBuy" | "useWhatToBring" | "useChangeGear"> &
  Partial<Pick<BookingsHooks, "useGiveBirthDate"> & SigningHooks>;

/** What the buyer is shown before they leave for the provider's page. */
export interface StartedDropIn {
  orderId: string;
  bookingId: string;
  token: string | null;
}

/**
 * `signedIn`: the buyer is a signed-in member (no email asked). `returnUrl`: where the provider
 * sends them back, on one of the deployment's allowed sites; coming back books nothing, the
 * verified payment does. `onStarted` is called before they leave (keep a guest's token).
 * `agreements`: the agreements hooks, for what must be agreed to first (without them, a refusal
 * only names the documents).
 */
export function DropIn({
  bookings,
  agreements,
  credit,
  signedIn,
  returnUrl,
  onStarted,
  from,
  to,
}: {
  bookings: Hooks;
  agreements?: DropInAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks | undefined;
  signedIn: boolean;
  returnUrl: string;
  onStarted?: (started: StartedDropIn) => void;
  from?: string;
  to?: string;
}) {
  const timetable = bookings.useTimetable({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
  const [chosen, setChosen] = useState<TimetableClass | null>(null);
  if (timetable.isPending) return <PageSkeleton inPage shape="list" label="the timetable" />;
  if (timetable.error || !timetable.data) {
    return <FieldError>We could not load the timetable. Try again soon.</FieldError>;
  }
  if (chosen) {
    return (
      <PayForm
        klass={chosen}
        bookings={bookings}
        agreements={agreements}
        credit={credit}
        signedIn={signedIn}
        returnUrl={returnUrl}
        onStarted={onStarted}
        onBack={() => setChosen(null)}
      />
    );
  }
  // One on now is still on the timetable, but there is no paying for it any more.
  const classes = timetable.data.classes.filter((klass) => !klass.running);
  return (
    <section className="grid gap-4" aria-label="Pay for a class">
      {classes.length === 0 ? <EmptyState title="No classes in these days." /> : null}
      <ul className="grid gap-2">
        {classes.map((klass) => (
          <li
            key={klass.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
          >
            <div className="grid gap-1">
              <strong className={klass.state === "cancelled" ? "line-through" : undefined}>
                {klass.title ?? "Class"}
              </strong>
              <span>{classTime(klass)}</span>
              <span className="text-muted-foreground text-sm">
                {klass.state === "cancelled"
                  ? cancelledLine(klass)
                  : [
                      opensLabel(klass),
                      klass.ages,
                      coachOf(klass),
                      klass.room?.name,
                      onlinePart(klass),
                      placesLabel(klass.places),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </span>
            </div>
            {/* Nothing to pay for until it opens, or once it is off. */}
            {klass.state === "cancelled" || opensLabel(klass) ? null : (
              <Button variant="outline" className="max-md:h-11" onClick={() => setChosen(klass)}>
                Pay for {klass.title ?? "this class"}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PayForm({
  klass,
  bookings,
  agreements,
  credit,
  signedIn,
  returnUrl,
  onStarted,
  onBack,
}: {
  klass: TimetableClass;
  bookings: Omit<Hooks, "useTimetable">;
  agreements: DropInAgreements | undefined;
  credit: PayHooks | undefined;
  signedIn: boolean;
  returnUrl: string;
  onStarted: ((started: StartedDropIn) => void) | undefined;
  onBack: () => void;
}) {
  const buy = bookings.useBuy();
  // What it needs, priced by the host with the class in one payment.
  const bring = useBring({ useState }, bookings, { classId: klass.id });
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // A member's "a copy is on its way", kept while the payment starts.
  const [said, setSaid] = useState<string | null>(null);
  // What the host said must be agreed to first, and a minor's "a parent or guardian buys it".
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  const [minor, setMinor] = useState<string | null>(null);
  // A class for some ages, and no date of birth held: asked for here, once (stage 144).
  const [needs, setNeeds] = useState<(AgeRefusal & { personId: string }) | null>(null);
  // A parent or guardian signs first (ADR 2232).
  const [signs, setSigns] = useState<SigningRefusal | null>(null);
  // Which adult comes with a child, or a tick (stage 167): asked for, and what they answered.
  const [adult, setAdult] = useState<AdultRefused | null>(null);
  const answers = useAdultAnswers({ useRef });
  const signing = signingHooksOf(bookings);
  // A visitor's agreements for this attempt: in this component's state only (never the app's
  // cache), kept if the payment cannot start so nothing is typed twice, forgotten once it starts,
  // when they go back, and when they leave the page.
  const [agreed, setAgreed] = useState<AgreeInput[] | null>(null);
  const [busy, setBusy] = useState(false);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  useForgetOnLeave(() => setAgreed(null));
  const name = klass.title ?? "Class";

  /** Starts the order (with a visitor's agreements, once given) and opens the payment page. */
  async function pay(given: AgreeInput[] | null = agreed) {
    setMessage(null);
    setProblem(null);
    setBusy(true);
    try {
      const outcome = await withAgreements((previous) =>
        forgetAfter(buy.start, {
          classId: klass.id,
          ...bring.gear,
          ...(signedIn ? {} : { email }),
          ...answers.of(klass.id),
          // A version replaced meanwhile: ask again with none, and the host names what is due now.
          ...(!signedIn && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        }),
      );
      if (outcome.kind === "due") {
        setAgreed(null);
        if (agreements) setDue(outcome.documents);
        else {
          setProblem(
            `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
          );
        }
        return;
      }
      if (outcome.kind === "minor_payer") {
        setAgreed(null);
        setMinor(outcome.message);
        return;
      }
      const held = outcome.value;
      const age = ageRefusal(held);
      if (bookings.useGiveBirthDate && asksBirthDate(age)) {
        setNeeds(age);
        return;
      }
      const who = adultAsk(held);
      if (who) {
        setAdult(who);
        return;
      }
      if (held.result === "refused") {
        setMessage(refusalMessage(held));
        return;
      }
      // Recorded with the order: nothing of it is kept here any more.
      setAgreed(null);
      onStarted?.({ orderId: held.orderId, bookingId: held.bookingId, token: held.token });
      if (credit) {
        setPaying({ id: held.orderId, token: held.token });
        return;
      }
      setMessage(`Your place is held. ${formatAmount(held.total, held.currency)} to pay.`);
      const page = await forgetAfter(buy.checkout, {
        id: held.orderId,
        ...(held.token ? { token: held.token } : {}),
        returnUrl,
      });
      window.location.assign(page.url);
    } catch (error) {
      const sign = signingRefusal(error);
      if (sign && signing) {
        setSigns(sign);
        return;
      }
      const refusal = agreementRefusal(error);
      if (refusal?.kind === "read_again" || refusal?.kind === "changed") setAgreed(null);
      setProblem(purchaseErrorWords(error) ?? "We could not start the payment. Try again soon.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (bring.ready()) await pay();
  }

  if (paying && credit) {
    return (
      <PayOrder
        credit={credit}
        order={paying}
        returnUrl={returnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }
  if (minor) {
    return (
      <section className="grid gap-3" aria-label={`Pay for ${name}`}>
        <FieldError>{minor}</FieldError>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
      </section>
    );
  }
  if (needs && bookings.useGiveBirthDate) {
    return (
      <BirthDateStep
        hooks={{ useGiveBirthDate: bookings.useGiveBirthDate }}
        asked={needs}
        continueLabel="Continue to payment"
        onCancel={() => setNeeds(null)}
        onGiven={() => {
          setNeeds(null);
          void pay();
        }}
      />
    );
  }
  if (adult) {
    return (
      <AdultStep
        asked={adult}
        gear={{ bookings, classId: klass.id }}
        continueLabel="Continue to payment"
        onCancel={() => setAdult(null)}
        onAnswer={(answer) => {
          answers.add(klass.id, null, answer);
          setAdult(null);
          void pay();
        }}
      />
    );
  }
  if (signs && signing) {
    return (
      <SignStep
        asked={signs}
        hooks={signing}
        onCancel={() => setSigns(null)}
        onSigned={() => {
          setSigns(null);
          void pay();
        }}
      />
    );
  }
  if (due && agreements) {
    const back = () => setDue(null);
    return signedIn ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={due}
        continueLabel="Agree and pay"
        onCancel={back}
        onAgreed={(copy) => {
          setDue(null);
          setSaid(copy);
          void pay(null);
        }}
      />
    ) : (
      <GuestAgreementStep
        agreements={agreements}
        documents={due}
        onCancel={back}
        onAgreed={(given) => {
          setDue(null);
          setAgreed(given);
          void pay(given);
        }}
      />
    );
  }

  return (
    <Form onSubmit={submit} className="grid gap-4" aria-label={`Pay for ${name}`}>
      <div className="grid gap-1">
        <strong>{name}</strong>
        <span>{classTime(klass)}</span>
      </div>
      <WhatToBring bring={bring} />
      {signedIn ? null : (
        <Field need="required" missing="Add your email" className="gap-1">
          <FieldLabel htmlFor="drop-in-email">Your email</FieldLabel>
          <Input
            id="drop-in-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      )}
      {said ? <p role="status">{said}</p> : null}
      {agreed ? (
        <p className="text-sm" data-agreed={agreed.length}>
          What you agreed to is kept for this payment: press Pay to try again.
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {(bring.missing ?? bring.added) ? (
        <p className="text-muted-foreground text-sm">{bring.missing ?? bring.added}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Opening the payment page…" : "Pay"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setAgreed(null);
            onBack();
          }}
        >
          Back
        </Button>
      </div>
    </Form>
  );
}
