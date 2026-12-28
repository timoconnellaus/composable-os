// One thing people need: whether they must have it, borrowing it and for how much, what they can
// buy, and the plans it is free with. The shop and the plans are offered only where the business has
// them. A person sets a price here, never the assistant, so Save is the person's own act.
import {
  type BookingsHooks,
  type BringSetup,
  gearPrice,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldTitle, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "../ui-setting-sentence/setting-sentence.tsx";
import { type Done, notSaved } from "./rule-sheet.tsx";

export type DraftGear = Omit<BringSetup["gear"][number], "id"> & { gearId?: string };

export function GearSheet({
  bookings,
  setup,
  currency,
  start,
  onClose,
  onDone,
}: {
  bookings: Pick<BookingsHooks, "useGearSave" | "useBringRemove">;
  setup: BringSetup;
  currency: string | null;
  start: DraftGear;
  onClose: () => void;
  onDone: Done;
}) {
  const save = bookings.useGearSave();
  const remove = bookings.useBringRemove();
  const [draft, setDraft] = useState(start);
  // As it is typed: "3." is on its way to being a price.
  const [price, setPrice] = useState(start.borrowPrice ? String(start.borrowPrice) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const form = useId();
  const busy = save.isPending || remove.isPending;
  const change = (values: Partial<DraftGear>) => {
    setProblem(null);
    setDraft((d) => {
      const next = { ...d, ...values };
      // Nobody starts on a way that is no longer offered.
      if ((next.start === "borrow" && !next.borrow) || (next.start === "buy" && !next.buyId)) {
        next.start = "none";
      }
      return next;
    });
  };
  const usedBy = setup.places.filter((p) => start.gearId && p.gearIds.includes(start.gearId));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const name = draft.name.trim();
    const amount = price.trim() ? Number(price.trim()) : 0;
    if (!name) {
      setProblem(t("gym.setUp.nameMissing"));
      return;
    }
    if (draft.borrow && !(amount >= 0 && amount <= 10_000)) {
      setProblem(t("gym.bring.badPrice"));
      return;
    }
    try {
      const { gearId } = await save.mutateAsync({
        ...draft,
        name,
        borrowPrice: draft.borrow ? amount : null,
      });
      onDone(
        t(start.gearId ? "gym.setUp.saved" : "gym.bring.gearAdded"),
        start.gearId ? () => save.mutateAsync(start) : () => remove.mutateAsync({ gearId }),
      );
    } catch (error) {
      setProblem(notSaved(error));
    }
  }

  async function takeAway(gearId: string) {
    try {
      await remove.mutateAsync({ gearId });
      onDone(t("gym.bring.gearRemoved"));
    } catch (error) {
      setProblem(notSaved(error));
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={start.gearId ? start.name : t("gym.bring.newGear")}
      footer={
        <>
          <Button type="submit" form={form} size="touch" disabled={busy}>
            {t("gym.setUp.save")}
          </Button>
          {start.gearId ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="text-destructive"
              disabled={busy}
              onClick={() => start.gearId && void takeAway(start.gearId)}
            >
              {t("gym.bring.remove")}
            </Button>
          ) : null}
        </>
      }
    >
      <Form id={form} className="grid gap-5" onSubmit={submit}>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <Field need="required" missing={t("gym.setUp.nameMissing")}>
          <FieldLabel htmlFor={`${form}-name`}>{t("gym.setUp.name")}</FieldLabel>
          <Input
            id={`${form}-name`}
            className="max-md:h-11"
            maxLength={60}
            value={draft.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </Field>
        <div className="grid gap-1">
          <SettingSentence
            control="switch"
            before={t("gym.bring.mustHaveIt")}
            hasAfter={false}
            hasSays
            says={t("gym.bring.mustHaveSays")}
            switchProps={{
              checked: draft.must,
              onCheckedChange: (must: boolean) => change({ must }),
            }}
          />
          <SettingSentence
            control="switch"
            before={t("gym.bring.canBorrow")}
            hasAfter={false}
            switchProps={{
              checked: draft.borrow,
              onCheckedChange: (borrow: boolean) => change({ borrow }),
            }}
          />
        </div>
        {draft.borrow ? (
          <Field need="optional">
            <FieldLabel htmlFor={`${form}-price`}>
              {t("gym.bring.borrowPrice", { currency: currency ?? "" })}
            </FieldLabel>
            <Input
              id={`${form}-price`}
              className="w-32 max-md:h-11"
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                setProblem(null);
                setPrice(e.target.value);
              }}
            />
          </Field>
        ) : null}
        {draft.borrow && setup.hires?.length ? (
          <Field need="optional">
            <FieldLabel htmlFor={`${form}-lend`}>{t("gym.bring.lendFrom")}</FieldLabel>
            <Select
              value={draft.lendId ?? ""}
              onValueChange={(id) => change({ lendId: id || null })}
              none={t("gym.bring.lendAny")}
            >
              <SelectTrigger id={`${form}-lend`} className="max-md:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {setup.hires.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    {h.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        {setup.products?.length ? (
          <Field need="optional">
            <FieldLabel htmlFor={`${form}-buy`}>{t("gym.bring.canBuy")}</FieldLabel>
            <Select
              value={draft.buyId ?? ""}
              onValueChange={(id) => change({ buyId: id || null })}
              none={t("gym.bring.buyNothing")}
            >
              <SelectTrigger id={`${form}-buy`} className="max-md:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {setup.products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {[p.name, p.price === null ? "" : gearPrice(p.price, currency)]
                      .filter(Boolean)
                      .join(" · ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        {draft.borrow || draft.buyId ? (
          <SettingLine says={t("gym.bring.startSays")}>
            <span>{t("gym.bring.start")}</span>
            <SettingChoice
              aria-label={t("gym.bring.start")}
              value={draft.start}
              onValueChange={(next) => change({ start: next as DraftGear["start"] })}
            >
              <SelectItem value="none">{t("gym.bring.startNone")}</SelectItem>
              {draft.borrow ? (
                <SelectItem value="borrow">{t("gym.bring.borrow")}</SelectItem>
              ) : null}
              {draft.buyId ? <SelectItem value="buy">{t("gym.bring.buy")}</SelectItem> : null}
            </SettingChoice>
          </SettingLine>
        ) : null}
        {setup.plans?.length && (draft.borrow || draft.buyId) ? (
          <div className="grid gap-2">
            <FieldTitle>{t("gym.bring.freeWith")}</FieldTitle>
            <Picker
              label={t("gym.bring.freeWith")}
              options={setup.plans.map((p) => ({ value: p.id, label: p.name }))}
              value={draft.freeWith}
              onValueChange={(freeWith) => change({ freeWith })}
            />
          </div>
        ) : null}
        {start.gearId ? (
          <p className="text-muted-foreground text-sm">
            {usedBy.length
              ? t("gym.bring.usedBy", { names: usedBy.map((p) => p.name).join(", ") })
              : t("gym.bring.usedByNone")}
          </p>
        ) : null}
      </Form>
    </ItemSheet>
  );
}
