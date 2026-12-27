// The shop page for a site (stage 84 step 1): the items on sale online as tiles, a picture, the
// name, the price and whether it has sold out, with a filter by category. What is on sale, the
// prices and what a buyer is told of stock are the host's (`useItemsOnSale`); this lays them out.
// Each tile is a link to the item's page, so the page works rendered on the server, before any
// script runs, and search engines follow it.
import type { ItemOnSale, ShopHooks } from "@composable-os/pack-shop/client";
import {
  formatPrice,
  itemPath,
  mediaPath,
  priceLabel,
  stockLabel,
} from "@composable-os/pack-shop/client";
import { useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Card, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/**
 * One item's tile: its first picture, its name, its price ("From" the lowest when its versions
 * differ) and "Sold out" when nothing of it is left. The editor's preview draws it too.
 */
export function ItemTile({ item, href }: { item: ItemOnSale; href: string }) {
  const picture = item.pictures[0];
  const stock = stockLabel(item.stock);
  return (
    <a
      href={href}
      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="h-full overflow-hidden pt-0">
        {picture ? (
          <img
            src={mediaPath(picture.media, 480)}
            alt={picture.alt}
            loading="lazy"
            className="aspect-square w-full object-cover"
          />
        ) : (
          <div aria-hidden className="aspect-square w-full bg-muted" />
        )}
        <CardHeader>
          <CardTitle>{item.name}</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <span>{priceLabel(item, formatPrice)}</span>
            {stock ? <Badge variant="secondary">{stock}</Badge> : null}
          </CardDescription>
        </CardHeader>
      </Card>
    </a>
  );
}

/** The filter's "All": no category chosen (a value no category can have). */
const ALL = "\u0000all";

/**
 * Every item on sale online, by name, with a filter by category when there is more than one.
 * `itemHref` is where an item's page is on the site (`/shop/<slug>` by default).
 */
export function ShopItems({
  shop,
  itemHref = (item) => itemPath(item),
  title = "Shop",
}: {
  shop: Pick<ShopHooks, "useItemsOnSale">;
  itemHref?: (item: ItemOnSale) => string;
  /** The page's heading, in the business's words. */
  title?: string;
}) {
  const [category, setCategory] = useState<string>("");
  // Every category, from the whole shop; the tiles from the one chosen.
  const all = shop.useItemsOnSale({ limit: 50 });
  const shown = shop.useItemsOnSale(category ? { category, limit: 50 } : { limit: 50 });
  if (all.isPending) return <PageSkeleton inPage shape="cards" label="the shop" />;
  if (all.error || !all.data) {
    return <FieldError>We could not load the shop. Try again in a moment.</FieldError>;
  }
  if (!all.data.items.length) {
    return (
      <EmptyState
        title="Nothing is on sale online yet."
        description="Come back soon, or ask at the front desk."
      />
    );
  }
  const items = shown.data?.items ?? all.data.items;
  return (
    <section className="grid gap-6" aria-labelledby="shop-title">
      <h2 id="shop-title" className="text-2xl font-semibold">
        {title}
      </h2>
      {all.data.categories.length > 1 ? (
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={2}
          aria-label="Category"
          className="flex-wrap"
          value={category || ALL}
          // Pressing the chosen one again keeps it: one is always chosen.
          onValueChange={(value) => value && setCategory(value === ALL ? "" : value)}
        >
          <ToggleGroupItem value={ALL} className="min-h-11">
            All
          </ToggleGroupItem>
          {all.data.categories.map((name) => (
            <ToggleGroupItem key={name} value={name} className="min-h-11">
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      <ul
        className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
        aria-busy={shown.isPending}
      >
        {items.map((item) => (
          <li key={item.id}>
            <ItemTile item={item} href={itemHref(item)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
