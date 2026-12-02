// The Shop pack's headless entry (stage 84 step 1, ADR 1042): functions and hooks over the typed
// client, no markup. A client app imports it as `@composable-os/pack-shop/client` and hands it its
// generated client; the shop's web blocks (shop-items, shop-item, shop-basket, shop-checkout)
// render what it returns, on the server or in the browser.
//
// As every pack's entry: the operations are typed from the pack's own tool schemas (and the
// host's order operations, typed here as the generated client types them), it takes the client
// and the app's `useQuery`, `useMutation`, `useState` and `useEffect` as arguments (no React or
// TanStack import), and it holds no rules. What is on sale, prices, postage, stock and whether an
// order is paid are the host's: the basket is priced by `order.quote` and the order by
// `order.start`. The basket itself is the buyer's, kept on their device (localStorage) until they
// pay: what is in it and how many, nothing more.
import { type ClientHolding, type PackClient, packHooks } from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { ItemOnSale, StockShown, VariantOnSale } from "../shape.ts";
import type {
  deliveryOptions,
  itemsOnSale,
  markCollected,
  markPacked,
  markReady,
  markSent,
  shipmentsToSend,
  undoPacked,
} from "../tools.ts";

export type {
  ItemOnSale,
  PublicRecord,
  ShopPicture,
  StockShown,
  VariantOnSale,
} from "../shape.ts";
/**
 * The one function that turns an item and its variants, as the public reads them, into what a
 * shop page draws: the host's `itemsOnSale` uses it, and so does the item editor's preview.
 */
export { toItemOnSale } from "../shape.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The object a basket's lines are of, and a delivery option's. */
export const VARIANT = "shop.variant";
export const DELIVERY = "shop.delivery";

/** A line to price or buy: a variant and how many. There is never a price here. */
export interface OrderLineInput {
  object: string;
  id: string;
  quantity: number;
}

/** A postal address, as the host takes it for a post delivery. */
export interface PostalAddress {
  name: string;
  line1: string;
  line2?: string;
  city?: string;
  region?: string;
  postcode?: string;
  /** Two letters (ISO 3166-1), e.g. AU. */
  country: string;
}

/** The delivery chosen: an option, and for post the address. */
export interface DeliveryChoice {
  object: string;
  id: string;
  address?: PostalAddress;
}

/** What the buyer still has to do, or what is short, as `order.quote` says. */
export interface QuoteProblem {
  rule: "delivery_needed" | "address_needed" | "sold_out" | "not_enough" | "code_not_valid";
  message: string;
  line?: number;
}

/** The host's price of a basket (`order.quote`): amounts in the currency's minor unit. */
export interface Quote {
  currency: string;
  channel: "online" | "in_person" | null;
  lines: {
    position: number;
    object: string;
    recordId: string;
    title: string;
    quantity: number;
    unitPrice: number;
    total: number;
    discount: number;
    goods: boolean;
    availability: {
      status: "in_stock" | "low" | "sold_out";
      available?: number;
    } | null;
  }[];
  delivery: {
    object: string;
    recordId: string;
    title: string;
    kind: "post" | "collect" | "here";
    price: number;
    freeOver: number | null;
    free: boolean;
    charged: number;
  } | null;
  goodsTotal: number;
  discount: number;
  deal: { kind: "code" | "automatic"; title: string; amount: number } | null;
  codeApplied: boolean | null;
  total: number;
  ready: boolean;
  problems: QuoteProblem[];
}

/** An order as the host shows it to its buyer (order.get, order.view, order.start). */
export interface BuyerOrder {
  id: string;
  state: "pending" | "part_paid" | "paid" | "cancelled" | "expired" | "refunded";
  currency: string;
  total: number;
  paid: number;
  balance: number;
  lines: { id: string; title: string; quantity: number; unitPrice: number; total: number }[];
}

/** The order `order.start` began: a guest also gets `token`, their only way back to it. */
export type StartedOrder = BuyerOrder & { token: string | null };

