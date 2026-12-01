// What a buyer is given of a shop item (stage 84 step 1, ADR 1042): one pure function from the
// records the public may read (an item, its variants, and what each variant's stock may tell an
// outsider) to the item a shop page and an item page draw. The public tool `itemsOnSale` calls it
// on the host; the item editor's preview (stage 84 step 5) calls it with the draft it holds, so the
// preview cannot drift from what buyers get. `@composable-os/pack-shop/client` exports it.
//
// It sits at the pack's root, not in `client/`, because a pack's `client/` never runs in the host
// (it is left out of the shipped source, as Courses' `outline.ts` is shared the same way). It
// imports nothing: the host bundles only the pack's own files and the SDK.
//
// It decides nothing a rule decides. Which items and variants are public is the visibility seam's
// (`public.read`, `public.when`, publishing); what a buyer is told of stock is `stock.get`'s
// (`show`); prices are the variants' own, and the host prices every order again. It lays the
// answer out: the options a buyer picks from, in the order staff made the variants, and the
// lowest and highest price for a tile's "From".

/** A record as the host's public read gives it: its id and the fields the public may read. */
export interface PublicRecord {
  id: string;
  values: Record<string, unknown>;
}

/** A picture field's value (ADR 0444): the media library's id and its words for a reader. */
export interface ShopPicture {
  media: string;
  alt: string;
}

/** What a buyer is told of a variant's stock: `stock.get`'s answer to an outsider. */
export interface StockShown {
  status: "in_stock" | "low" | "sold_out";
  /** How many can be bought now, only when the variant shows it. */
  available?: number;
}

/** One version of an item a buyer picks and puts in a basket (the large black hoodie). */
export interface VariantOnSale {
  id: string;
  /** The whole name, as the order line will read ("Club hoodie, Large / Black"). */
  name: string | null;
  /** Its value of each of the item's options, in the item's order (null where it has none). */
  values: (string | null)[];
  /** In the major unit of the item's `currency` (45.5 is 45.50). */
  price: number | null;
  /** The most one order may hold; null: the host's 10. */
  maxPerOrder: number | null;
  stock: StockShown;
}

/** An item on sale, as the shop page and the item page draw it. */
export interface ItemOnSale {
  id: string;
  name: string | null;
  /** Its address on the site (`/shop/<slug>`); null when staff gave it none. */
  slug: string | null;
  /** Rich text (the platform's document, ADR 0440), or null. */
  description: unknown;
  category: string | null;
  /** Up to three, in order; the first is the tile's. */
  pictures: ShopPicture[];
  /** What a buyer chooses (Size, Colour) and the values offered, in the order staff made them. */
  options: { name: string; values: string[] }[];
  variants: VariantOnSale[];
  /** The lowest and highest price of its variants, for "From $45.00"; null with no price. */
  priceFrom: number | null;
  priceTo: number | null;
  /** The currency the prices are in (ISO 4217): the deployment's one currency, from the host. */
  currency: string | null;
  /** Sold out when every variant is; low when any is low and none in stock. */
  stock: StockShown;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number | null =>
  typeof value === "number" ? value : value == null || value === "" ? null : Number(value);

function picture(value: unknown): ShopPicture | null {
  if (!value || typeof value !== "object") return null;
  const media = (value as { media?: unknown }).media;
  if (typeof media !== "string" || !media) return null;
  const alt = (value as { alt?: unknown }).alt;
  return { media, alt: typeof alt === "string" ? alt : "" };
}

const OPTION_FIELDS = [
  ["option1Name", "option1"],
  ["option2Name", "option2"],
  ["option3Name", "option3"],
] as const;

/**
 * The item a buyer sees, from the public's read of it and of its variants (in the order to offer
 * them) and what each variant's stock may say. A variant with no stock answer is shown in stock:
 * the editor's preview has sold nothing, and the host refuses what is not there whatever a page
 * shows.
 */
export function toItemOnSale(
  item: PublicRecord,
  variants: readonly PublicRecord[],
  stock: Readonly<Record<string, StockShown | undefined>> = {},
  currency: string | null = null,
): ItemOnSale {
  const v = item.values;
  // The options the item names, and the values its variants give each, first seen first.
  const named = OPTION_FIELDS.map(([nameField, valueField]) => ({
    name: text(v[nameField]),
    valueField,
  })).filter((option): option is { name: string; valueField: (typeof OPTION_FIELDS)[number][1] } =>
    Boolean(option.name),
  );
  const options = named.map((option) => {
    const values: string[] = [];
    for (const variant of variants) {
      const value = text(variant.values[option.valueField]);
      if (value && !values.includes(value)) values.push(value);
    }
    return { name: option.name, values };
  });
  const shaped: VariantOnSale[] = variants.map((variant) => {
    const shown = stock[variant.id];
    return {
      id: variant.id,
      name: text(variant.values.name),
      values: named.map((option) => text(variant.values[option.valueField])),
      price: num(variant.values.price),
      maxPerOrder: num(variant.values.maxPerOrder),
      stock: shown
        ? {
            status: shown.status,
            ...(typeof shown.available === "number" ? { available: shown.available } : {}),
          }
        : { status: "in_stock" },
    };
  });
  const prices = shaped.map((variant) => variant.price).filter((p): p is number => p !== null);
  const statuses = shaped.map((variant) => variant.stock.status);
  return {
    id: item.id,
    name: text(v.name),
    slug: text(v.slug),
    description: v.description ?? null,
    category: text(v.category),
    pictures: [v.image, v.image2, v.image3]
      .map(picture)
      .filter((p): p is ShopPicture => p !== null),
    options,
    variants: shaped,
    priceFrom: prices.length ? Math.min(...prices) : null,
    priceTo: prices.length ? Math.max(...prices) : null,
    currency,
    stock: {
      status: statuses.includes("in_stock")
        ? "in_stock"
        : statuses.includes("low")
          ? "low"
          : "sold_out",
    },
  };
}
