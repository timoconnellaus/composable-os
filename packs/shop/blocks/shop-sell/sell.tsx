// A sale at the desk (stage 185): press what they are buying, choose who, take the payment. The host
// prices it, with their plan's price, and takes it off this location's shelf. A day's-work screen.

import type { ScreenLinks } from "@composable-os/client";
import { formatMajor } from "@composable-os/client";
import {
  type BasketLine,
  pickMax,
  type ShelfRow,
  type ShopHooks,
  setBasketQuantity,
  shelfName,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { useState } from "react";
import { LocationPick, type Said, SaidNote, useLocations } from "../shop-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DockPanel, SideDock } from "../ui-side-dock/side-dock.tsx";
import { SalePanel } from "./sale.tsx";

export type SellHooks = Pick<
  ShopHooks,
  | "useShelf"
  | "useLocationList"
  | "useFindPeople"
  | "useSaleQuote"
  | "useTheirCredit"
  | "useMayTakePayments"
  | "useStartOrder"
  | "useCancelSale"
  | "useSpendCredit"
  | "useTakePayment"
>;

/** How many of one a sale can hold: what is left where it is counted, else what an order may. */
const mostOf = (row: ShelfRow) =>
  Math.min(
    row.available ?? Number.POSITIVE_INFINITY,
    pickMax({ maxPerOrder: 99, stock: { status: "in_stock" } }),
  );

export function SellAtDesk({ shop, links }: { shop: SellHooks; links?: ScreenLinks }) {
  const { places, ready } = useLocations(shop);
  const [picked, setPicked] = useState<string | null>(null);
  const location = picked ?? places[0]?.id ?? null;
  const asked = shop.useShelf({ sale: true, ...(location ? { location } : {}) });
  const [typed, setTyped] = useState("");
  const [basket, setBasket] = useState<BasketLine[]>([]);
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!ready || asked.isPending)
    return <PageSkeleton shape="cards" label="what you sell" className="p-4 sm:p-6" />;
  if (asked.error || !asked.data) return <FieldError>{t("shop.notLoaded")}</FieldError>;
  const { rows, takeNow } = asked.data;
  const words = typed.trim().toLowerCase();
  const found = words
    ? rows.filter(
        (row) =>
          row.barcode?.toLowerCase() === words || shelfName(row).toLowerCase().includes(words),
      )
    : rows;
  const count = basket.reduce((n, line) => n + line.quantity, 0);
  const inBasket = (id: string) => basket.find((line) => line.variantId === id)?.quantity ?? 0;
  const set = (row: ShelfRow, quantity: number) => {
    setSaid(null);
    setProblem(null);
    const most = Math.min(quantity, mostOf(row));
    setBasket((now) =>
      now.some((line) => line.variantId === row.id)
        ? setBasketQuantity(now, row.id, most)
        : [...now, { variantId: row.id, quantity: most }],
    );
  };
  const seeOrder = (id: string) =>
    links
      ? { next: { label: t("shop.seeOrder"), go: () => links.go(links.record("order", id)) } }
      : {};
  const finished = (orderId: string, words: string, failed = false) => {
    setBasket([]);
    setOpen(false);
    setSaid({ words, ...seeOrder(orderId) });
    setProblem(failed ? t("shop.startedUnpaidHow") : null);
    void asked.refetch?.();
  };

  return (
    <SideDock scrolls>
      <PageHeader
        title={t("shop.sell")}
        actions={
          count ? (
            <Button size="touch" onClick={() => setOpen(true)}>
              {t("shop.seeBasket", { count })}
            </Button>
          ) : undefined
        }
        toolbar={
          <>
            <Input
              type="search"
              autoComplete="off"
              className="min-w-0 flex-1 basis-48 max-md:h-11 sm:max-w-80"
              aria-label={t("shop.find")}
              placeholder={t("shop.find")}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <LocationPick
              places={places}
              value={location}
              onPick={(id) => {
                setPicked(id);
                setBasket([]);
                setOpen(false);
              }}
            />
          </>
        }
      />
      <div className="grid gap-4 p-4 sm:p-6">
        {said ? <SaidNote said={said} /> : null}
        {problem ? <FieldError>{problem}</FieldError> : null}
        {takeNow ? null : <FieldError>{t("shop.noTakeNow")}</FieldError>}
        {rows.length ? null : (
          <EmptyState title={t("shop.sellNone")} description={t("shop.sellNoneHow")} />
        )}
        <div role="status">
          {rows.length && !found.length ? <p className="text-sm">{t("shop.findNone")}</p> : null}
        </div>
        {found.length ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3">
            {found.map((row) => {
              const { soldOut } = row;
              const has = inBasket(row.id);
              return (
                <li key={row.id}>
                  <ItemButton
                    variant="outline"
                    className="h-full min-h-20 items-start bg-card"
                    disabled={!takeNow || soldOut || has >= mostOf(row)}
                    onClick={() => set(row, has + 1)}
                  >
                    <ItemContent className="min-w-0">
                      <ItemTitle>{shelfName(row)}</ItemTitle>
                      <ItemDescription>
                        {[
                          row.price === null
                            ? null
                            : formatMajor(row.price, asked.data?.currency ?? null),
                          soldOut
                            ? t("shop.soldOut")
                            : row.counted
                              ? t("shop.left", { count: row.available ?? 0 })
                              : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </ItemDescription>
                    </ItemContent>
                    {has ? (
                      <span className="font-semibold tabular-nums">
                        <span className="sr-only">{t("shop.inBasket")}</span>
                        {has}
                      </span>
                    ) : null}
                  </ItemButton>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      {open && count ? (
        <DockPanel title={t("shop.basket")} size="wide" onClose={() => setOpen(false)}>
          <SalePanel
            shop={shop}
            rows={rows}
            basket={basket}
            takeNow={takeNow}
            location={places.length > 1 ? location : null}
            mostOf={mostOf}
            onSet={set}
            onSold={finished}
          />
        </DockPanel>
      ) : null}
    </SideDock>
  );
}
