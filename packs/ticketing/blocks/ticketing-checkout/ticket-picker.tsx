// Choosing tickets and paying, for a site (stage 27): quantities per ticket type, pay in full or
// by deposit when every chosen type offers one, then the payment provider's page. And paying what
// is still owed on a part-paid order. The host prices the order, holds the places, refuses what
// cannot be bought and decides what may be charged; this asks and shows what it answers.
//
// What must be agreed to first (stage 44: a waiver on the event) is the host's answer too: when
// "Pay" is refused with it, the documents are shown inline (the web-agree block's step) and "Pay"
// is tried again (issue #292). A visitor's agreements travel in the buying call, held in memory
// until then; a member's are recorded as they agree. A minor is told a parent or guardian buys it.
//
// A ticket type may be for some people only and may have an offer (stage 170): one for others is left
// out, and with an offer or a promo code the total is the host's own (`order.quote`).
//
// What people on a plan pay and what giving a ticket up gives back are said beside each (stage 183).
// To book people by name, or where the buyer says what they pay, use ticketing-book-event.
import {
  type AgreeInput,
  type AgreementsHooks,
  agreementRefusal,
  forgetAfter,
  formatDay,
  formatMinor,
  forWords,
  openWords,
  orderCode,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
  showsWho,
  whoRefusal,
  withAgreements,
} from "@composable-os/client";
import type {
  EventOnSale,
  StartedOrder,
  TicketingHooks,
} from "@composable-os/pack-ticketing/client";
import {
  availabilityLabel,
  eventCurrency,
  formatMoney,
  formatPrice,
  memberLine,
  minorFromInput,
  stepRows,
} from "@composable-os/pack-ticketing/client";
import { type FormEvent, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
import { PromoCode } from "../web-who-can/promo-code.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type TicketAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

/** What the host said when it refused, in the buyer's words. */
function refusal(error: unknown): string | null {
  if (!error) return null;
  // Agreements and the connection (stage 44): what changed, a minor, offline.
  const words =
    whoRefusal(error)?.message ?? purchaseErrorWords(error) ?? agreementRefusal(error)?.message;
  if (words) return words;
  const rule = (error as { details?: { details?: { rule?: string }; rule?: string } }).details;
  switch (rule?.details?.rule ?? rule?.rule) {
    case "capacity":
      return "There are not enough places left for that many. Choose fewer.";
    case "sale_window":
      return "These tickets are not on sale right now.";
    case "max_per_order":
      return "That is more than one order may hold. Choose fewer.";
    default:
      return "We could not start your order. Try again in a moment.";
  }
}

/**
 * The picker and checkout. `signedIn`: the buyer is a signed-in customer (no email asked).
 * `returnUrl`: the confirmation page, on one of the deployment's allowed sites; it gets the order
 * (and a guest's token) from `onStarted`, which is called before the buyer leaves.
 * `agreements`: for what must be agreed to first, shown inline; without it, the refusal is only
 * named.
 */
export function TicketPicker({
  ticketing,
  agreements,
  credit,
  event,
  signedIn,
  returnUrl,
  onStarted,
}: {
  ticketing: Pick<
    TicketingHooks,
    "useCheckout" | "useStartOrder" | "useTicketPicker" | "useTicketQuote"
  >;
  agreements?: TicketAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks | undefined;
  event: EventOnSale;
  signedIn: boolean;
  returnUrl: string;
  onStarted: (order: StartedOrder) => void;
}) {
  const picker = ticketing.useTicketPicker(event);
  // The currency is the host's, given with the prices; the picker states none of its own.
  const currency = eventCurrency(event);
  const start = ticketing.useStartOrder();
  const checkout = ticketing.useCheckout();
  const [promo, setPromo] = useState<string | null>(null);
  // The host's price of what is chosen, once an offer, a code or a member's price may change it.
  const offers = event.ticketTypes.some(
    (type) => type.offer !== null || type.members !== null || type.payWhat !== null,
  );
  const quote = ticketing.useTicketQuote(picker.lines, promo, offers || promo !== null);
  const priced = quote.data ?? null;
  const code = promo ? orderCode(priced) : null;
  const [email, setEmail] = useState("");
  const [pay, setPay] = useState<"full" | "deposit">("full");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // What the host said must be agreed to first.
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  // A visitor's agreements: this component's state only, kept if the order does not start
  // (nothing typed twice), forgotten once it starts and when they leave the page.
  const [agreed, setAgreed] = useState<AgreeInput[] | null>(null);
  // A member's "a copy is on its way".
  const [said, setSaid] = useState<string | null>(null);
  useForgetOnLeave(() => setAgreed(null));
  const byDeposit = picker.estimate.deposit !== null;

  async function buy(given: AgreeInput[] | null = agreed) {
    setProblem(null);
    setBusy(true);
    try {
      const outcome = await withAgreements((previous) =>
        forgetAfter(start, {
          lines: picker.lines,
          pay: byDeposit ? pay : "full",
          // A code that was refused, or is not needed, is not sent: the price shown is the one paid.
          ...(promo && code === "applied" ? { code: promo } : {}),
          ...(signedIn ? {} : { email }),
          ...(!signedIn && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        }),
      );
      if (outcome.kind !== "done") setAgreed(null);
      if (outcome.kind === "due") {
        if (agreements) setDue(outcome.documents);
        else {
          setProblem(
            `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
          );
        }
        return;
      }
      if (outcome.kind === "minor_payer") {
        setProblem(outcome.message);
        return;
      }
      const order = outcome.value;
      // Recorded with the order: nothing of it is kept here any more.
      setAgreed(null);
      onStarted(order);
      if (credit) {
        setPaying({ id: order.id, token: order.token });
        return;
      }
      const page = await checkout.mutateAsync({
        id: order.id,
        ...(order.token ? { token: order.token } : {}),
        returnUrl,
      });
      window.location.assign(page.url);
    } catch (error) {
      if (agreementRefusal(error)) setAgreed(null);
      setProblem(refusal(error));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void buy();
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
          void buy(null);
        }}
      />
    ) : (
      <GuestAgreementStep
        agreements={agreements}
        documents={due}
        continueLabel="Agree and pay"
        onCancel={back}
        onAgreed={(given) => {
          setDue(null);
          setAgreed(given);
          void buy(given);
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

  /** What is paid in full: the host's price once it has given one. */
  const full = (
    <>
      {priced && priced.discount === 0 ? (
        formatMoney(priced.total, currency)
      ) : priced ? (
        <>
          <s className="text-muted-foreground">
            <span className="sr-only">Usually </span>
            {formatMoney(picker.estimate.full, currency)}
          </s>{" "}
          {formatMoney(priced.total, currency)}
          {priced.deal ? ` with ${priced.deal.title}` : ""}
        </>
      ) : (
        formatMoney(picker.estimate.full, currency)
      )}
    </>
  );

  return (
    <Form onSubmit={submit} className="grid gap-4">
      {event.ticketTypes
        .filter((type) => showsWho(type.who))
        .map((type) => (
          <div key={type.id} className="grid gap-1">
            <Field className="gap-1">
              <FieldLabel htmlFor={`qty-${type.id}`}>
                {type.name} · {formatPrice(type.price, currency)}
                {type.deposit !== null ? ` (deposit ${formatPrice(type.deposit, currency)})` : ""}
                {type.offer && type.offer.amount < type.offer.usual
                  ? ` · ${formatMinor(type.offer.amount, currency)} with ${type.offer.title}`
                  : ""}
              </FieldLabel>
              <Input
                id={`qty-${type.id}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={picker.max(type)}
                disabled={picker.max(type) === 0 || type.who.needs !== null}
                value={picker.quantities[type.id] ?? 0}
                onChange={(e) => picker.set(type.id, Number(e.target.value))}
              />
            </Field>
            {type.who.words ? (
              <span className="text-sm text-muted-foreground">
                {[forWords(type.who), openWords(type.who.needs)].filter(Boolean).join(". ")}
              </span>
            ) : null}
            {memberLine(type) ? (
              <span className="text-sm text-muted-foreground">{memberLine(type)}</span>
            ) : null}
            {type.price === 0
              ? null
              : stepRows(type, event.timeZone).map((row) => (
                  <span key={row.when} className="text-sm text-muted-foreground">
                    {`${row.when}: ${row.what}`}
                  </span>
                ))}
            {type.offer?.gift ? (
              <span className="text-sm">Free with it: {type.offer.gift}</span>
            ) : null}
            {availabilityLabel(type.availability) ? (
              <span className="text-sm text-muted-foreground">
                {availabilityLabel(type.availability)}
              </span>
            ) : null}
          </div>
        ))}
      {byDeposit ? (
        <FieldSet className="gap-2">
          <FieldLegend variant="label" className="mb-0">
            How would you like to pay?
          </FieldLegend>
          <RadioGroup
            className="gap-1"
            aria-label="How would you like to pay?"
            value={pay}
            onValueChange={(value) => setPay(value as typeof pay)}
          >
            <Field orientation="horizontal" className="min-h-11">
              <RadioGroupItem id="pay-full" value="full" />
              <FieldLabel htmlFor="pay-full" className="font-normal">
                In full: {full}
              </FieldLabel>
            </Field>
            <Field orientation="horizontal" className="min-h-11">
              <RadioGroupItem id="pay-deposit" value="deposit" />
              <FieldLabel htmlFor="pay-deposit" className="font-normal">
                A deposit now: {formatMoney(picker.estimate.deposit ?? 0, currency)}, the rest by
                the date on your ticket type
              </FieldLabel>
            </Field>
          </RadioGroup>
        </FieldSet>
      ) : (
        <p>{picker.empty ? "Choose your tickets." : full}</p>
      )}
      {picker.empty ? null : (
        <PromoCode value={promo} answer={code} busy={quote.isPending} onChange={setPromo} />
      )}
      {signedIn ? null : (
        <Field need="required" missing="Add your email" className="gap-1">
          <FieldLabel htmlFor="buyer-email">Email (your tickets are sent here)</FieldLabel>
          <Input
            id="buyer-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      )}
      {said ? <p role="status">{said}</p> : null}
      {agreed ? (
        <p className="text-sm">
          What you agreed to is kept for this order: press Pay to try again.
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Button type="submit" disabled={picker.empty || busy || (promo !== null && quote.isPending)}>
        {busy ? "Opening the payment page…" : "Pay"}
      </Button>
    </Form>
  );
}

/**
 * Paying what is still owed on a part-paid order, in one go or a part of it. The host decides
 * what may be charged (a part at least its minimum, never more than the balance).
 */
export function BalancePayment({
  ticketing,
  credit,
  order,
  returnUrl,
}: {
  ticketing: Pick<TicketingHooks, "useCheckout" | "useOrder">;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks | undefined;
  order: { id: string; token?: string | null };
  returnUrl: string;
}) {
  const current = ticketing.useOrder(order);
  const checkout = ticketing.useCheckout();
  const [part, setPart] = useState("");
  // How much is being paid, when credit may pay some of it first.
  const [paying, setPaying] = useState<number | null>(null);
  const data = current.data;
  if (!data)
    return current.isPending ? <PageSkeleton inPage shape="record" label="your order" /> : null;
  if (data.state !== "part_paid") return null;
  const partAmount = minorFromInput(part, data.currency);

  async function open(amount: number | null) {
    if (credit) {
      setPaying(amount ?? data?.balance ?? null);
      return;
    }
    const page = await checkout.mutateAsync({
      id: order.id,
      ...(order.token ? { token: order.token } : {}),
      returnUrl,
      ...(amount === null ? {} : { amount }),
    });
    window.location.assign(page.url);
  }

  if (paying !== null && credit) {
    return (
      <PayOrder
        credit={credit}
        order={order}
        amount={paying}
        returnUrl={returnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }
  return (
    <div className="grid gap-3">
      <p>
        Still to pay: {formatMoney(data.balance, data.currency)}
        {data.balanceDueAt ? `, by ${formatDay(data.balanceDueAt)}` : ""}.
      </p>
      <Button onClick={() => open(data.balance)} disabled={checkout.isPending}>
        Pay it all
      </Button>
      <div className="grid gap-1">
        <Field className="gap-1">
          <FieldLabel htmlFor="part">Or pay part of it</FieldLabel>
          <Input
            id="part"
            inputMode="decimal"
            value={part}
            onChange={(e) => setPart(e.target.value)}
          />
        </Field>
        <Button
          onClick={() => open(partAmount)}
          disabled={checkout.isPending || partAmount === null}
        >
          Pay this amount
        </Button>
      </div>
      {checkout.error ? (
        <FieldError>
          That amount cannot be paid. It must be at least the minimum, and no more than you owe.
        </FieldError>
      ) : null}
    </div>
  );
}