/** The operations this entry calls, as the generated client types them. */
export type ShopOperations = {
  "x.shop.itemsOnSale": { kind: "query" } & Io<typeof itemsOnSale>;
  "x.shop.deliveryOptions": { kind: "query" } & Io<typeof deliveryOptions>;
  "order.quote": {
    kind: "query";
    input: { lines: OrderLineInput[]; delivery?: DeliveryChoice; code?: string };
    output: Quote;
  };
  "order.start": {
    kind: "mutation";
    input: {
      lines: OrderLineInput[];
      delivery?: DeliveryChoice;
      email?: string;
      agreements?: Record<string, unknown>[];
    };
    output: StartedOrder;
  };
  "order.checkout": {
    kind: "mutation";
    input: { id: string; token?: string; returnUrl: string };
    output: { url: string; amount: number };
  };
  "order.get": { kind: "query"; input: { id: string }; output: BuyerOrder };
  "order.view": { kind: "query"; input: { id: string; token: string }; output: BuyerOrder };
  // The staff's: the orders to send and the moves made on their rows (stage 86 step 2).
  "x.shop.shipmentsToSend": { kind: "query" } & Io<typeof shipmentsToSend>;
  "x.shop.markPacked": { kind: "mutation" } & Io<typeof markPacked>;
  "x.shop.undoPacked": { kind: "mutation" } & Io<typeof undoPacked>;
  "x.shop.markSent": { kind: "mutation" } & Io<typeof markSent>;
  "x.shop.markReady": { kind: "mutation" } & Io<typeof markReady>;
  "x.shop.markCollected": { kind: "mutation" } & Io<typeof markCollected>;
};

type Name = keyof ShopOperations & string;
type In<N extends Name> = ShopOperations[N]["input"];
type Out<N extends Name> = ShopOperations[N]["output"];

export type ItemsOnSale = Out<"x.shop.itemsOnSale">;
export type DeliveryOptions = Out<"x.shop.deliveryOptions">;
export type DeliveryOption = DeliveryOptions["options"][number];
/** The staff's list of orders to pack, send and hand over, and one of them. */
export type OrdersToSend = Out<"x.shop.shipmentsToSend">;
export type OrderToSend = OrdersToSend["shipments"][number];
/** What a move on an order answers: whether it was made, and the order as it is now. */
export type OrderMoved = Out<"x.shop.markPacked">;

/**
 * The client of every operation this entry calls. A customer's or the public's generated client
 * of a product with the Shop holds them all.
 */
export type ShopClient = PackClient<ShopOperations>;

// --- Plain functions ------------------------------------------------------------------------------

/**
 * Money as every screen words it (`@composable-os/client`, issue #577): `formatPrice` takes the
 * major unit (a variant's price, as the record holds it), `formatMoney` the minor unit (a quote's
 * or an order's amounts). The currency is always the host's, from the data.
 */
export {
  currencyDigits,
  formatMajor as formatPrice,
  formatMinor as formatMoney,
} from "@composable-os/client";

/** Where the site asks for a picture (the template's media route), at about `width` pixels. */
export function mediaPath(id: string, width?: number, base = ""): string {
  return `${base.replace(/\/+$/, "")}/api/media/${encodeURIComponent(id)}${width ? `?w=${Math.round(width)}` : ""}`;
}

/**
 * The next thing to do with an order to send, from what the host says it is: pack it; then send
 * it (post) or have it ready (collect); then hand it over. Null once nothing is left. Which moves
 * exist is the host's (the shipment's states): this only names the one the row offers.
 */
export type OrderStep = "pack" | "send" | "ready" | "collected";
export function nextStep(order: Pick<OrderToSend, "state" | "kind">): OrderStep | null {
  if (order.state === "to_pack") return "pack";
  if (order.state === "packed") return order.kind === "collect" ? "ready" : "send";
  if (order.state === "ready") return "collected";
  return null;
}

/** Whole days an order has waited, from when it started waiting to `now`; null when not known. */
export function daysWaiting(since: string | null, now: number = Date.now()): number | null {
  if (!since) return null;
  const at = Date.parse(since);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.floor((now - at) / 86_400_000));
}

