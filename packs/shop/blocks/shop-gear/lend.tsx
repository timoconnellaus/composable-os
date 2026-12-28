// Lending something at the desk: who to, what is free, which one and how it is paid for. The host
// says what is free, what it costs them and when it is due back.

import { formatMajor } from "@composable-os/client";
import {
  atSeveralPlaces,
  type HireEach,
  type LoanRow,
  numberedUnits,
  type ShopHooks,
  staffRefusal,
  unitWords,
  wayLine,
  wayWords,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { useId, useState } from "react";
import { PersonPick, type PickedPerson } from "../shop-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export function LendPanel({
  shop,
  location,
  timezone,
  onSetUp,
  onLent,
}: {
  shop: Pick<ShopHooks, "useHireChoices" | "useFindPeople" | "useLend">;
  location: string | null;
  timezone: string | null;
  onSetUp?: () => void;
  onLent: (loan: LoanRow) => void;
}) {
  const id = useId();
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const [hireId, setHireId] = useState("");
  const [unit, setUnit] = useState("");
  const [each, setEach] = useState<HireEach | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const asked = shop.useHireChoices(person?.id ?? null, location ?? undefined);
  const lend = shop.useLend();
  const hires = asked.data?.hires ?? [];
  const hire = hires.find((h) => h.id === hireId) ?? null;
  const way = hire?.ways.find((w) => w.each === each) ?? hire?.ways[0] ?? null;
  // Several alike in one place have nothing to choose between. In several places, any that is free
  // could be at the other one, so one is always named.
  const several = hire ? atSeveralPlaces(hire) : false;
  const picked = unit || (several ? (hire?.units[0]?.id ?? "") : "");
  const toPick = hire && (several || numberedUnits(hire)) ? hire.units : [];

  async function submit() {
    if (!person || !hire || !way) return;
    setProblem(null);
    try {
      const { loan } = await lend.mutateAsync({
        hire: hire.id,
        personId: person.id,
        each: way.each,
        ...(picked ? { unit: picked } : {}),
        ...(location ? { location } : {}),
      });
      onLent(loan);
    } catch (error) {
      setProblem(staffRefusal(error));
      await asked.refetch?.();
    }
  }

  return (
    <div className="grid gap-5">
      <PersonPick
        shop={shop}
        label={t("shop.who")}
        person={person}
        onPick={(next) => {
          setPerson(next);
          setProblem(null);
        }}
      />
      {person && asked.isPending ? (
        <PageSkeleton inPage shape="list" label="what they can hire" />
      ) : null}
      {asked.error ? <FieldError>{t("shop.notLoaded")}</FieldError> : null}
      {person && asked.data && !hires.length ? (
        <EmptyState
          title={t("shop.nothingToLend")}
          description={t("shop.nothingToLendHow")}
          action={
            onSetUp ? (
              <Button variant="outline" size="touch" onClick={onSetUp}>
                {t("shop.setUp")}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {person && hires.length ? (
        <Field>
          <FieldLabel htmlFor={`${id}-what`}>{t("shop.what")}</FieldLabel>
          <Select
            value={hireId}
            onValueChange={(next) => {
              setHireId(next);
              setUnit("");
              setEach(null);
              setProblem(null);
            }}
          >
            <SelectTrigger id={`${id}-what`} size="touch" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {hires.map((h) => (
                <SelectItem key={h.id} value={h.id} disabled={!h.left}>
                  {`${h.name} · ${t("shop.left", { count: h.left })}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {toPick.length ? (
        <Field>
          <FieldLabel htmlFor={`${id}-unit`}>{t("shop.which")}</FieldLabel>
          <Select
            value={picked}
            onValueChange={setUnit}
            {...(several ? {} : { none: t("shop.anyFree") })}
          >
            <SelectTrigger id={`${id}-unit`} size="touch" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {toPick.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {unitWords(u)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {hire && way ? (
        <div className="grid gap-2">
          <span id={`${id}-pay`} className="font-medium text-sm">
            {t("shop.howPaid")}
          </span>
          {hire.ways.length > 1 ? (
            <RadioGroup
              aria-labelledby={`${id}-pay`}
              value={way.each}
              onValueChange={(next: string) => setEach(next as HireEach)}
            >
              {hire.ways.map((w) => (
                <OptionCard
                  key={w.each}
                  value={w.each}
                  kind={w.each === way.each ? "chosen" : "open"}
                  title={
                    w.price ? formatMajor(w.price, asked.data?.currency ?? null) : t("shop.free")
                  }
                  line={wayLine(w, hire.dueBack, timezone)}
                />
              ))}
            </RadioGroup>
          ) : (
            <p className="text-sm">
              {wayWords(way, hire.dueBack, asked.data?.currency ?? null, timezone)}
            </p>
          )}
          {way.price ? <p className="text-muted-foreground text-sm">{t("shop.goesOn")}</p> : null}
        </div>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {hire ? (
        <Button size="touch" disabled={lend.isPending || !hire.left} onClick={() => void submit()}>
          {t("shop.lendThis")}
        </Button>
      ) : null}
    </div>
  );
}
