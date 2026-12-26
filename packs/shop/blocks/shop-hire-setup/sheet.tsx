// One thing people can hire: how many or which numbers, how long it is lent for, what it costs, and
// what staff may charge when it isn't brought back. A person sets these, never the assistant.
import {
  type HireRow,
  type HireSetup,
  type ShopHooks,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
  Form,
} from "../ui-field/field.tsx";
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
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { type DraftProblem, draftOf, type HireDraft, nextNames, savedOf } from "./draft.ts";

const LENGTHS = ["visit", "hours", "days", "weeks"] as const;
const PROBLEM: Record<DraftProblem, string> = {
  name: "shop.nameMissing",
  price: "shop.badPrice",
  needPrice: "shop.needPrice",
  count: "shop.countMissing",
};

type Place = { id: string; name: string };

function Price({
  id,
  label,
  says,
  value,
  onChange,
}: {
  id: string;
  label: string;
  says?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field need="optional">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        className="w-32 max-md:h-11"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {says ? <FieldDescription>{says}</FieldDescription> : null}
    </Field>
  );
}

function Counts({
  id,
  places,
  counts,
  onChange,
}: {
  id: string;
  places: Place[];
  counts: HireDraft["counts"];
  onChange: (counts: HireDraft["counts"]) => void;
}) {
  const several = places.length > 1;
  // Kept for any location, from before there were several.
  const anywhere = !several || Boolean(counts[""]);
  const rows = [
    ...(anywhere
      ? [
          {
            id: "",
            label: several ? t("shop.countAt", { place: t("shop.somewhere") }) : t("shop.howMany"),
          },
        ]
      : []),
    ...(several
      ? places.map((p) => ({ id: p.id, label: t("shop.countAt", { place: p.name }) }))
      : []),
  ];
  return rows.map((row) => (
    <Field key={row.id}>
      <FieldLabel htmlFor={`${id}-count-${row.id}`}>{row.label}</FieldLabel>
      <Input
        id={`${id}-count-${row.id}`}
        className="w-32 max-md:h-11"
        inputMode="numeric"
        value={counts[row.id] ?? ""}
        onChange={(e) => onChange({ ...counts, [row.id]: e.target.value })}
      />
    </Field>
  ));
}