/** The longest any of the orders has waited, in whole days; null with none, or none dated. */
export function oldestWait(
  orders: readonly Pick<OrderToSend, "waitingSince">[],
  now: number = Date.now(),
): number | null {
  let oldest: number | null = null;
  for (const order of orders) {
    const days = daysWaiting(order.waitingSince, now);
    if (days !== null && (oldest === null || days > oldest)) oldest = days;
  }
  return oldest;
}

/** Where an item's page is on the site: `/shop/<slug>` (its id when it has no address). */
export function itemPath(item: Pick<ItemOnSale, "id" | "slug">, base = "/shop"): string {
  return `${base.replace(/\/+$/, "")}/${encodeURIComponent(item.slug ?? item.id)}`;
}

/** What a buyer is told of stock: "Sold out", "Only 3 left", "Few left", or nothing. */
export function stockLabel(stock: StockShown): string | null {
  if (stock.status === "sold_out") return "Sold out";
  if (stock.status === "low") {
    return typeof stock.available === "number" ? `Only ${stock.available} left` : "Few left";
  }
  return null;
}

/** A tile's price: one price, or "From" the lowest when the variants differ. */
export function priceLabel(
  item: Pick<ItemOnSale, "priceFrom" | "priceTo" | "currency">,
  format: (major: number | null, currency: string | null) => string | null,
): string | null {
  if (item.priceFrom === null) return null;
  const from = format(item.priceFrom, item.currency);
  return item.priceTo !== null && item.priceTo !== item.priceFrom ? `From ${from}` : from;
}

/**
 * The values a buyer starts with: those of the first variant that is not sold out (else the
 * first), so the page opens on something they can buy.
 */
export function firstChoice(item: Pick<ItemOnSale, "variants">): (string | null)[] {
  const variant =
    item.variants.find((v) => v.stock.status !== "sold_out") ?? item.variants[0] ?? null;
  return variant ? [...variant.values] : [];
}

/** The variant with exactly these option values, or null when no variant has them. */
export function variantFor(
  item: Pick<ItemOnSale, "variants">,
  chosen: readonly (string | null)[],
): VariantOnSale | null {
  return (
    item.variants.find((variant) =>
      variant.values.every((value, index) => value === (chosen[index] ?? null)),
    ) ?? null
  );
}

/**
 * Whether choosing `value` for option `index`, keeping the other choices, names a variant, and
 * whether that one is sold out: a choice no variant has is shown as unavailable.
 */
export function choiceState(
  item: Pick<ItemOnSale, "variants">,
  chosen: readonly (string | null)[],
  index: number,
  value: string,
): "on_sale" | "sold_out" | "none" {
  const next = [...chosen];
  next[index] = value;
  const variant = variantFor(item, next);
  if (!variant) return "none";
  return variant.stock.status === "sold_out" ? "sold_out" : "on_sale";
}

/** The most a buyer may pick of a variant: none when sold out, else its most per order or 10. */
export function pickMax(variant: Pick<VariantOnSale, "maxPerOrder" | "stock">): number {
  if (variant.stock.status === "sold_out") return 0;
  return variant.maxPerOrder ?? 10;
}

/**
 * A rich-text description's words, block by block, for an item page that draws plain
 * paragraphs. A site with Content's rich-text block passes `renderText` to the item page instead.
 */
export function descriptionParagraphs(value: unknown): string[] {
  const blocks = (value as { blocks?: unknown } | null)?.blocks;
  if (!Array.isArray(blocks)) return typeof value === "string" && value ? [value] : [];
  const runs = (content: unknown): string =>
    Array.isArray(content)
      ? content
          .map((run: { type?: string; text?: string }) =>
            run?.type === "text" ? (run.text ?? "") : "\n",
          )
          .join("")
      : "";
  const out: string[] = [];
  const list = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const item of items as { content?: unknown; list?: { items?: unknown } }[]) {
      out.push(`• ${runs(item.content)}`);
      list(item.list?.items);
    }
  };
  for (const block of blocks as { type?: string; content?: unknown; items?: unknown }[]) {
    if (block.type === "list") list(block.items);
    else if (["paragraph", "heading", "quote", "callout"].includes(block.type ?? "")) {
      out.push(runs(block.content));
    }
  }
  return out.filter((paragraph) => paragraph.trim().length > 0);
}

