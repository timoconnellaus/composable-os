// Booking an event by name on a site (stage 183): the ticket, who's coming with what each pays, what
// they'd like to pay and a gift where the event asks, what giving a place up gives back, and one
// press. The same choices as the phone app's page (`useEventChoice`). Drawn in
// .kim/mockups/gym/events/ (book-on-the-website).
//
// What must be agreed to first, a parent's signature and a date of birth are the host's answers when
// it is pressed: each is asked for in place and the press is tried again. Free places are had at once
// (ADR 2431), so nobody is sent to a payment page for nothing. What it costs, the limits and who may
// have a place are the host's; for a page that sells several kinds of ticket by number, use
// ticketing-checkout.
import {
  type AgeRefusal,
  type AgreeInput,
  type AgreementsHooks,
  ageRefusal,
  agreementRefusal,
  asksBirthDate,
  forgetAfter,
  type PayingOrder,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  signingHooksOf,
  signingRefusal,
  withAgreements,
} from "@composable-os/client";
import type {
  Coming,
  EventChoice,
  EventOnSale,
  StartedOrder,
  TicketingHooks,
  TicketTypeOnSale,
} from "@composable-os/pack-ticketing/client";
import {
  asksAmount,
  bookingProblem,
  bookWords,
  comingName,
  costsMajor,
  familyOf,
  notNow,
  notNowWords,
  priceLine,
  stepRows,
  useEventChoice,
} from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { PullOut } from "../ticketing-my-tickets/pull-out.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Form,
} from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
import { WhoIsBooked } from "./who-is-booked.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type EventAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

export interface BookEventProps {
  /** The optional ones are a signed-in customer's: a visitor's client does not have them. */
  ticketing: Pick<TicketingHooks, "useStartOrder" | "useCheckout" | "usePlacesQuote"> &
    Partial<
      Pick<
        TicketingHooks,
        "useFamily" | "usePriceFor" | "useComing" | "usePullOut" | "useTellMe" | "useGiveBirthDate"
      > &
        SigningHooks
    >;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: EventAgreements | undefined;
  /** For credit and gift cards, used before the card (`createCreditHooks`). */
  credit?: PayHooks | undefined;
  event: EventOnSale;
  signedIn: boolean;
  /** The confirmation page, on one of the deployment's allowed sites. */
  returnUrl: string;
  /** Given the order, and a visitor's token, before they leave to pay. */
  onStarted?: ((order: StartedOrder) => void) | undefined;
  /** Where somebody on a plan signs in for their own price. */
  signInUrl?: string | undefined;
  /** Where they write to the business: for more people than the page books. */
  messageUrl?: string | undefined;
  /** The child it was opened for, a grading they are invited to: chosen in place of the parent. */
  opensFor?: string | null | undefined;
}

export function BookEvent(props: BookEventProps) {
  const { useComing } = props.ticketing;
  return props.signedIn && useComing ? (
    <Member {...props} useComing={useComing} />
  ) : (
    <ToBook {...props} places={[]} />
  );
}