function Numbers({
  name,
  places,
  units,
  onChange,
}: {
  name: string;
  places: Place[];
  units: HireDraft["units"];
  onChange: (units: HireDraft["units"]) => void;
}) {
  const several = places.length > 1;
  const edit = (key: string, values: Partial<HireDraft["units"][number]>) =>
    onChange(units.map((u) => (u.key === key ? { ...u, ...values } : u)));
  const add = (count: number) =>
    onChange([
      ...units,
      ...nextNames(units, name, count).map((next) => ({
        key: crypto.randomUUID(),
        name: next,
        size: "",
        location: units.at(-1)?.location ?? (several ? (places[0]?.id ?? "") : ""),
      })),
    ]);
  return (
    <div className="grid gap-2">
      <FieldTitle>{t("shop.numbers")}</FieldTitle>
      {units.length ? (
        <ul className="grid gap-3">
          {units.map((unit, at) => (
            <li key={unit.key} className="flex flex-wrap items-center gap-2">
              <Input
                aria-label={t("shop.numberName", { n: at + 1 })}
                className="min-w-0 flex-[2] basis-28 max-md:h-11"
                maxLength={80}
                value={unit.name}
                onChange={(e) => edit(unit.key, { name: e.target.value })}
              />
              <Input
                aria-label={t("shop.sizeOf", { name: unit.name })}
                placeholder={t("shop.sizeHint")}
                className="min-w-0 flex-1 basis-20 max-md:h-11"
                maxLength={40}
                value={unit.size}
                onChange={(e) => edit(unit.key, { size: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-touch"
                aria-label={t("shop.removeOf", { name: unit.name })}
                onClick={() => onChange(units.filter((u) => u.key !== unit.key))}
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
              {several ? (
                <Select
                  value={unit.location}
                  onValueChange={(location) => edit(unit.key, { location })}
                  none={t("shop.somewhere")}
                >
                  <SelectTrigger
                    size="touch"
                    className="w-full"
                    aria-label={t("shop.locationOf", { name: unit.name })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {places.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="touch" onClick={() => add(1)}>
          {t("shop.addOne")}
        </Button>
        <Button type="button" variant="outline" size="touch" onClick={() => add(10)}>
          {t("shop.addTen")}
        </Button>
      </div>
    </div>
  );
}

export function HireSheet({
  shop,
  hire,
  kind,
  plans,
  currency,
  places,
  busy,
  onClose,
  onRetire,
  onSaved,
}: {
  shop: Pick<ShopHooks, "useSaveHire">;
  hire: HireRow | null;
  kind: HireRow["kind"];
  plans: NonNullable<HireSetup["plans"]>;
  currency: string | null;
  places: Place[];
  busy: boolean;
  onClose: () => void;
  onRetire: (hire: HireRow) => void;
  onSaved: (words: string) => void;
}) {
  const form = useId();
  const save = shop.useSaveHire();
  const [draft, setDraft] = useState(() => draftOf(hire, kind));
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = busy || save.isPending;
  const change = (values: Partial<HireDraft>) => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...values }));
  };
  const money = { currency: currency ?? "" };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (waiting) return;
    const input = savedOf(draft, { id: hire?.id, kind, places });
    if (typeof input === "string") {
      setProblem(t(PROBLEM[input]));
      return;
    }
    try {
      const saved = await save.mutateAsync(input);
      onSaved(hire ? t("shop.saved") : t("shop.added", { name: saved.hire.name }));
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
      title={hire?.name ?? t(kind === "locker" ? "shop.newLockers" : "shop.newGear")}
      footer={
        <>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <Button type="submit" form={form} size="touch" disabled={waiting}>
            {t("shop.save")}
          </Button>
          {hire ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={waiting}
              onClick={() => onRetire(hire)}
            >
              {t("shop.retire")}
            </Button>
          ) : null}
        </>
      }
    >
      <Form id={form} className="grid gap-5" onSubmit={submit}>
        <Field need="required" missing={t("shop.nameMissing")}>
          <FieldLabel htmlFor={`${form}-name`}>{t("shop.name")}</FieldLabel>
          <Input
            id={`${form}-name`}
            className="max-md:h-11"
            maxLength={80}
            value={draft.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </Field>
        <Field need="optional">
          <FieldLabel htmlFor={`${form}-about`}>{t("shop.about")}</FieldLabel>
          <Textarea
            id={`${form}-about`}
            rows={2}
            maxLength={2000}
            value={draft.description}
            onChange={(e) => change({ description: e.target.value })}
          />
        </Field>
        <div className="grid gap-2">
          <FieldTitle>{t("shop.keepTrack")}</FieldTitle>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label={t("shop.keepTrack")}
            value={draft.numbered ? "numbers" : "count"}
            onValueChange={(next: string) => next && change({ numbered: next === "numbers" })}
          >
            <ToggleGroupItem className="max-md:h-11" value="count">
              {t("shop.asCount")}
            </ToggleGroupItem>
            <ToggleGroupItem className="max-md:h-11" value="numbers">
              {t("shop.asNumbers")}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        {draft.numbered ? (
          <Numbers
            name={draft.name || t(kind === "locker" ? "shop.aLocker" : "shop.aSet")}
            places={places}
            units={draft.units}
            onChange={(units) => change({ units })}
          />
        ) : (
          <Counts
            id={form}
            places={places}
            counts={draft.counts}
            onChange={(counts) => change({ counts })}
          />
        )}
        <Field>
          <FieldLabel htmlFor={`${form}-for`}>{t("shop.for")}</FieldLabel>
          <div className="flex gap-2">
            {draft.lengthUnit === "visit" ? null : (
              <Input
                aria-label={t("shop.howLong")}
                className="w-20 max-md:h-11"
                inputMode="numeric"
                value={draft.length}
                onChange={(e) => change({ length: e.target.value })}
              />
            )}
            <Select
              value={draft.lengthUnit}
              onValueChange={(next) => change({ lengthUnit: next as HireDraft["lengthUnit"] })}
            >
              <SelectTrigger id={`${form}-for`} size="touch" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LENGTHS.map((unit) => (
                  <SelectItem key={unit} value={unit}>
                    {t(`shop.unit.${unit}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Field>
        <Price
          id={`${form}-price`}
          label={t("shop.price", money)}
          {...(kind === "gear" ? { says: t("shop.priceEmpty") } : {})}
          value={draft.price}
          onChange={(price) => change({ price })}
        />
        <Price
          id={`${form}-week`}
          label={t("shop.weekPrice", money)}
          value={draft.weekPrice}
          onChange={(weekPrice) => change({ weekPrice })}
        />
        <Price
          id={`${form}-month`}
          label={t("shop.monthPrice", money)}
          says={t("shop.keptEmpty")}
          value={draft.monthPrice}
          onChange={(monthPrice) => change({ monthPrice })}
        />
        {plans.length ? (
          <Price
            id={`${form}-member`}
            label={t("shop.memberPrice", money)}
            value={draft.memberPrice}
            onChange={(memberPrice) => change({ memberPrice })}
          />
        ) : null}
        {plans.length && draft.memberPrice.trim() ? (
          <div className="grid gap-2">
            <FieldTitle>{t("shop.memberPlans")}</FieldTitle>
            <Picker
              label={t("shop.memberPlans")}
              options={plans.map((p) => ({ value: p.id, label: p.name }))}
              value={draft.memberPlans}
              onValueChange={(memberPlans) => change({ memberPlans })}
            />
            <FieldDescription>{t("shop.memberPlansSays")}</FieldDescription>
          </div>
        ) : null}
        <Price
          id={`${form}-notback`}
          label={t("shop.notBackPrice", money)}
          says={t("shop.notBackSays")}
          value={draft.notBack}
          onChange={(notBack) => change({ notBack })}
        />
        <SettingSentence
          control="switch"
          before={t("shop.openSwitch")}
          hasAfter={false}
          switchProps={{
            checked: draft.open,
            onCheckedChange: (open: boolean) => change({ open }),
          }}
        />
      </Form>
    </ItemSheet>
  );
}
