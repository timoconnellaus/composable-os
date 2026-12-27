// Checkout for a site (stage 84 step 1): how the basket gets to the buyer (posted or collected),
// the address for post, their email when they are not signed in, what must be agreed to first,
// then the payment provider's page and back. The host prices it all (`order.quote` as the buyer
// chooses, `order.start` when they pay), holds the stock while they pay, refuses what cannot be
// sent where they asked, and decides what must be agreed to: this asks and shows the answer.
//
// A promo code is typed beside the total, which is priced again with it (stage 170).
//
// What must be agreed to first (stage 44: an agreement attached to "Buying from the shop") is the
// host's refusal of "Pay": the documents are shown inline (the web-agree block's step) and "Pay"
// is tried again. A visitor's agreements and address travel in the buying call, held in memory
// until then.
//
// `OrderPlaced` is the page the provider sends the buyer back to: the order's real state from the
// host, asked again while the provider's word has not arrived, and the basket emptied once paid.
import {
  type AgreeInput,
  type AgreementsHooks,
  agreementRefusal,
  forgetAfter,
  joinName,
  orderCode,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
  withAgreements,
} from "@composable-os/client";
import type {
  DeliveryChoice,
  PostalAddress,
  ShopHooks,
  StartedOrder,
} from "@composable-os/pack-shop/client";
import {
  DELIVERY,
  deliveryDetail,
  formatMoney,
  formatPrice,
  orderLines,
  orderStatus,
  refusalWords,
} from "@composable-os/pack-shop/client";
import { type FormEvent, useEffect, useState } from "react";
import {
  AddressField,
  type AddressLookup,
  type AddressRules,
  openAddressRules,
} from "../ui-address-field/address-field.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import {
  Field,
  FieldError,
  FieldGroup,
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
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
import { PromoCode } from "../web-who-can/promo-code.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type CheckoutAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

/** The hooks checkout calls. */
export type CheckoutHooks = Pick<
  ShopHooks,
  "useBasket" | "useQuote" | "useDeliveryOptions" | "useStartOrder" | "useCheckout"
>;

/** The address as typed, before it is whole. Who it is for is two boxes, sent as one name. */
type AddressForm = Required<Omit<PostalAddress, "name">> & { firstName: string; lastName: string };
const EMPTY_ADDRESS: AddressForm = {
  firstName: "",
  lastName: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  postcode: "",
  country: "",
};

/** The address to send once it has what the host needs to read it (a name, a line, a country). */
function wholeAddress(form: AddressForm): PostalAddress | null {
  const country = form.country.trim();
  if (!form.firstName.trim() || !form.line1.trim() || !/^[A-Za-z]{2}$/.test(country)) return null;
  const out: PostalAddress = {
    name: joinName(form.firstName, form.lastName),
    line1: form.line1.trim(),
    country,
  };
  for (const key of ["line2", "city", "region", "postcode"] as const) {
    if (form[key].trim()) out[key] = form[key].trim();
  }
  return out;
}

/**
 * Checkout. `signedIn`: the buyer is a signed-in customer (no email asked). `returnUrl`: the
 * page the provider sends them back to, on one of the deployment's allowed sites; it gets the
 * order (and a guest's token) from `onStarted`, called before they leave. `agreements`: for what
 * must be agreed to first, shown inline; without it, the refusal is only named. `addresses`: the
 * host's lookup for the post address.
 */
