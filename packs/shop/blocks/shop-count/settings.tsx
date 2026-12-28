// Whether one thing on the shelf is counted, how many there are when counting starts, and how few are
// left when staff are told.
import {
  type ShelfRow,
  type ShopHooks,
  shelfName,
  staffRefusal,
  typedQuantity,
  VARIANT,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";

export function CountSettings({
  shop,
  row,
  places,
  onClose,
  onDone,
}: {
  shop: Pick<ShopHooks, "useCountThis" | "useSetValue">;
  row: ShelfRow;
  places: { id: string; name: string }[];
  onClose: () => void;
  onDone: (words: string) => void;
}) {
  const form = useId();
  const count = shop.useCountThis();
  const change = shop.useSetValue();
  const several = places.length > 1;
  const at = several ? places : [{ id: "", name: "" }];
  const [counted, setCounted] = useState(row.counted);
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [tellAt, setTellAt] = useState(String(row.tellAt ?? 3));
  const [problem, setProblem] = useState<string | null>(null);
  const busy = count.isPending || change.isPending;
  const what = shelfName(row);
  const starting = counted && !row.counted;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const tell = tellAt.trim() ? typedQuantity(tellAt) : 0;
    const now = at.map((place) => typedQuantity(numbers[place.id] ?? ""));
    if (starting && now.some((n) => n === null)) {
      setProblem(t("shop.countMissing"));
      return;
    }
    if (counted && tell === null) {
      setProblem(t("shop.badNumber"));
      return;
    }
    try {
      if (counted && tell !== row.tellAt) {
        await change.mutateAsync({ object: VARIANT, id: row.id, values: { reorderAt: tell } });
      }
      if (counted !== row.counted) {
        await count.mutateAsync({
          object: VARIANT,
          id: row.id,
          counted,
          ...(starting && several
            ? { at: places.map((p, i) => ({ location: p.id, onHand: now[i] ?? 0 })) }
            : {}),
          ...(starting && !several ? { onHand: now[0] ?? 0 } : {}),
        });
      }
      onDone(
        counted === row.counted
          ? t("shop.saved")
          : t(counted ? "shop.countStarted" : "shop.countStopped", { what }),
      );
    } catch (error) {
      setProblem(staffRefusal(error));
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={what}
      footer={
        <>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <Button type="submit" form={form} size="touch" disabled={busy}>
            {t("shop.save")}
          </Button>
        </>
      }
    >
      <Form id={form} className="grid gap-5" onSubmit={submit}>
        <SettingSentence
          control="switch"
          before={t("shop.countThis")}
          hasAfter={false}
          hasSays
          says={t("shop.countThisSays")}
          switchProps={{
            checked: counted,
            onCheckedChange: (on: boolean) => {
              setProblem(null);
              setCounted(on);
            },
          }}
        />
        {starting
          ? at.map((place) => (
              <Field key={place.id}>
                <FieldLabel htmlFor={`${form}-${place.id}`}>
                  {several ? t("shop.countAt", { place: place.name }) : t("shop.countStart")}
                </FieldLabel>
                <Input
                  id={`${form}-${place.id}`}
                  className="w-32 max-md:h-11"
                  inputMode="numeric"
                  value={numbers[place.id] ?? ""}
                  onChange={(e) => {
                    setProblem(null);
                    setNumbers((all) => ({ ...all, [place.id]: e.target.value }));
                  }}
                />
              </Field>
            ))
          : null}
        {counted ? (
          <Field need="optional">
            <FieldLabel htmlFor={`${form}-tell`}>{t("shop.tellAt")}</FieldLabel>
            <Input
              id={`${form}-tell`}
              className="w-32 max-md:h-11"
              inputMode="numeric"
              value={tellAt}
              onChange={(e) => {
                setProblem(null);
                setTellAt(e.target.value);
              }}
            />
            <FieldDescription>{t("shop.tellAtSays")}</FieldDescription>
          </Field>
        ) : null}
      </Form>
    </ItemSheet>
  );
}