/** A delivery option as the checkout offers it: its name, and where to collect. */
export function deliveryDetail(option: DeliveryOption): string | null {
  if (option.kind === "collect") return option.collectAt;
  if (option.everywhereElse) return "Posted anywhere we do not list separately";
  return option.countries.length ? `Posted to ${option.countries.join(", ")}` : null;
}

// --- The basket, on the device --------------------------------------------------------------------

/** One line of the basket: a variant and how many. Nothing else is kept. */
export interface BasketLine {
  variantId: string;
  quantity: number;
}

/** Where the basket is kept in the browser's storage. */
export const BASKET_KEY = "cos.shop.basket";
/** The event a page's other basket hooks hear when one of them changes it. */
export const BASKET_EVENT = "cos-shop-basket";
/** The most lines a basket holds (an order holds no more, ORDER_MAX_LINES less the delivery). */
export const BASKET_MAX_LINES = 49;

/** A basket read from storage: what is not a line is dropped. */
export function parseBasket(text: string | null): BasketLine[] {
  if (!text) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (line): line is BasketLine =>
          typeof line?.variantId === "string" &&
          Number.isInteger(line?.quantity) &&
          line.quantity > 0,
      )
      .slice(0, BASKET_MAX_LINES)
      .map((line) => ({ variantId: line.variantId, quantity: line.quantity }));
  } catch {
    return [];
  }
}

/** The basket with `quantity` more of a variant (a new line, or added to its line). */
export function addToBasket(
  basket: readonly BasketLine[],
  variantId: string,
  quantity: number,
): BasketLine[] {
  const count = Math.max(0, Math.trunc(quantity));
  if (count === 0) return [...basket];
  const found = basket.find((line) => line.variantId === variantId);
  if (found) {
    return basket.map((line) =>
      line.variantId === variantId ? { ...line, quantity: line.quantity + count } : line,
    );
  }
  return [...basket, { variantId, quantity: count }].slice(0, BASKET_MAX_LINES);
}

/** The basket with a line's quantity set; 0 takes the line out. */
export function setBasketQuantity(
  basket: readonly BasketLine[],
  variantId: string,
  quantity: number,
): BasketLine[] {
  const count = Math.max(0, Math.trunc(quantity));
  return count === 0
    ? basket.filter((line) => line.variantId !== variantId)
    : basket.map((line) => (line.variantId === variantId ? { ...line, quantity: count } : line));
}

/** The lines `order.quote` and `order.start` take, from the basket. */
export function orderLines(basket: readonly BasketLine[]): OrderLineInput[] {
  return basket.map((line) => ({ object: VARIANT, id: line.variantId, quantity: line.quantity }));
}

/** The browser's storage, as far as the basket uses it (absent on the server). */
export interface BasketStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser page, as far as the basket uses it: absent on the server. */
interface Page {
  localStorage?: BasketStorage;
  addEventListener(
    type: string,
    listener: (event: { type: string; key?: string | null }) => void,
  ): void;
  removeEventListener(
    type: string,
    listener: (event: { type: string; key?: string | null }) => void,
  ): void;
  dispatchEvent(event: unknown): boolean;
}

/** The browser page, or null when this runs on the server. */
function page(): Page | null {
  const g = globalThis as unknown as { window?: Page };
  return g.window ?? null;
}

/** The page's localStorage, or null on the server or where the browser refuses it. */
export function browserStorage(): BasketStorage | null {
  try {
    return page()?.localStorage ?? null;
  } catch {
    return null;
  }
}

// --- What the host said ---------------------------------------------------------------------------

/** A refusal's code, rule, the line it names and the host's own words. */
export function refusalOf(error: unknown): {
  code: string | null;
  rule: string | null;
  line: number | null;
  id: string | null;
  message: string | null;
} {
  const e = error as {
    code?: string;
    message?: string;
    details?: { rule?: string; line?: number; id?: string; details?: Record<string, unknown> };
  } | null;
  const details = (e?.details?.details ?? e?.details ?? {}) as Record<string, unknown>;
  return {
    code: typeof e?.code === "string" ? e.code : null,
    rule: typeof details.rule === "string" ? details.rule : null,
    line: typeof details.line === "number" ? details.line : null,
    id: typeof details.id === "string" ? details.id : null,
    message: typeof e?.message === "string" ? e.message : null,
  };
}

