// Buying a gift card (stage 155), for the web: an amount, who it is for and their email, a message,
// and the day it is sent. The amounts are the business's (giftCard.forSale); the host starts the
// order (giftCard.buy), the payment provider takes the money, and the host emails the card to them
// on its day, with a code to spend or add to their credit. Nothing here ever shows the code. The two
// names are what the card says ("Mum and Dad"), so each is one box.
import {
  addDays,
  type CreditHooks,
  creditErrorWords,
  formatDay,
  formatMinor,
  type PayingOrder,
  todayIn,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";

export type GiftCardHooks = PayHooks & Pick<CreditHooks, "useGiftCardsForSale" | "useBuyGiftCard">;

/**
 * `signedIn`: the buyer is a signed-in customer (no email of theirs is asked). `returnUrl`: the
 * page the provider sends them back to. `onStarted` is called before they pay (keep a guest's
 * token).
 */
export function BuyGiftCard({
  credit,
  signedIn,
  returnUrl,
  fromName: from = "",
  onStarted,
}: {
  credit: GiftCardHooks;
  signedIn: boolean;
  returnUrl: string;
  /** The buyer's name, where the page knows it. */
  fromName?: string;
  onStarted?: (order: PayingOrder) => void;
}) {
  const sale = credit.useGiftCardsForSale();
  const buy = credit.useBuyGiftCard();
  const [chosen, setChosen] = useState<number | null>(null);
  const [toName, setToName] = useState("");
  const [toEmail, setToEmail] = useState("");
  const [fromName, setFromName] = useState(from);
  const [message, setMessage] = useState("");
  const [sendOn, setSendOn] = useState("");
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [paying, setPaying] = useState<PayingOrder | null>(null);

  if (sale.isPending) return <PageSkeleton inPage shape="form" label="gift cards" />;
  if (sale.error || !sale.data) {
    return <FieldError>We could not load the gift cards. Try again soon.</FieldError>;
  }
  const { amounts, currency, years, maxDaysAhead } = sale.data;
  if (!amounts.length || !currency) return <EmptyState title="Gift cards are not sold here." />;
  const amount = chosen !== null && amounts.includes(chosen) ? chosen : (amounts[0] ?? 0);
  if (paying) {
    return (
      <PayOrder
        credit={credit}
        order={paying}
        returnUrl={returnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }
  const today = todayIn();

  return (
    <Form
      className="grid gap-5"
      aria-label="Buy a gift card"
      onSubmit={async (event) => {
        event.preventDefault();
        setProblem(null);
        try {
          const started = await buy.mutateAsync({
            amount,
            toName: toName.trim(),
            toEmail: toEmail.trim(),
            fromName: fromName.trim(),
            ...(message.trim() ? { message: message.trim() } : {}),
            ...(sendOn ? { sendOn } : {}),
            ...(signedIn ? {} : { email: email.trim() }),
          });
          const order = { id: started.orderId, token: started.token };
          onStarted?.(order);
          setPaying(order);
        } catch (error) {
          setProblem(creditErrorWords(error));
        }
      }}
    >
      <FieldSet className="gap-2">
        <FieldLegend variant="label" className="mb-0">
          How much?
        </FieldLegend>
        <RadioGroup
          className="flex flex-wrap gap-x-6 gap-y-1"
          aria-label="How much?"
          value={String(amount)}
          onValueChange={(value) => setChosen(Number(value))}
        >
          {amounts.map((minor) => (
            <Field key={minor} orientation="horizontal" className="min-h-11 w-auto">
              <RadioGroupItem id={`gift-${minor}`} value={String(minor)} />
              <FieldLabel htmlFor={`gift-${minor}`} className="font-normal">
                {formatMinor(minor, currency)}
              </FieldLabel>
            </Field>
          ))}
        </RadioGroup>
      </FieldSet>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field need="required" missing="Say who it's for" className="gap-1">
          <FieldLabel htmlFor="gift-to-name">Who it's for</FieldLabel>
          <Input
            id="gift-to-name"
            autoComplete="off"
            maxLength={100}
            value={toName}
            onChange={(e) => setToName(e.target.value)}
          />
        </Field>
        <Field need="required" missing="Add their email" className="gap-1">
          <FieldLabel htmlFor="gift-to-email">Their email</FieldLabel>
          <Input
            id="gift-to-email"
            type="email"
            autoComplete="off"
            value={toEmail}
            onChange={(e) => setToEmail(e.target.value)}
          />
        </Field>
      </div>
      <Field need="required" missing="Say who it's from" className="gap-1">
        <FieldLabel htmlFor="gift-from">Who it's from</FieldLabel>
        <Input
          id="gift-from"
          autoComplete="name"
          maxLength={100}
          value={fromName}
          onChange={(e) => setFromName(e.target.value)}
        />
      </Field>
      <Field need="optional" extra="Add a message" empty={!message} className="gap-1">
        <FieldLabel htmlFor="gift-message">Message</FieldLabel>
        <Textarea
          id="gift-message"
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </Field>
      <Field className="gap-1">
        <FieldLabel htmlFor="gift-send-on">Send it on</FieldLabel>
        <Input
          id="gift-send-on"
          type="date"
          className="max-w-56"
          min={today}
          max={addDays(today, maxDaysAhead)}
          value={sendOn || today}
          onChange={(e) => setSendOn(e.target.value)}
        />
        <p className="text-muted-foreground text-sm">
          {sendOn && sendOn !== today
            ? `We email it to them on the morning of ${formatDay(sendOn)}.`
            : "We email it to them as soon as you've paid."}
        </p>
      </Field>
      {signedIn ? null : (
        <Field need="required" missing="Add your email" className="gap-1">
          <FieldLabel htmlFor="gift-email">Your email (your receipt is sent here)</FieldLabel>
          <Input
            id="gift-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      )}
      <p className="text-muted-foreground text-sm">
        It can be used for {years} years from today. It can't be swapped for cash.
      </p>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div>
        <Button type="submit" size="lg" disabled={buy.isPending}>
          {`Buy a ${formatMinor(amount, currency)} gift card`}
        </Button>
      </div>
    </Form>
  );
}
