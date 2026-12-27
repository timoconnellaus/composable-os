// The step before the payment page (stage 155), for the web: what is due, what a gift card and the
// customer's own credit pay of it, and what is left for the card. Credit is used first unless they
// say not to; a gift card's code is typed here, by a guest too, and the total drops before anything
// is paid. Every checkout block shows this once its order has started, so it is one screen.
//
// Every amount is the host's (order.toPay, and order.checkout charges the same): nothing here adds
// or takes away. With no credit and no gift card to use there is nothing to choose, and the
// provider's page opens at once, as it did before. When credit covers everything the host marks the
// order paid and the customer goes straight to `returnUrl`.
import {
  type CreditHooks,
  creditErrorWords,
  creditName,
  creditNameInline,
  followableUrl,
  formatMinor,
  hasPayChoice,
  type PayingOrder,
  payButtonWords,
} from "@composable-os/client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

/** The hooks this step calls (`createCreditHooks`). A guest's client holds them all. */
export type PayHooks = Pick<CreditHooks, "useToPay" | "useOrderGiftCard" | "usePayOrder">;

/**
 * Pays for `order` (a guest's with its token). `returnUrl`: where the provider's page sends them
 * back to, on one of the deployment's allowed sites. `onBack`: back to what they were buying.
 */
export function PayOrder({
  credit,
  order,
  returnUrl,
  amount,
  onBack,
}: {
  credit: PayHooks;
  order: PayingOrder;
  returnUrl: string;
  /** Part of a balance, where the business takes parts. */
  amount?: number;
  onBack?: () => void;
}) {
  const [useCredit, setUseCredit] = useState(true);
  const toPay = credit.useToPay(order, { credit: useCredit, amount });
  const gift = credit.useOrderGiftCard();
  const { pay, busy } = credit.usePayOrder();
  const [problem, setProblem] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const opened = useRef(false);
  // The last answer stays on the screen while the next is asked, so nothing jumps.
  const last = useRef(toPay.data);
  if (toPay.data) last.current = toPay.data;
  const now = toPay.data ?? last.current;

  async function open() {
    setProblem(null);
    setLeaving(true);
    try {
      const { url } = await pay(order, { returnUrl, credit: useCredit, amount });
      if (followableUrl(url)) {
        window.location.assign(url);
        return;
      }
      setProblem("We could not open the payment page. Try again in a moment.");
    } catch (error) {
      setProblem(creditErrorWords(error));
      toPay.refetch?.();
    }
    setLeaving(false);
  }

  // Nothing to choose: the payment page opens at once.
  const choice = now ? hasPayChoice(now) : true;
  useEffect(() => {
    if (choice || opened.current) return;
    opened.current = true;
    void open();
  });

  if (!now) {
    return toPay.error ? (
      <div className="grid gap-3">
        <FieldError>{creditErrorWords(toPay.error)}</FieldError>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => toPay.refetch?.()}>
            Try again
          </Button>
          {onBack ? <Back onBack={onBack} /> : null}
        </div>
      </div>
    ) : (
      <PageSkeleton inPage shape="form" label="what is left to pay" />
    );
  }
  if (!choice) {
    return problem ? (
      <div className="grid gap-3">
        <FieldError>{problem}</FieldError>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void open()}>
            Try again
          </Button>
          {onBack ? <Back onBack={onBack} /> : null}
        </div>
      </div>
    ) : (
      <PageSkeleton inPage shape="form" label="the payment page" />
    );
  }

  const money = (minor: number) => formatMinor(minor, now.currency);
  const waiting = busy || leaving || gift.busy || toPay.isPending;
  return (
    <section className="grid gap-4" aria-label="Pay for your order">
      <h2 className="text-lg font-semibold">Pay for your order</h2>
      <dl className="grid gap-2" aria-live="polite">
        <Line label="Total" value={money(now.due)} />
        {now.giftCard > 0 ? (
          <Line
            label="Gift card"
            value={`−${money(now.giftCard)}`}
            action={
              <LinkButton
                disabled={waiting}
                onClick={async () => {
                  setProblem(null);
                  try {
                    await gift.takeOff(order);
                  } catch (error) {
                    setProblem(creditErrorWords(error));
                  }
                  toPay.refetch?.();
                }}
              >
                Take the gift card off
              </LinkButton>
            }
          />
        ) : null}
        {now.creditToUse > 0 ? (
          <Line
            label={creditName()}
            value={now.credit > 0 ? `−${money(now.credit)}` : "Not used"}
            action={
              <LinkButton disabled={waiting} onClick={() => setUseCredit(!useCredit)}>
                {useCredit
                  ? "Don't use my credit"
                  : `Use ${money(now.creditToUse)} of my ${creditNameInline()}`}
              </LinkButton>
            }
          />
        ) : null}
        <Line strong label="To pay by card" value={money(now.card)} />
      </dl>
      {now.takesGiftCard && now.card > 0 ? (
        <GiftCardCode
          busy={gift.busy}
          another={now.giftCard > 0}
          onUse={async (code) => {
            await gift.use(order, code);
            toPay.refetch?.();
          }}
        />
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="lg" disabled={waiting} onClick={() => void open()}>
          {leaving && now.card > 0 ? "Opening the payment page…" : payButtonWords(now)}
        </Button>
        {onBack ? <Back onBack={onBack} /> : null}
      </div>
    </section>
  );
}

function Back({ onBack }: { onBack: () => void }) {
  return (
    <Button type="button" size="lg" variant="outline" onClick={onBack}>
      Back
    </Button>
  );
}

function LinkButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto min-h-11 justify-start p-0"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function Line({
  label,
  value,
  action,
  strong = false,
}: {
  label: string;
  value: string;
  action?: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className={strong ? "border-t pt-2 font-semibold" : undefined}>
      <div className="flex items-baseline justify-between gap-4">
        <dt>{label}</dt>
        <dd className="tabular-nums">{value}</dd>
      </div>
      {action ? <dd>{action}</dd> : null}
    </div>
  );
}

/** "+ Use a gift card", which opens the box for its code. */
function GiftCardCode({
  busy,
  another,
  onUse,
}: {
  busy: boolean;
  /** There is one on the order already. */
  another: boolean;
  onUse: (code: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  if (!open) {
    return (
      <div>
        <LinkButton disabled={busy} onClick={() => setOpen(true)}>
          {another ? "+ Use another gift card" : "+ Use a gift card"}
        </LinkButton>
      </div>
    );
  }
  return (
    <Form
      className="grid gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setProblem(null);
        try {
          await onUse(code);
          setCode("");
          setOpen(false);
        } catch (error) {
          setProblem(creditErrorWords(error));
        }
      }}
    >
      <Field need="required" missing="Add the gift card's code" className="gap-1">
        <FieldLabel htmlFor="gift-card-code">Gift card code</FieldLabel>
        <Input
          id="gift-card-code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div>
        <Button type="submit" variant="outline" disabled={busy}>
          Use this gift card
        </Button>
      </div>
    </Form>
  );
}
