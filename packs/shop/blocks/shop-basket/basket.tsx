// The basket for a site (stage 84 step 1): what the buyer has put in it, kept on their device, each
// line priced by the host (`order.quote`), with how many and a way to take it out, the goods'
// total and the way on to checkout. Nothing here prices anything: the lines, their totals and
// what has sold out are the host's answer for the basket as it is now.
import type { ShopHooks } from "@composable-os/pack-shop/client";
import {
  formatMoney,
  refusalWords,
  refusedLine,
  typedQuantity,
} from "@composable-os/pack-shop/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "../ui-item/item.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

/**
 * A line's "how many" box. What is being typed is kept here until it is a number: a box emptied
 * on the way to another number changes nothing (it is not 0, which takes the line out), and
 * shows the line's own quantity again when the buyer leaves it.
 */
function QuantityBox({
  id,
  quantity,
  onSet,
}: {
  id: string;
  quantity: number;
  onSet: (count: number) => void;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <Input
      id={id}
      type="number"
      inputMode="numeric"
      min={0}
      value={typing ?? String(quantity)}
      onChange={(e) => {
        setTyping(e.target.value);
        const typed = typedQuantity(e.target.value);
        if (typed !== null) onSet(typed);
      }}
      onBlur={() => setTyping(null)}
    />
  );
}

/** The hooks the basket calls. */
export type BasketHooks = Pick<ShopHooks, "useBasket" | "useQuote">;

/**
 * The buyer's basket. `checkoutHref` is the checkout's page on the site, `shopHref` the shop's.
 */
export function Basket({
  shop,
  checkoutHref = "/checkout",
  shopHref = "/shop",
}: {
  shop: BasketHooks;
  checkoutHref?: string;
  shopHref?: string;
}) {
  const basket = shop.useBasket();
  const quote = shop.useQuote(basket.lines);
  if (!basket.ready) return <PageSkeleton inPage shape="list" label="your basket" />;
  if (!basket.lines.length) {
    return (
      <EmptyState
        title="Your basket is empty."
        description="Pick something from the shop and it is kept here until you pay."
        action={
          <Button asChild>
            <a href={shopHref}>See the shop</a>
          </Button>
        }
      />
    );
  }
  if (quote.error) {
    // Something in it has gone (taken off sale, retired): say so, and let the buyer take it out.
    const gone = refusedLine(quote.error, basket.lines);
    return (
      <div className="grid gap-3">
        <FieldError>{refusalWords(quote.error)}</FieldError>
        <div className="flex flex-wrap gap-2">
          {gone ? (
            <Button variant="outline" onClick={() => basket.remove(gone.variantId)}>
              Take it out
            </Button>
          ) : null}
          <Button variant="ghost" onClick={basket.clear}>
            Empty the basket
          </Button>
        </div>
      </div>
    );
  }
  if (!quote.data) return <PageSkeleton inPage shape="list" label="the prices" />;
  const priced = quote.data;
  // The host's own word on stock for each line: sold out, or not enough of it.
  const short = priced.problems.filter((p) => p.rule === "sold_out" || p.rule === "not_enough");
  return (
    <section className="grid gap-6" aria-labelledby="basket-title">
      <h2 id="basket-title" className="text-2xl font-semibold">
        Your basket
      </h2>
      <ItemGroup className="gap-2">
        {priced.lines.map((line) => {
          const problem = short.find((p) => p.line === line.position);
          return (
            <Item key={line.recordId} variant="outline">
              <ItemContent>
                <ItemTitle>{line.title}</ItemTitle>
                <ItemDescription>
                  {formatMoney(line.unitPrice, priced.currency)} each ·{" "}
                  {formatMoney(line.total, priced.currency)}
                </ItemDescription>
                {problem ? <FieldError>{problem.message}</FieldError> : null}
              </ItemContent>
              <ItemActions className="items-end">
                <Field className="w-20 gap-1">
                  <FieldLabel htmlFor={`basket-${line.recordId}`} className="sr-only">
                    How many of {line.title}
                  </FieldLabel>
                  <QuantityBox
                    id={`basket-${line.recordId}`}
                    quantity={line.quantity}
                    onSet={(count) => basket.set(line.recordId, count)}
                  />
                </Field>
                <Button variant="ghost" onClick={() => basket.remove(line.recordId)}>
                  Take out
                </Button>
              </ItemActions>
            </Item>
          );
        })}
      </ItemGroup>
      <div className="grid gap-1">
        {priced.discount > 0 && priced.deal ? (
          <p>
            {priced.deal.title}: −{formatMoney(priced.discount, priced.currency)}
          </p>
        ) : null}
        <p className="text-lg font-semibold">
          Goods: {formatMoney(priced.goodsTotal, priced.currency)}
        </p>
        <p className="text-sm text-muted-foreground">Postage, if any, is added at checkout.</p>
      </div>
      {short.length ? (
        <FieldError>Take out what has sold out, or choose fewer, to go on.</FieldError>
      ) : (
        <Button asChild size="lg">
          <a href={checkoutHref}>Go to checkout</a>
        </Button>
      )}
    </section>
  );
}
