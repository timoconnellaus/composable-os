// An item's page for a site (stage 84 step 1): its pictures, name, price and description, a choice
// for each of its options (Size, Colour), how many, whether the version chosen is low or sold out,
// and "Add to basket". What is on sale, the price and what a buyer is told of stock are the host's
// (`useItem`); the basket is the buyer's, on their device (`useBasket`), and the host prices it
// again in the basket and refuses what has gone.
import type { ItemOnSale, ShopHooks, VariantOnSale } from "@composable-os/pack-shop/client";
import {
  choiceState,
  descriptionParagraphs,
  formatPrice,
  mediaPath,
  pickMax,
  priceForMe,
  priceLabel,
  stockLabel,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { type ReactNode, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/**
 * The hooks the item page calls. The last three are a signed-in customer's client's: with them a
 * price says what it is with their plan, and something sold out can be asked after.
 */
export type ItemPageHooks = Pick<ShopHooks, "useItem" | "useVariantPicker" | "useBasket"> &
  MemberHooks;
type MemberHooks = Partial<Pick<ShopHooks, "useWanted" | "useTellMe" | "usePricesForMe">>;

/** What their plan makes this price; nothing for somebody it changes nothing for. */
function MemberPrice({
  shop,
  variant,
  currency,
}: {
  shop: Pick<ShopHooks, "usePricesForMe">;
  variant: VariantOnSale;
  currency: string | null;
}) {
  const mine = shop.usePricesForMe([variant.id]).data?.items[0];
  const { mine: words } = priceForMe(variant.price, mine, currency);
  return words ? <p className="font-medium">{words}</p> : null;
}

/** "Tell me when it's back", and taking that back. */
function TellMe({
  shop,
  variantId,
}: {
  shop: Pick<ShopHooks, "useWanted" | "useTellMe">;
  variantId: string;
}) {
  const wanted = shop.useWanted();
  const tell = shop.useTellMe();
  const [failed, setFailed] = useState(false);
  if (!wanted.data) return null;
  const on = wanted.data.variants.includes(variantId);
  async function press() {
    setFailed(false);
    try {
      await tell.mutateAsync({ variant: variantId, on: !on });
      await wanted.refetch?.();
    } catch {
      setFailed(true);
    }
  }
  return (
    <div className="grid gap-2">
      <Button variant="outline" size="lg" disabled={tell.isPending} onClick={() => void press()}>
        {t(on ? "shop.stopTelling" : "shop.tellMe")}
      </Button>
      <div role="status">{on ? <p className="text-sm">{t("shop.telling")}</p> : null}</div>
      {failed ? <FieldError>{t("shop.tellMeFailed")}</FieldError> : null}
    </div>
  );
}

/**
 * One item on sale, found by its address (`slug`). `basketHref` is the basket's page on the site;
 * `renderText` draws the description (Content's rich-text block, when the site has it), else its
 * words are shown as paragraphs.
 */
export function ShopItem({
  shop,
  slug,
  basketHref = "/basket",
  shopHref = "/shop",
  signInHref,
  renderText,
}: {
  shop: ItemPageHooks;
  slug: string;
  basketHref?: string;
  shopHref?: string;
  /** Where a visitor signs in, for something sold out: they can then be told when it is back. */
  signInHref?: string;
  renderText?: (description: unknown) => ReactNode;
}) {
  const { item, isPending, error } = shop.useItem(slug);
  if (isPending) return <PageSkeleton inPage shape="record" label="the item" />;
  if (error) return <FieldError>We could not load this item. Try again in a moment.</FieldError>;
  if (!item) {
    return (
      <EmptyState
        title="This is not on sale."
        description="It may have sold out or been taken off the shop."
        action={
          <Button asChild variant="outline">
            <a href={shopHref}>See the shop</a>
          </Button>
        }
      />
    );
  }
  return (
    <ItemView
      shop={shop}
      item={item}
      basketHref={basketHref}
      {...(signInHref ? { signInHref } : {})}
      {...(renderText ? { renderText } : {})}
    />
  );
}

/**
 * The item's page drawn from an item already in hand: what `ShopItem` shows once it has loaded,
 * and what the item editor's preview draws from the draft.
 */
export function ItemView({
  shop,
  item,
  basketHref = "/basket",
  signInHref,
  renderText,
}: {
  shop: Pick<ShopHooks, "useVariantPicker" | "useBasket"> & MemberHooks;
  item: ItemOnSale;
  basketHref?: string;
  signInHref?: string;
  renderText?: (description: unknown) => ReactNode;
}) {
  const { useWanted, useTellMe, usePricesForMe } = shop;
  const picker = shop.useVariantPicker(item);
  const basket = shop.useBasket();
  const [shown, setShown] = useState(0);
  const [added, setAdded] = useState<string | null>(null);
  const variant = picker.variant;
  const stock = variant ? stockLabel(variant.stock) : null;
  const picture = item.pictures[shown] ?? item.pictures[0];
  const paragraphs = renderText ? [] : descriptionParagraphs(item.description);

  function add() {
    if (!variant) return;
    // Never past the most one order may hold, counting what the basket has of it already: the
    // host refuses a whole basket with a line over it.
    const max = pickMax(variant);
    const held = basket.lines.find((line) => line.variantId === variant.id)?.quantity ?? 0;
    const adding = Math.min(picker.quantity, Math.max(0, max - held));
    if (adding === 0) {
      setAdded("That is more than one order may hold.");
      return;
    }
    basket.add(variant.id, adding, max);
    setAdded(`${adding} × ${variant.name ?? item.name} added to your basket.`);
  }

  return (
    <article className="grid gap-8 md:grid-cols-2" aria-labelledby={`item-${item.id}`}>
      <div className="grid gap-3">
        {picture ? (
          <img
            src={mediaPath(picture.media, 960)}
            alt={picture.alt}
            className="aspect-square w-full rounded-xl object-cover"
          />
        ) : (
          <div aria-hidden className="aspect-square w-full rounded-xl bg-muted" />
        )}
        {item.pictures.length > 1 ? (
          <ToggleGroup
            type="single"
            spacing={2}
            aria-label="Pictures"
            value={String(shown)}
            onValueChange={(value) => value && setShown(Number(value))}
          >
            {item.pictures.map((p, index) => (
              <ToggleGroupItem
                key={p.media}
                value={String(index)}
                aria-label={`Picture ${index + 1}`}
                className="size-16 p-0"
              >
                <img
                  src={mediaPath(p.media, 128)}
                  alt=""
                  className="size-16 rounded-md object-cover"
                />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
      </div>
      <div className="grid content-start gap-5">
        <header className="grid gap-1">
          {item.category ? <p className="text-sm text-muted-foreground">{item.category}</p> : null}
          <h2 id={`item-${item.id}`} className="text-3xl font-semibold">
            {item.name}
          </h2>
          <p className="text-xl">
            {variant ? formatPrice(variant.price, item.currency) : priceLabel(item, formatPrice)}
          </p>
          {variant && usePricesForMe ? (
            <MemberPrice shop={{ usePricesForMe }} variant={variant} currency={item.currency} />
          ) : null}
        </header>
        {item.options.map((option, index) => (
          <FieldSet key={option.name} className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              {option.name}
            </FieldLegend>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              aria-label={option.name}
              className="flex-wrap"
              value={picker.values[index] ?? ""}
              onValueChange={(value) => value && picker.choose(index, value)}
            >
              {option.values.map((value) => {
                const state = choiceState(item, picker.values, index, value);
                return (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    className="min-h-11 data-[sold=true]:line-through"
                    data-sold={state === "sold_out"}
                    aria-label={state === "on_sale" ? value : `${value} (sold out)`}
                  >
                    {value}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          </FieldSet>
        ))}
        {!item.options.length && item.variants.length > 1 ? (
          <FieldSet className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              Choose one
            </FieldLegend>
            <RadioGroup
              className="gap-1"
              aria-label="Choose one"
              value={variant?.id ?? ""}
              onValueChange={(id) => picker.pickVariant(id)}
            >
              {item.variants.map((v) => (
                <Field key={v.id} orientation="horizontal" className="min-h-11">
                  <RadioGroupItem id={`variant-${v.id}`} value={v.id} />
                  <FieldLabel htmlFor={`variant-${v.id}`} className="font-normal">
                    {v.name} · {formatPrice(v.price, item.currency)}
                    {stockLabel(v.stock) ? ` · ${stockLabel(v.stock)}` : ""}
                  </FieldLabel>
                </Field>
              ))}
            </RadioGroup>
          </FieldSet>
        ) : null}
        <Field className="max-w-32 gap-1">
          <FieldLabel htmlFor={`quantity-${item.id}`}>How many</FieldLabel>
          <Input
            id={`quantity-${item.id}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={Math.max(picker.max, 1)}
            disabled={picker.max === 0}
            value={picker.quantity}
            onChange={(e) => picker.setQuantity(Number(e.target.value))}
          />
        </Field>
        <div className="grid gap-2">
          {stock ? <p className="text-sm font-medium">{stock}</p> : null}
          {variant ? null : (
            <FieldDescription>That combination is not made. Choose another.</FieldDescription>
          )}
          <Button size="lg" onClick={add} disabled={!variant || picker.max === 0 || !basket.ready}>
            {picker.max === 0 && variant ? "Sold out" : "Add to basket"}
          </Button>
          {variant && picker.max === 0 ? (
            useWanted && useTellMe ? (
              <TellMe key={variant.id} shop={{ useWanted, useTellMe }} variantId={variant.id} />
            ) : signInHref ? (
              <a href={signInHref} className="text-sm font-medium underline underline-offset-4">
                {t("shop.signInToBeTold")}
              </a>
            ) : null
          ) : null}
          {added ? (
            <p role="status" className="text-sm">
              {added}{" "}
              <a href={basketHref} className="font-medium underline underline-offset-4">
                See your basket ({basket.count})
              </a>
            </p>
          ) : null}
        </div>
        {renderText ? (
          renderText(item.description)
        ) : paragraphs.length ? (
          <div className="grid gap-3">
            {paragraphs.map((paragraph, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs never move.
              <p key={index} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