/** What the host said when it refused a basket or an order, in the buyer's words. */
export function refusalWords(error: unknown): string {
  const refused = refusalOf(error);
  switch (refused.rule) {
    case "sold_out":
    case "not_enough":
      return "Some of what is in your basket has sold out. Take it out or choose fewer.";
    case "max_per_order":
      return "That is more than one order may hold. Choose fewer.";
    case "address_country":
    case "not_sold_here":
    case "address_needed":
    case "delivery_needed":
      // The host's words name the item, the option or the country.
      return refused.message ?? "Choose how your order gets to you.";
    case "not_for_sale":
      return "Something in your basket is no longer on sale. Take it out to carry on.";
  }
  if (refused.code === "not_found") {
    return "Something in your basket is no longer on sale. Take it out to carry on.";
  }
  if (refused.code === "invalid_input" || refused.code === "validation") {
    return refused.message ?? "Check what you entered and try again.";
  }
  return "We could not do that just now. Try again in a moment.";
}

/**
 * The basket line a refusal names, so the buyer can take it out: by its position in the lines
 * sent, or by the variant's id when the host did not find it.
 */
export function refusedLine(error: unknown, basket: readonly BasketLine[]): BasketLine | null {
  const refused = refusalOf(error);
  if (refused.line !== null) return basket[refused.line] ?? null;
  if (refused.id) return basket.find((line) => line.variantId === refused.id) ?? null;
  return null;
}

