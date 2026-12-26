// One thing somebody has: since when and when it is due back, giving them longer, and charging for one
// that isn't coming back. One kept for a class is handed out from here, in another size if need be.
import { dateIn, formatDayTime, formatMajor, momentAt } from "@composable-os/client";
import {
  dueWords,
  LOAN,
  type LoanRow,
  type ShopHooks,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

/** 19:00, as a time field holds it. */
const clockOf = (iso: string, zone: string | null) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(zone ? { timeZone: zone } : {}),
  }).format(new Date(iso));

/** Another one of the same, for one kept for a class: they need the next size up. */
function OtherUnit({
  shop,
  loan,
  value,
  onPick,
}: {
  shop: Pick<ShopHooks, "useHireChoices">;
  loan: LoanRow;
  value: string;
  onPick: (unit: string) => void;
}) {
  const id = useId();
  const asked = shop.useHireChoices(loan.personId);
  const hire = asked.data?.hires.find((h) => h.id === loan.hireId);
  const units = hire?.units.filter((u) => u.name !== loan.name || u.size !== loan.size) ?? [];
  if (!units.length) return null;
  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("shop.which")}</FieldLabel>
      <Select
        value={value}
        onValueChange={onPick}
        none={loan.size ? `${loan.name}, ${loan.size}` : loan.name}
      >
        <SelectTrigger id={id} size="touch" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {units.map((u) => (
            <SelectItem key={u.id} value={u.id}>
              {u.size ? `${u.name}, ${u.size}` : u.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function LoanPanel({
  shop,
  loan,
  timezone,
  busy,
  onBack,
  onHandOut,
  onDone,
}: {
  shop: Pick<ShopHooks, "useLonger" | "useChargeNotBack" | "useHireChoices">;
  loan: LoanRow;
  timezone: string | null;
  busy: boolean;
  onBack: () => void;
  onHandOut: (unit?: string) => void;
  onDone: (words: string) => void;
}) {
  const id = useId();
  const longer = shop.useLonger();
  const charge = shop.useChargeNotBack();
  // The currency prices are in comes with what can be lent.
  const currency = shop.useHireChoices(loan.personId).data?.currency ?? null;
  const [day, setDay] = useState(loan.due ? dateIn(loan.due, timezone) : "");
  const [time, setTime] = useState(loan.due ? clockOf(loan.due, timezone) : "");
  const [unit, setUnit] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = busy || longer.isPending || charge.isPending;
  const when = (iso: string) => formatDayTime(iso, { zone: timezone, weekday: "short" });

  if (loan.state === "booked") {
    return (
      <div className="grid gap-5">
        <p className="text-sm">{when(loan.outAt)}</p>
        {loan.shared ? null : <OtherUnit shop={shop} loan={loan} value={unit} onPick={setUnit} />}
        <Button size="touch" disabled={waiting} onClick={() => onHandOut(unit || undefined)}>
          {t("shop.handOut")}
        </Button>
      </div>
    );
  }

  async function keep(event: FormEvent) {
    event.preventDefault();
    const [hour, minute] = time.split(":").map(Number);
    setProblem(null);
    try {
      const { loan: now } = await longer.mutateAsync({
        loanId: loan.id,
        due: momentAt(day, hour ?? 0, minute ?? 0, timezone ?? "UTC"),
      });
      onDone(t("shop.longerSaved", { what: now.name, when: when(now.due ?? "") }));
    } catch (error) {
      setProblem(staffRefusal(error));
    }
  }
  async function chargeThem(amount: number) {
    setProblem(null);
    try {
      await charge.mutateAsync({ object: LOAN, id: loan.id, amount });
      onDone(t("shop.chargedNow", { who: loan.person, amount: formatMajor(amount, currency) }));
    } catch (error) {
      setProblem(staffRefusal(error));
    }
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-1 text-sm">
        <p>{dueWords(loan, timezone)}</p>
        <p className="text-muted-foreground">{t("shop.outSince", { when: when(loan.outAt) })}</p>
        {loan.charged ? (
          <p>{t("shop.charged", { amount: formatMajor(loan.charged, currency) })}</p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Button size="touch" disabled={waiting} onClick={onBack}>
          {t(loan.due ? "shop.itsBack" : "shop.end")}
        </Button>
        {loan.due ? null : <p className="text-muted-foreground text-sm">{t("shop.endSays")}</p>}
      </div>
      {loan.due ? (
        <Form className="grid gap-3" onSubmit={keep}>
          <h3 className="font-medium text-sm">{t("shop.longer")}</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor={`${id}-day`}>{t("shop.dueBack")}</FieldLabel>
              <Input
                id={`${id}-day`}
                type="date"
                className="max-md:h-11"
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-time`}>{t("shop.time")}</FieldLabel>
              <Input
                id={`${id}-time`}
                type="time"
                className="max-md:h-11"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" variant="outline" size="touch" disabled={waiting || !day || !time}>
            {t("shop.save")}
          </Button>
        </Form>
      ) : null}
      {loan.notBack && !loan.charged && currency ? (
        <div className="grid gap-2">
          <h3 className="font-medium text-sm">{t("shop.notBack")}</h3>
          <Button
            variant="outline"
            size="touch"
            disabled={waiting}
            onClick={() => void chargeThem(loan.notBack ?? 0)}
          >
            {t("shop.charge", { amount: formatMajor(loan.notBack, currency) })}
          </Button>
          <p className="text-muted-foreground text-sm">
            {t("shop.chargeSays", { who: loan.person })}
          </p>
        </div>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