/** A signed-in customer: who is going already, then the form when they want to bring somebody else. */
function Member({
  useComing,
  ...props
}: BookEventProps & { useComing: TicketingHooks["useComing"] }) {
  const coming = useComing(props.event.id);
  const [more, setMore] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (coming.error) return <FieldError>{t("event.notLoaded")}</FieldError>;
  if (coming.isPending) return <PageSkeleton inPage shape="form" label={t("event.who")} />;
  const places = (coming.data?.people ?? []).filter((one) => one.state === "going");
  const status = said ? <p role="status">{said}</p> : null;
  if (!places.length || more) {
    return (
      <div className="grid gap-4">
        {status}
        <ToBook {...props} places={places} />
      </div>
    );
  }
  const { usePullOut } = props.ticketing;
  return (
    <section className="grid gap-3" aria-label={t("event.going")}>
      {status}
      <h3 className="font-medium">{t("event.going")}</h3>
      <ul className="grid gap-1">
        {places.map((place) => (
          <li key={place.id} className="flex justify-between gap-4">
            <span>{comingName(place)}</span>
            <span className="text-sm text-muted-foreground">{signed(place)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          onClick={() => setMore(true)}
        >
          {t("event.more")}
        </Button>
        {usePullOut ? (
          <Button
            type="button"
            variant="ghost"
            className="max-md:h-11"
            onClick={() => setLeaving(true)}
          >
            {t("event.cantMakeIt")}
          </Button>
        ) : null}
      </div>
      {leaving && usePullOut ? (
        <PullOut
          ticketing={{ usePullOut }}
          places={places}
          friend={props.event.friend}
          onClose={() => setLeaving(false)}
          onDone={(words) => {
            setLeaving(false);
            setSaid(words);
            void coming.refetch?.();
          }}
        />
      ) : null}
    </section>
  );
}

/** Whether a guest has signed from their own link. */
const signed = (place: Coming): string =>
  place.kind !== "guest"
    ? t("event.isGoing")
    : t(
        place.link === "signed"
          ? "event.linkSigned"
          : place.link === "emailed"
            ? "event.linkEmailed"
            : "event.linkToSend",
      );

function ToBook({
  ticketing,
  agreements,
  credit,
  event,
  signedIn,
  returnUrl,
  onStarted,
  signInUrl,
  messageUrl,
  opensFor,
  places,
}: BookEventProps & { places: readonly Coming[] }) {
  const id = useId();
  const choice = useEventChoice({ useState }, ticketing, event, places, opensFor);
  const { type } = choice;
  const start = ticketing.useStartOrder();
  const checkout = ticketing.useCheckout();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  const [birth, setBirth] = useState<(AgeRefusal & { personId: string }) | null>(null);
  const [signs, setSigns] = useState<SigningRefusal | null>(null);
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // A visitor's agreements: this component's state only, kept if the order does not start
  // (nothing typed twice), forgotten once it starts and when they leave the page.
  const [agreed, setAgreed] = useState<AgreeInput[] | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useForgetOnLeave(() => setAgreed(null));
  const signing = signingHooksOf(ticketing);
  const { useGiveBirthDate, useFamily, useTellMe } = ticketing;

  async function book(given: AgreeInput[] | null = agreed) {
    const line = choice.ready();
    if (!line || busy) return;
    setProblem(null);
    setBusy(true);
    try {
      const { object: _object, id: ticketTypeId, ...extras } = line;
      const outcome = await withAgreements((previous) =>
        forgetAfter(start, {
          lines: [{ ticketTypeId, ...extras }],
          pay: "full",
          ...(signedIn ? {} : { email }),
          ...(!signedIn && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        }),
      );
      if (outcome.kind !== "done") setAgreed(null);
      if (outcome.kind === "due") {
        if (agreements) setDue(outcome.documents);
        else setProblem(outcome.documents.map((one) => one.title).join(", "));
        return;
      }
      if (outcome.kind === "minor_payer") {
        setProblem(outcome.message);
        return;
      }
      const order = outcome.value;
      setAgreed(null);
      onStarted?.(order);
      if (credit && order.total > 0) {
        setPaying({ id: order.id, token: order.token });
        return;
      }
      // With nothing to pay, the host books it here and answers with the page to go to.
      const page = await checkout.mutateAsync({
        id: order.id,
        ...(order.token ? { token: order.token } : {}),
        returnUrl,
      });
      window.location.assign(page.url);
    } catch (error) {
      const age = ageRefusal(error);
      const sign = signingRefusal(error);
      const refused = agreementRefusal(error);
      if (refused) setAgreed(null);
      if (asksBirthDate(age) && useGiveBirthDate) setBirth(age);
      else if (sign && signing) setSigns(sign);
      else setProblem(refused?.message ?? bookingProblem(error));
    } finally {
      setBusy(false);
    }
  }

  if (due && agreements) {
    const shared = {
      agreements,
      documents: due,
      continueLabel: t("event.agreeAndBook"),
      onCancel: () => setDue(null),
    };
    return signedIn ? (
      <MemberAgreementStep
        {...shared}
        onAgreed={(copy) => {
          setDue(null);
          setSaid(copy);
          void book(null);
        }}
      />
    ) : (
      <GuestAgreementStep
        {...shared}
        onAgreed={(given) => {
          setDue(null);
          setAgreed(given);
          void book(given);
        }}
      />
    );
  }
  if (birth && useGiveBirthDate) {
    return (
      <BirthDateStep
        asked={birth}
        hooks={{ useGiveBirthDate }}
        onCancel={() => setBirth(null)}
        onGiven={() => {
          setBirth(null);
          void book();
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
          void book();
        }}
      />
    );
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

  const closed = type ? notNowWords(event, type) : t("event.notOn");
  const several = event.ticketTypes.length > 1;
  return (
    <Form
      className="grid max-w-xl gap-6"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void book();
      }}
    >
      {several ? (
        <FieldSet className="gap-1">
          <FieldLegend variant="label" className="mb-0">
            {t("event.which")}
          </FieldLegend>
          <RadioGroup
            className="gap-0"
            aria-label={t("event.which")}
            value={type?.id ?? ""}
            onValueChange={choice.pick}
          >
            {event.ticketTypes.map((one) => (
              <Field key={one.id} orientation="horizontal" className="min-h-11">
                <RadioGroupItem id={`${id}-${one.id}`} value={one.id} />
                <FieldLabel htmlFor={`${id}-${one.id}`} className="flex-1 font-normal">
                  {one.name}
                </FieldLabel>
                <span className="text-sm text-muted-foreground">
                  {notNowWords(event, one) ?? priceLine(one)}
                </span>
              </Field>
            ))}
          </RadioGroup>
        </FieldSet>
      ) : type ? (
        <p>{priceLine(type)}</p>
      ) : null}
      {!signedIn && signInUrl && type && type.members !== null ? (
        <p className="text-sm">
          {t("event.signInPrice")}{" "}
          <a href={signInUrl} className="underline">
            {t("event.signIn")}
          </a>
        </p>
      ) : null}
      {closed || !type ? (
        <Closed
          words={closed ?? t("event.notOn")}
          event={event}
          type={type ?? null}
          useTellMe={useTellMe}
        />
      ) : (
        <>
          {signedIn && useFamily ? (
            <WithFamily useFamily={useFamily}>
              {(family) => (
                <WhoIsBooked
                  ticketing={ticketing}
                  event={event}
                  type={type}
                  choice={choice}
                  family={family}
                  messageUrl={messageUrl}
                />
              )}
            </WithFamily>
          ) : (
            <WhoIsBooked
              ticketing={ticketing}
              event={event}
              type={type}
              choice={choice}
              family={null}
              messageUrl={messageUrl}
            />
          )}
          <Giving event={event} type={type} choice={choice} />
          <IfYouCant event={event} type={type} />
          {signedIn ? null : (
            <Field need="required" missing={t("event.emailMissing")} className="gap-1">
              <FieldLabel htmlFor={`${id}-email`}>{t("event.email")}</FieldLabel>
              <Input
                id={`${id}-email`}
                className="max-md:h-11"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
          )}
          {said ? <p role="status">{said}</p> : null}
          {choice.said || problem ? <FieldError>{choice.said ?? problem}</FieldError> : null}
          <Button type="submit" className="justify-self-start max-md:h-11" disabled={busy}>
            {bookWords(choice)}
          </Button>
        </>
      )}
    </Form>
  );
}

function WithFamily({
  useFamily,
  children,
}: {
  useFamily: TicketingHooks["useFamily"];
  children: (family: ReturnType<typeof familyOf>) => ReactNode;
}) {
  return children(familyOf(useFamily().data));
}

/** What they pay where they say it themselves, and something on top for the event's cause. */
function Giving({
  event,
  type,
  choice,
}: {
  event: EventOnSale;
  type: TicketTypeOnSale;
  choice: EventChoice;
}) {
  const id = useId();
  const { payWhat } = type;
  return (
    <>
      {payWhat && asksAmount(type, choice) ? (
        <Field className="gap-1">
          <FieldLabel htmlFor={`${id}-amount`}>
            {t(choice.count > 1 ? "event.amountEach" : "event.amount")}
          </FieldLabel>
          <Input
            id={`${id}-amount`}
            className="max-w-40 max-md:h-11"
            inputMode="decimal"
            placeholder={payWhat.suggested ? costsMajor(payWhat.suggested, choice.currency) : ""}
            value={choice.choice.amount}
            onChange={(e) => choice.setAmount(e.target.value)}
          />
          {payWhat.least ? (
            <FieldDescription>
              {t("event.atLeast", { price: costsMajor(payWhat.least, choice.currency) })}
            </FieldDescription>
          ) : null}
        </Field>
      ) : null}
      {event.cause ? (
        <Field need="optional" className="gap-1">
          <FieldLabel htmlFor={`${id}-gift`}>{t("event.gift", { cause: event.cause })}</FieldLabel>
          <Input
            id={`${id}-gift`}
            className="max-w-40 max-md:h-11"
            inputMode="decimal"
            value={choice.choice.gift}
            onChange={(e) => choice.setGift(e.target.value)}
          />
          <FieldDescription>{t("event.giftHint")}</FieldDescription>
        </Field>
      ) : null}
    </>
  );
}

/** What giving a place up gives back, by when: said before they pay. */
export function IfYouCant({ event, type }: { event: EventOnSale; type: TicketTypeOnSale }) {
  // What is free gives nothing back, so there is nothing to say of money.
  const rows = type.price === 0 ? [] : stepRows(type, event.timeZone);
  if (!rows.length && !event.friend) return null;
  return (
    <div className="grid gap-1">
      <h3 className="text-sm font-medium">{t("event.ifYouCant")}</h3>
      {rows.length ? (
        <dl className="grid gap-1 text-sm">
          {rows.map((row) => (
            <div key={row.when} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{row.when}</dt>
              <dd>{row.what}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {event.friend ? <p className="text-sm">{t("event.friend")}</p> : null}
    </div>
  );
}

/** Full, or not on sale yet: a signed-in customer may ask to be told once. */
function Closed({
  words,
  event,
  type,
  useTellMe,
}: {
  words: string;
  event: EventOnSale;
  type: TicketTypeOnSale | null;
  useTellMe: TicketingHooks["useTellMe"] | undefined;
}) {
  return (
    <div className="grid justify-items-start gap-3">
      <p>{words}</p>
      {type && useTellMe && notNow(event, type) !== "over" ? (
        <TellMe key={type.id} useTellMe={useTellMe} event={event} type={type} />
      ) : null}
    </div>
  );
}

function TellMe({
  useTellMe,
  event,
  type,
}: {
  useTellMe: TicketingHooks["useTellMe"];
  event: EventOnSale;
  type: TicketTypeOnSale;
}) {
  const tell = useTellMe();
  const [asked, setAsked] = useState(type.asked);
  const [problem, setProblem] = useState(false);
  const press = () => {
    setProblem(false);
    tell.mutateAsync({ ticketTypeId: type.id, on: !asked }).then(
      (answer) => setAsked(answer.asked),
      () => setProblem(true),
    );
  };
  return (
    <>
      {asked ? <p role="status">{t("event.tellMeOn")}</p> : null}
      {problem ? <FieldError>{t("event.pullOutProblem")}</FieldError> : null}
      <Button
        type="button"
        variant={asked ? "outline" : "default"}
        className="max-md:h-11"
        disabled={tell.isPending}
        onClick={press}
      >
        {t(
          asked
            ? "event.tellMeOff"
            : notNow(event, type) === "not_yet"
              ? "event.tellMeOpen"
              : "event.tellMe",
        )}
      </Button>
    </>
  );
}