export function Checkout({
  shop,
  agreements,
  credit,
  signedIn,
  returnUrl,
  onStarted,
  basketHref = "/basket",
  addresses,
  rules,
}: {
  /**
   * The host's address lookup (`addressLookupOf(api)` from the `ui-address-field` block): the address
   * suggests as it is typed. Left out, it is typed in full.
   */
  addresses?: AddressLookup | undefined;
  /** The host's rules for states and postcodes, where the app holds them; else any are typed. */
  rules?: AddressRules | undefined;
  shop: CheckoutHooks;
  agreements?: CheckoutAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks | undefined;
  signedIn: boolean;
  returnUrl: string;
  onStarted?: (order: StartedOrder) => void;
  basketHref?: string;
}) {
  const basket = shop.useBasket();
  const options = shop.useDeliveryOptions();
  const start = shop.useStartOrder();
  const checkout = shop.useCheckout();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressForm>(EMPTY_ADDRESS);
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // What the host said must be agreed to first.
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  // A visitor's agreements: this component's state only, forgotten once the order starts and
  // when they leave the page.
  const [agreed, setAgreed] = useState<AgreeInput[] | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useForgetOnLeave(() => setAgreed(null));

  const offered = options.data?.options ?? [];
  // The first option (the cheapest, as the host lists them) until the buyer chooses.
  const option = offered.find((o) => o.id === chosenId) ?? offered[0] ?? null;
  // An option that posts to one country starts the address there.
  const onlyCountry = option?.kind === "post" && option.countries.length === 1;
  useEffect(() => {
    if (onlyCountry && option && !form.country) {
      setForm((previous) => ({ ...previous, country: option.countries[0] ?? "" }));
    }
    return undefined;
  }, [onlyCountry, option, form.country]);
  const address = option?.kind === "post" ? wholeAddress(form) : null;
  const delivery: DeliveryChoice | null = option
    ? { object: DELIVERY, id: option.id, ...(address ? { address } : {}) }
    : null;
  const [promo, setPromo] = useState<string | null>(null);
  const quote = shop.useQuote(basket.lines, delivery, promo);
  const code = promo ? orderCode(quote.data) : null;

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

  if (!basket.ready || options.isPending)
    return <PageSkeleton inPage shape="form" label="checkout" />;
  if (!basket.lines.length) {
    return (
      <EmptyState
        title="Your basket is empty."
        action={
          <Button asChild variant="outline">
            <a href={basketHref}>Back to your basket</a>
          </Button>
        }
      />
    );
  }
  if (options.error) {
    return <FieldError>We could not load the ways to get your order. Try again soon.</FieldError>;
  }

  const priced = quote.data;
  // A field still empty is said at the field when Pay is pressed (E2), so it neither holds the
  // button back nor is listed here; the host's own word on the address is, once the fields are in.
  const fieldsMissing =
    (option?.kind === "post" &&
      [form.firstName, form.line1, form.country].some((v) => !v.trim())) ||
    (!signedIn && !email.trim());
  // What stops "Pay" that no field answers, in the buyer's words: the host's list.
  const toDo = [
    ...(option ? [] : ["This shop does not post or hand over orders online yet."]),
    ...(priced?.problems
      // What is wrong with a code is said at its box.
      .filter((p) => p.rule !== "code_not_valid" && (p.rule !== "address_needed" || !fieldsMissing))
      .map((p) => p.message) ?? []),
  ];
  const ready =
    Boolean(priced) &&
    toDo.length === 0 &&
    (fieldsMissing || Boolean(priced?.ready) || code === "not_valid");

  async function pay(given: AgreeInput[] | null = agreed) {
    if (!delivery) return;
    setProblem(null);
    setBusy(true);
    try {
      const outcome = await withAgreements((previous) =>
        forgetAfter(start, {
          lines: orderLines(basket.lines),
          delivery,
          // One that is not needed (another offer is better) is not sent: the price shown is paid.
          ...(promo && code === "applied" ? { code: promo } : {}),
          ...(signedIn ? {} : { email: email.trim() }),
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
      setAgreed(null);
      onStarted?.(order);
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
      setProblem(purchaseErrorWords(error) ?? refusalWords(error));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void pay();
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
        continueLabel="Agree and pay"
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
    <Form onSubmit={submit} className="grid gap-6" aria-labelledby="checkout-title">
      <h2 id="checkout-title" className="text-2xl font-semibold">
        Checkout
      </h2>
      {offered.length ? (
        <FieldSet className="gap-2">
          <FieldLegend variant="label" className="mb-0">
            How would you like it?
          </FieldLegend>
          <RadioGroup
            className="gap-1"
            aria-label="How would you like it?"
            value={option?.id ?? ""}
            onValueChange={(id) => setChosenId(id)}
          >
            {offered.map((o) => (
              <Field key={o.id} orientation="horizontal" className="min-h-11">
                <RadioGroupItem id={`delivery-${o.id}`} value={o.id} />
                <FieldLabel htmlFor={`delivery-${o.id}`} className="grid gap-0 font-normal">
                  <span>
                    {o.name} ·{" "}
                    {o.price ? formatPrice(o.price, options.data?.currency ?? null) : "Free"}
                    {o.freeOver !== null
                      ? `, free over ${formatPrice(o.freeOver, options.data?.currency ?? null)}`
                      : ""}
                  </span>
                  {deliveryDetail(o) ? (
                    <span className="text-sm text-muted-foreground">{deliveryDetail(o)}</span>
                  ) : null}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
        </FieldSet>
      ) : null}
      {option?.kind === "post" ? (
        <FieldSet className="gap-3">
          <FieldLegend variant="label" className="mb-0">
            Where should we post it?
          </FieldLegend>
          <FieldGroup className="gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field className="gap-1" need="required" missing="Add a first name">
                <FieldLabel htmlFor="address-first-name">First name</FieldLabel>
                <Input
                  id="address-first-name"
                  autoComplete="given-name"
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                />
              </Field>
              <Field className="gap-1" need="optional">
                <FieldLabel htmlFor="address-last-name">Last name</FieldLabel>
                <Input
                  id="address-last-name"
                  autoComplete="family-name"
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
              </Field>
            </div>
            {/* The one address field (ADR 1690). What the host asks for is a first line and a
                country (deliveryAddressSchema); it looks only where this delivery posts to. */}
            <AddressField
              need="required"
              value={{
                line1: form.line1,
                line2: form.line2,
                city: form.city,
                region: form.region,
                postalCode: form.postcode,
                country: form.country,
              }}
              onValueChange={({ postalCode, ...parts }) =>
                setForm({ ...form, ...parts, postcode: postalCode })
              }
              rules={rules ?? openAddressRules(option.countries)}
              lookup={addresses}
            />
          </FieldGroup>
        </FieldSet>
      ) : null}
      {signedIn ? null : (
        <Field need="required" missing="Add your email" className="gap-1">
          <FieldLabel htmlFor="buyer-email">Email (your receipt is sent here)</FieldLabel>
          <Input
            id="buyer-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      )}
      <section className="grid gap-1" aria-label="Your order">
        {quote.error ? <FieldError>{refusalWords(quote.error)}</FieldError> : null}
        {priced ? (
          <>
            <ul className="grid gap-1">
              {priced.lines.map((line) => (
                <li key={line.recordId} className="flex justify-between gap-4">
                  <span>
                    {line.quantity} × {line.title}
                  </span>
                  <span>{formatMoney(line.total, priced.currency)}</span>
                </li>
              ))}
              {priced.delivery ? (
                <li className="flex justify-between gap-4">
                  <span>{priced.delivery.title}</span>
                  <span>
                    {priced.delivery.charged
                      ? formatMoney(priced.delivery.charged, priced.currency)
                      : "Free"}
                  </span>
                </li>
              ) : null}
            </ul>
            {priced.discount > 0 && priced.deal ? (
              <p>
                {priced.deal.title}: −{formatMoney(priced.discount, priced.currency)}
              </p>
            ) : null}
            <p className="text-lg font-semibold">
              Total {formatMoney(priced.total, priced.currency)}
            </p>
          </>
        ) : quote.isPending ? (
          <PageSkeleton inPage shape="list" label="the prices" />
        ) : null}
      </section>
      <PromoCode value={promo} answer={code} busy={quote.isPending} onChange={setPromo} />
      {said ? <p role="status">{said}</p> : null}
      {agreed ? (
        <p className="text-sm">
          What you agreed to is kept for this order: press Pay to try again.
        </p>
      ) : null}
      {toDo.length && priced ? (
        <ul className="grid gap-1 text-sm text-muted-foreground" aria-label="Still to do">
          {toDo.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Button type="submit" size="lg" disabled={!ready || busy}>
        {busy ? "Opening the payment page…" : "Pay"}
      </Button>
    </Form>
  );
}

/**
 * The page the provider sends the buyer back to. Coming back proves nothing: only the provider's
 * verified word makes an order paid (ADR 0427), so this shows the order's real state from the
 * host and keeps asking while it is pending. Once it is paid the basket is emptied.
 */
export function OrderPlaced({
  shop,
  order,
  shopHref = "/shop",
}: {
  shop: Pick<ShopHooks, "useOrder" | "useBasket">;
  /** The order, and a guest's token (kept when the order started). */
  order: { id: string; token?: string | null };
  shopHref?: string;
}) {
  const { data, isPending, error } = shop.useOrder(order);
  const basket = shop.useBasket();
  const paid = data ? orderStatus(data).kind === "paid" : false;
  const { ready, lines, clear } = basket;
  useEffect(() => {
    if (paid && ready && lines.length) clear();
    return undefined;
  }, [paid, ready, lines.length, clear]);
  if (isPending) return <PageSkeleton inPage shape="record" label="your order" />;
  if (error || !data) return <FieldError>We could not find this order.</FieldError>;
  const status = orderStatus(data);
  return (
    <section className="grid gap-3" aria-live="polite">
      <h2 className="text-xl font-semibold">{status.title}</h2>
      {status.waiting ? (
        <p>This usually takes a few seconds. You can leave this page open.</p>
      ) : null}
      <ul className="grid gap-1">
        {data.lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-4">
            <span>
              {line.quantity} × {line.title}
            </span>
            <span>{formatMoney(line.total, data.currency)}</span>
          </li>
        ))}
      </ul>
      <p>
        Total {formatMoney(data.total, data.currency)} · paid{" "}
        {formatMoney(data.paid, data.currency)}
      </p>
      <Button asChild variant="outline">
        <a href={shopHref}>Back to the shop</a>
      </Button>
    </section>
  );
}
