// Counting the shelf on a phone (stage 185): how many of each there are in big numbers, a plus, a
// minus and one Save. What is saved is how far each number moved, so two people counting at once
// both land. Its panel says whether a thing is counted and when staff are told.

import {
  type ShelfRow,
  type ShopHooks,
  shelfName,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { LocationPick, type Said, SaidNote, useLocations } from "../shop-parts/parts.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SideDock } from "../ui-side-dock/side-dock.tsx";
import { CountSettings } from "./settings.tsx";

export type CountHooks = Pick<
  ShopHooks,
  "useShelf" | "useCorrectCount" | "useCountThis" | "useSetValue" | "useLocationList"
>;

/** A number being changed: what it was when it was first touched, and what it is now. */
interface Change {
  from: number;
  to: number;
}

const MOST = 1_000_000;

function Stepper({
  row,
  change,
  onChange,
}: {
  row: ShelfRow;
  change: Change | undefined;
  onChange: (to: number) => void;
}) {
  const now = change?.to ?? row.onHand ?? 0;
  const what = shelfName(row);
  // As it is typed: an empty box is on its way to a number.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        variant="outline"
        size="icon-touch"
        aria-label={t("shop.fewer", { what })}
        disabled={now <= 0}
        onClick={() => onChange(now - 1)}
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <Input
        aria-label={t("shop.numberOf", { what })}
        className="h-11 w-16 px-1 text-center font-semibold text-xl tabular-nums md:text-xl"
        inputMode="numeric"
        value={typed ?? String(now)}
        onChange={(e) => {
          const text = e.target.value.trim();
          setTyped(text);
          if (/^\d{1,6}$/.test(text)) onChange(Math.min(Number(text), MOST));
        }}
        onBlur={() => setTyped(null)}
      />
      <Button
        variant="outline"
        size="icon-touch"
        aria-label={t("shop.more", { what })}
        onClick={() => onChange(now + 1)}
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function CountShelf({ shop }: { shop: CountHooks }) {
  const { places, ready } = useLocations(shop);
  const [picked, setPicked] = useState<string | null>(null);
  const location = picked ?? places[0]?.id ?? null;
  const asked = shop.useShelf(location ? { location } : {});
  const correct = shop.useCorrectCount();
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!ready || asked.isPending)
    return <PageSkeleton shape="list" label="the shelf" className="p-4 sm:p-6" />;
  if (asked.error || !asked.data) return <FieldError>{t("shop.notLoaded")}</FieldError>;
  const { rows } = asked.data;
  const moved = rows.filter((row) => changes[row.id] && row.counted);
  const shown = rows.find((row) => row.id === open);

  const change = (row: ShelfRow, to: number) => {
    setSaid(null);
    setProblem(null);
    setChanges((all) => {
      const from = all[row.id]?.from ?? row.onHand ?? 0;
      const { [row.id]: _, ...rest } = all;
      return to === from ? rest : { ...rest, [row.id]: { from, to } };
    });
  };

  async function save() {
    setSaving(true);
    setSaid(null);
    setProblem(null);
    const failed: { name: string; error: unknown }[] = [];
    let saved = 0;
    for (const row of moved) {
      const moving = changes[row.id];
      if (!moving) continue;
      const { object, id, place } = row.correct ?? {
        object: "shop.variant",
        id: row.id,
        place: null,
      };
      try {
        await correct.mutateAsync({
          object,
          id,
          ...(place ? { place } : {}),
          quantity: moving.to - moving.from,
          reason: t("shop.countReason"),
        });
        saved += 1;
        setChanges(({ [row.id]: _, ...rest }) => rest);
      } catch (error) {
        failed.push({ name: shelfName(row), error });
      }
    }
    await asked.refetch?.();
    setSaving(false);
    if (saved) setSaid({ words: t("shop.countSaved", { count: saved }) });
    if (failed.length) {
      setProblem(
        `${t("shop.countSome", { names: failed.map((f) => f.name).join(", ") })} ${staffRefusal(failed[0]?.error)}`,
      );
    }
  }

  return (
    <SideDock scrolls>
      <PageHeader
        title={t("shop.count")}
        toolbar={
          places.length > 1 ? (
            <LocationPick
              places={places}
              value={location}
              onPick={(id) => {
                setPicked(id);
                setChanges({});
                setOpen(null);
              }}
            />
          ) : undefined
        }
      />
      <div className="grid gap-4 p-4 sm:p-6">
        {said ? <SaidNote said={said} /> : null}
        {problem ? <FieldError>{problem}</FieldError> : null}
        {rows.length ? (
          <ul className="overflow-hidden rounded-lg border bg-card">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-end gap-x-2 border-t pr-3 first:border-t-0"
              >
                <ItemButton
                  variant="default"
                  className="min-h-16 min-w-0 flex-1 basis-40 rounded-none"
                  aria-label={t("shop.settingsOf", { what: shelfName(row) })}
                  onClick={() => setOpen(row.id)}
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle>
                      {shelfName(row)}
                      {row.low ? <Badge variant="outline">{t("shop.low")}</Badge> : null}
                    </ItemTitle>
                    <ItemDescription>
                      {[
                        row.counted ? null : t("shop.notCounted"),
                        row.held ? t("shop.countHeld", { count: row.held }) : null,
                        row.waiting ? t("shop.wanted", { count: row.waiting }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </ItemDescription>
                  </ItemContent>
                </ItemButton>
                {row.counted && (row.correct || places.length < 2) ? (
                  <div className="py-2">
                    <Stepper
                      row={row}
                      change={changes[row.id]}
                      onChange={(to) => change(row, to)}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("shop.countNone")} description={t("shop.countNoneHow")} />
        )}
        {moved.length ? (
          <div className="sticky bottom-0 -mx-4 border-t bg-background p-4 sm:mx-0 sm:px-0">
            <Button
              size="touch"
              className="w-full sm:w-auto"
              disabled={saving}
              onClick={() => void save()}
            >
              {t("shop.saveCount", { count: moved.length })}
            </Button>
          </div>
        ) : null}
      </div>
      {shown ? (
        <CountSettings
          key={shown.id}
          shop={shop}
          row={shown}
          places={places}
          onClose={() => setOpen(null)}
          onDone={(words) => {
            setChanges(({ [shown.id]: _, ...rest }) => rest);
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
