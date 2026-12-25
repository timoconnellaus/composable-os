// Under a class's list: what is handed over at the desk, and who still owes for it (stage 179). The
// host says what each person needs and what it comes to. A coach sees who needs what (`ClassGear`);
// the desk takes the money for it too (`DeskGear`). Named in the owner's drawing (.kim/mockups/gym/community/, "gear") and
// not drawn on the list itself.
import {
  type BookingsHooks,
  formatAmount,
  gearToHandOver,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";

export type GearHooks = Pick<BookingsHooks, "useGearPaid" | "useCurrency">;
type Roster = NonNullable<ReturnType<BookingsHooks["useRoster"]>["data"]>;
type List = NonNullable<ReturnType<BookingsHooks["useClassList"]>["data"]>;
type Listed = Pick<Roster["bookings"][number], "id" | "person" | "state" | "gear">;

function Shown<B extends Listed>({
  bookings,
  line,
  problem,
  beside,
}: {
  bookings: readonly B[];
  line: string | null;
  problem?: string | null;
  /** At the end of a row: the money, at the desk. */
  beside?: (booking: B, name: string) => ReactNode;
}) {
  const people = bookings.flatMap((b) => {
    const needs = gearToHandOver(b.gear);
    return b.state !== "waiting" && needs.length ? [{ booking: b, needs }] : [];
  });
  if (!people.length) return null;
  return (
    <section className="grid gap-2" aria-label={t("gym.bring.gear")}>
      <h2 className="flex flex-wrap gap-x-2 font-medium text-sm">
        {t("gym.bring.gear")}
        {line ? <span className="font-normal text-muted-foreground">{line}</span> : null}
      </h2>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <ul className="divide-y rounded-md border bg-card text-sm">
        {people.map(({ booking, needs }) => {
          const name = booking.person?.name ?? "No name";
          return (
            <li
              key={booking.id}
              className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2"
            >
              <span className="grid">
                {name}
                <span className="text-muted-foreground">{needs.join(" · ")}</span>
              </span>
              {beside?.(booking, name)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Who needs what, for whoever runs the class: no money. */
export function ClassGear({ list }: { list: Roster }) {
  return <Shown bookings={list.bookings} line={list.gearLine} />;
}

/** The same at the desk, with what each owes for it and a press once it is paid. */
export function DeskGear({
  bookings,
  list,
  onChanged,
}: {
  bookings: GearHooks;
  list: List;
  onChanged: () => void;
}) {
  const paid = bookings.useGearPaid();
  const currency = bookings.useCurrency().data?.baseCurrency ?? null;
  const [problem, setProblem] = useState<string | null>(null);
  const mark = async (bookingId: string, now: boolean) => {
    setProblem(null);
    try {
      const done = await paid.mutateAsync({ bookingId, paid: now });
      if (done.result === "refused") setProblem(done.message);
    } catch {
      setProblem(t("gym.bring.notSaved"));
    }
    onChanged();
  };
  return (
    <Shown
      bookings={list.bookings}
      line={list.gearLine}
      problem={problem}
      beside={(b, name) => {
        if (b.gearDue <= 0) return null;
        const label = t("gym.bring.takePaid", { price: formatAmount(b.gearDue, currency) });
        if (!b.gearPaid) {
          return (
            <Button
              type="button"
              variant="outline"
              className="max-md:h-11"
              disabled={paid.isPending}
              aria-label={`${label}: ${name}`}
              onClick={() => void mark(b.id, true)}
            >
              {label}
            </Button>
          );
        }
        return (
          <span className="flex items-center gap-2">
            {t("gym.bring.paidDone")}
            {b.gearPaid === "at_desk" ? (
              <Button
                type="button"
                variant="link"
                className="max-md:h-11"
                disabled={paid.isPending}
                aria-label={`${t("gym.app.undo")}: ${name}`}
                onClick={() => void mark(b.id, false)}
              >
                {t("gym.app.undo")}
              </Button>
            ) : null}
          </span>
        );
      }}
    />
  );
}
