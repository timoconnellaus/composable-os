// What people can hire (stage 185): each kind of gear or set of lockers with how many are out, and
// the panel one is added or changed in. A set-up page. No drawing shows it: it follows "What each one
// needs" (bookings-bring-setup), the screen the same business sets gear up on.

import { formatMajor } from "@composable-os/client";
import {
  type HireRow,
  type HireSetup,
  lastsWords,
  type ShopHooks,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { type Said, SaidNote, useLocations } from "../shop-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SideDock } from "../ui-side-dock/side-dock.tsx";
import { HireSheet } from "./sheet.tsx";

export type HireSetupHooks = Pick<
  ShopHooks,
  "useHires" | "useSaveHire" | "useSetValue" | "useLocationList"
>;

/** "One visit · $5.00": how long, and each price it has. */
function lineOf(hire: HireRow, currency: HireSetup["currency"]): string {
  const money = (amount: number) => formatMajor(amount, currency);
  return [
    hire.price === null ? null : lastsWords(hire),
    hire.price === null ? null : hire.price ? money(hire.price) : t("shop.free"),
    hire.weekPrice === null ? null : t("shop.aWeek", { price: money(hire.weekPrice) }),
    hire.monthPrice === null ? null : t("shop.aMonth", { price: money(hire.monthPrice) }),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function HireSetUp({ shop }: { shop: HireSetupHooks }) {
  const asked = shop.useHires();
  const { places } = useLocations(shop);
  const change = shop.useSetValue();
  const [open, setOpen] = useState<{ hire: HireRow | null; kind: HireRow["kind"] } | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (asked.isPending)
    return <PageSkeleton shape="list" label="hire and lockers" className="p-4 sm:p-6" />;
  if (asked.error || !asked.data) return <FieldError>{t("shop.notLoaded")}</FieldError>;
  const { hires, plans, currency } = asked.data;

  /** Takes one off the list, or puts it back: who has one keeps it until it is back. */
  async function setState(hire: HireRow, state: "active" | "retired") {
    setProblem(null);
    try {
      await change.mutateAsync({ object: "shop.hire", id: hire.id, values: { state } });
      setOpen(null);
      setSaid(
        state === "retired"
          ? {
              words: t("shop.retired", { name: hire.name }),
              undo: () => setState(hire, "active"),
            }
          : null,
      );
    } catch (error) {
      setSaid(null);
      setProblem(staffRefusal(error));
    }
    await asked.refetch?.();
  }

  return (
    <SideDock scrolls>
      <PageHeader
        title={t("shop.hire")}
        actions={
          <>
            <Button
              variant="outline"
              size="touch"
              onClick={() => setOpen({ hire: null, kind: "locker" })}
            >
              <PlusIcon aria-hidden="true" />
              {t("shop.newLockers")}
            </Button>
            <Button size="touch" onClick={() => setOpen({ hire: null, kind: "gear" })}>
              <PlusIcon aria-hidden="true" />
              {t("shop.newGear")}
            </Button>
          </>
        }
      />
      <div className="grid gap-4 p-4 sm:p-6">
        {said ? <SaidNote said={said} busy={change.isPending} /> : null}
        {problem ? <FieldError>{problem}</FieldError> : null}
        {hires.length ? (
          <ul className="overflow-hidden rounded-lg border bg-card">
            {hires.map((hire) => (
              <li key={hire.id} className="border-t first:border-t-0">
                <ItemButton
                  variant="default"
                  className="min-h-14 rounded-none"
                  onClick={() => setOpen({ hire, kind: hire.kind })}
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle>{hire.name}</ItemTitle>
                    <ItemDescription>{lineOf(hire, currency)}</ItemDescription>
                  </ItemContent>
                  <span className="shrink-0 text-sm tabular-nums">
                    {t("shop.hireLine", { out: hire.out, total: hire.total })}
                  </span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </ItemButton>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("shop.hireNone")} description={t("shop.hireNoneHow")} />
        )}
      </div>
      {open ? (
        <HireSheet
          key={open.hire?.id ?? open.kind}
          shop={shop}
          hire={open.hire}
          kind={open.kind}
          plans={plans ?? []}
          currency={currency}
          places={places}
          busy={change.isPending}
          onClose={() => setOpen(null)}
          onRetire={(hire) => void setState(hire, "retired")}
          onSaved={(words) => {
            setOpen(null);
            setProblem(null);
            setSaid({ words });
            void asked.refetch?.();
          }}
        />
      ) : null}
    </SideDock>
  );
}