/** What the order's page says, from its real state. */
export function orderStatus(order: Pick<BuyerOrder, "state">): {
  kind: "waiting" | "paid" | "closed";
  title: string;
  /** True while the page should keep asking: the provider's word has not arrived yet. */
  waiting: boolean;
} {
  switch (order.state) {
    case "pending":
      return { kind: "waiting", title: "Waiting for your payment to be confirmed", waiting: true };
    case "paid":
    case "part_paid":
      return {
        kind: "paid",
        title: "Paid. Thank you: a receipt is on its way by email.",
        waiting: false,
      };
    default:
      return {
        kind: "closed",
        title: `This order is ${order.state.replace("_", " ")}.`,
        waiting: false,
      };
  }
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The app's `useQuery`, as far as these hooks use it. */
export type UseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  refetchInterval?:
    | ((query: { state: { data: T | undefined } }) => number | false)
    | number
    | false;
  enabled?: boolean;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** The app's `useMutation`, as far as these hooks use it. */
export type UseMutation = <I, O>(options: {
  mutationKey: readonly unknown[];
  mutationFn: (input: I) => Promise<O>;
  gcTime?: number;
}) => {
  mutate(input: I): void;
  mutateAsync(input: I): Promise<O>;
  data: O | undefined;
  isPending: boolean;
  error: unknown;
  reset?: () => void;
};

/** The app's `useState`. */
export type UseState = <T>(initial: T) => [T, (next: T | ((previous: T) => T)) => void];

/** The app's `useEffect`. */
export type UseEffect = (effect: () => undefined | (() => void), deps?: readonly unknown[]) => void;

/** What the shop's hooks take of the app's React. */
export interface ShopReact {
  useQuery: UseQuery;
  useMutation: UseMutation;
  useState: UseState;
  useEffect: UseEffect;
}

/** How often the order's page asks again while the provider's word has not arrived. */
export const WAITING_POLL_MS = 2000;

/**
 * The operations each hook calls (ADR 0453). The basket and the variant picker call none: they
 * are the buyer's own, on the device.
 */
export const SHOP_HOOKS_CALL = {
  useItemsOnSale: ["x.shop.itemsOnSale"],
  useItem: ["x.shop.itemsOnSale"],
  useVariantPicker: [],
  useBasket: [],
  useQuote: ["order.quote"],
  useDeliveryOptions: ["x.shop.deliveryOptions"],
  useStartOrder: ["order.start"],
  useCheckout: ["order.checkout"],
  useOrder: ["order.view", "order.get"],
  // The staff's (stage 86 step 2): the orders to send, and each move on a row.
  useOrdersToSend: ["x.shop.shipmentsToSend"],
  useMarkPacked: ["x.shop.markPacked"],
  useUndoPacked: ["x.shop.undoPacked"],
  useMarkSent: ["x.shop.markSent"],
  useMarkReady: ["x.shop.markReady"],
  useMarkCollected: ["x.shop.markCollected"],
} as const;

/**
 * Hooks for a React app:
 * `const shop = createShopHooks({ useQuery, useMutation, useState, useEffect }, api)`. `api` is
 * the customer's (or the public's) generated client of a product with the Shop. The hooks it
 * cannot back are not there, and calling one does not compile.
 *
 * `storage` is where the basket is kept: the browser's localStorage by default, read only after
 * the page is drawn, so a page drawn on the server shows an empty basket until the browser has it.
 */
export function createShopHooks<C extends ClientHolding>(
  react: ShopReact,
  client: C,
  storage: () => BasketStorage | null = browserStorage,
) {
  return packHooks(client, SHOP_HOOKS_CALL, (api: ShopClient) => allShopHooks(react, api, storage));
}

function allShopHooks(react: ShopReact, api: ShopClient, storage: () => BasketStorage | null) {
  const { useQuery, useMutation, useState, useEffect } = react;
  return {
    /** The items on sale online (or one category's), each with its variants and stock. */
    useItemsOnSale(input: In<"x.shop.itemsOnSale"> = {}) {
      return useQuery(api.query("x.shop.itemsOnSale", input));
    },
    /** One item, by its address (or id): `item` is null when nothing on sale has it. */
    useItem(slug: string) {
      const read = useQuery(api.query("x.shop.itemsOnSale", { slug, limit: 1 }));
      return { ...read, item: read.data ? (read.data.items[0] ?? null) : undefined };
    },
    /** The buyer's choice of one item's options and how many, and the variant it names. */
    useVariantPicker(item: ItemOnSale | null | undefined) {
      const [chosen, setChosen] = useState<(string | null)[] | null>(null);
      const [quantity, setQuantityState] = useState(1);
      const values = chosen ?? (item ? firstChoice(item) : []);
      // An item with no options is picked by its variant's name: the values are then empty, and
      // the variant is the one named by `pickVariant`.
      const [named, setNamed] = useState<string | null>(null);
      const variant = item
        ? item.options.length
          ? variantFor(item, values)
          : (item.variants.find((v) => v.id === named) ??
            item.variants.find((v) => v.stock.status !== "sold_out") ??
            item.variants[0] ??
            null)
        : null;
      const max = variant ? pickMax(variant) : 0;
      return {
        values,
        variant,
        quantity: Math.min(quantity, Math.max(max, 1)),
        max,
        choose(index: number, value: string) {
          setChosen((previous) => {
            const next = [...(previous ?? values)];
            next[index] = value;
            return next;
          });
        },
        pickVariant(variantId: string) {
          setNamed(variantId);
        },
        setQuantity(next: number) {
          setQuantityState(Math.max(1, Math.trunc(next) || 1));
        },
      };
    },
    /**
     * The buyer's basket, kept on their device: what is in it and how many. `ready` is false until
     * the browser's copy is read (never on the server). Every basket on the page hears a change.
     */
    useBasket() {
      const [lines, setLines] = useState<BasketLine[]>([]);
      const [ready, setReady] = useState(false);
      useEffect(() => {
        const read = () => setLines(parseBasket(storage()?.getItem(BASKET_KEY) ?? null));
        read();
        setReady(true);
        const here = page();
        if (!here) return undefined;
        const heard = (event: { type: string; key?: string | null }) => {
          if (event.type === "storage" && event.key !== BASKET_KEY) return;
          read();
        };
        here.addEventListener(BASKET_EVENT, heard);
        here.addEventListener("storage", heard);
        return () => {
          here.removeEventListener(BASKET_EVENT, heard);
          here.removeEventListener("storage", heard);
        };
      }, []);
      const save = (next: BasketLine[]) => {
        const kept = storage();
        try {
          if (next.length) kept?.setItem(BASKET_KEY, JSON.stringify(next));
          else kept?.removeItem(BASKET_KEY);
        } catch {
          // A full or refused storage keeps the basket for this page only.
        }
        setLines(next);
        page()?.dispatchEvent(new Event(BASKET_EVENT));
      };
      const current = () => parseBasket(storage()?.getItem(BASKET_KEY) ?? null);
      return {
        lines,
        ready,
        count: lines.reduce((n, line) => n + line.quantity, 0),
        add: (variantId: string, quantity = 1) => save(addToBasket(current(), variantId, quantity)),
        set: (variantId: string, quantity: number) =>
          save(setBasketQuantity(current(), variantId, quantity)),
        remove: (variantId: string) => save(setBasketQuantity(current(), variantId, 0)),
        clear: () => save([]),
      };
    },
    /**
     * The host's price of the basket (`order.quote`): its lines, the delivery chosen, the total
     * and what is still to do. Nothing is asked while the basket is empty.
     */
    useQuote(lines: readonly BasketLine[], delivery?: DeliveryChoice | null) {
      const input: In<"order.quote"> = {
        lines: orderLines(lines),
        ...(delivery ? { delivery } : {}),
      };
      return useQuery({ ...api.query("order.quote", input), enabled: lines.length > 0 });
    },
    /** The ways an online order can reach its buyer, for the checkout's choice. */
    useDeliveryOptions() {
      return useQuery(api.query("x.shop.deliveryOptions", {}));
    },
    /** Starts the order through the host, which prices it and holds the stock while it is paid. */
    useStartOrder() {
      // A visitor's agreements and address go in this call: not kept in the app's cache after it.
      return useMutation({ ...api.mutation("order.start"), gcTime: 0 });
    },
    /** Opens the payment provider's page for an order. */
    useCheckout() {
      return useMutation(api.mutation("order.checkout"));
    },
    /** One order as its buyer sees it, asked again while it waits for the provider. */
    useOrder(order: { id: string; token?: string | null } | null) {
      const options = order
        ? order.token
          ? api.query("order.view", { id: order.id, token: order.token })
          : api.query("order.get", { id: order.id })
        : { queryKey: ["order.none"], queryFn: async () => undefined as never };
      return useQuery<BuyerOrder>({
        ...options,
        enabled: order !== null,
        refetchInterval: (query) =>
          query.state.data && orderStatus(query.state.data).waiting ? WAITING_POLL_MS : false,
      });
    },
    /** Staff: the orders to pack, send and hand over, oldest first, with what is in each. */
    useOrdersToSend() {
      return useQuery(api.query("x.shop.shipmentsToSend", {}));
    },
    /** Staff: an order's goods are boxed. */
    useMarkPacked() {
      return useMutation(api.mutation("x.shop.markPacked"));
    },
    /** Staff: "packed" taken back, the undo of the move above. */
    useUndoPacked() {
      return useMutation(api.mutation("x.shop.undoPacked"));
    },
    /** Staff: a posted order has gone, with its courier and tracking number if there are any. */
    useMarkSent() {
      return useMutation(api.mutation("x.shop.markSent"));
    },
    /** Staff: an order to collect is waiting where the buyer picks it up. */
    useMarkReady() {
      return useMutation(api.mutation("x.shop.markReady"));
    },
    /** Staff: the buyer has picked their order up. */
    useMarkCollected() {
      return useMutation(api.mutation("x.shop.markCollected"));
    },
  };
}

/**
 * Every hook of this entry, as a client of all its operations gets them. A block takes the ones
 * it calls: `Pick<ShopHooks, "useItemsOnSale">`.
 */
export type ShopHooks = ReturnType<typeof allShopHooks>;

// The pack's words (stage 86 Part H): a block reads them as `translator(messages, { overrides })`
// (`@composable-os/client`), the app's own words over them from `../../messages/shop.ts`.
export { default as messages } from "../messages/en.ts";
