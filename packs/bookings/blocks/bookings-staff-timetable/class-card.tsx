// The small card beside a class pressed on the desk's week (the owner, 2026-12-17): what is changed
// most, who coaches that date, without leaving the week. "Open class" opens the rest of it, who is
// booked and cancelling it, in the panel beside the week.
import { say } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import {
  bookedLabel,
  cancelledWords,
  classTime,
  coachOf,
  onlineWords,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { XIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "../ui-popover/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { dockedPageOf } from "../ui-side-dock/side-dock.tsx";
import { cn } from "../ui-utils/utils.ts";
import { AlsoOnIt, SmallClassNote } from "./class-on-the-day.tsx";

type Klass = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>["classes"][number];
export type CardHooks = Pick<BookingsHooks, "useCoaches" | "useChangeClass"> &
  Partial<
    Pick<
      BookingsHooks,
      "useKeepClass" | "useCancelClass" | "useClassCoachAdd" | "useClassCoachRemove"
    >
  >;

const NOBODY = "nobody";

export function ClassCard({
  bookings,
  klass,
  at,
  onOpen,
  onEdit,
  onChanged,
  onClose,
}: {
  bookings: CardHooks;
  klass: Klass;
  /** The class's chip, which the card sits beside. */
  at: HTMLElement;
  onOpen: () => void;
  /** Opens what is different about this one: its note, labels and link. */
  onEdit?: (() => void) | undefined;
  onChanged: () => void;
  onClose: () => void;
}) {
  const coaches = bookings.useCoaches();
  const change = bookings.useChangeClass();
  const [coach, setCoach] = useState(klass.staffMemberId ?? NOBODY);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const name = klass.title ?? klass.classType?.name ?? "Class";
  const people = (coaches.data?.items ?? []).map((c) => ({
    id: c.id,
    name: typeof c.values.name === "string" ? c.values.name : "No name",
  }));
  // Whoever has it now is offered too, also when they take no more classes.
  if (klass.staffMemberId && !people.some((p) => p.id === klass.staffMemberId))
    people.unshift({ id: klass.staffMemberId, name: klass.staffMember ?? "No name" });
  const choose = async (next: string) => {
    const was = coach;
    setCoach(next);
    setProblem(null);
    try {
      await change.mutateAsync({
        object: "bookings.class",
        id: klass.id,
        values: { staffMember: next === NOBODY ? null : next },
      });
      onChanged();
    } catch (error) {
      setCoach(was);
      setProblem(
        error instanceof Error && error.message
          ? error.message
          : say("The {term:staffmember} was not changed. Try again."),
      );
    }
  };
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={{ current: at }} />
      <PopoverContent
        aria-label={name}
        side="right"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        collisionBoundary={dockedPageOf(at)}
        className="flex w-80 flex-col gap-3"
      >
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-semibold">{name}</span>
            <span className="text-sm text-muted-foreground">
              {[classTime(klass), klass.stream?.name, klass.room].filter(Boolean).join(" · ")}
            </span>
            <span className="text-sm text-muted-foreground">
              {klass.state === "cancelled"
                ? cancelledWords({ cancelledReason: klass.membersReason })
                : bookedLabel(klass)}
            </span>
            {klass.day.over > 0 && klass.day.limit !== null ? (
              <span className="text-sm font-medium text-warning-foreground">
                {t("gym.staffClass.overLine", { count: klass.day.over, limit: klass.day.limit })}
              </span>
            ) : null}
            {klass.day.unstaffed && klass.state === "scheduled" ? (
              <span className="text-sm font-medium text-warning-foreground">
                {t("gym.staffClass.nobodyYet")}
              </span>
            ) : null}
            {klass.standsInFor || klass.online.mode !== "in_person" ? (
              <span className="text-sm text-muted-foreground">
                {[
                  klass.standsInFor ? coachOf(klass) : "",
                  klass.online.mode === "in_person" ? "" : onlineWords(klass.online.mode),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="-mt-1 -mr-1 shrink-0 text-muted-foreground"
            aria-label="Close"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </div>
        {klass.state === "scheduled" && bookings.useKeepClass && bookings.useCancelClass ? (
          <SmallClassNote
            bookings={{
              useKeepClass: bookings.useKeepClass,
              useCancelClass: bookings.useCancelClass,
            }}
            klass={klass}
            onChanged={onChanged}
          />
        ) : null}
        {klass.state === "scheduled" ? (
          <Field className="grid gap-1.5">
            <FieldLabel htmlFor={id}>{t("gym.bookings.coach")}</FieldLabel>
            <Select
              value={coach}
              disabled={change.isPending || coaches.isPending}
              onValueChange={(next) => void choose(next)}
            >
              <SelectTrigger
                id={id}
                className={cn("w-full", coach === NOBODY && "font-medium text-warning-foreground")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {people.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
                <SelectItem value={NOBODY}>{say("No {term:staffmember}")}</SelectItem>
              </SelectContent>
            </Select>
            {problem ? <FieldError>{problem}</FieldError> : null}
          </Field>
        ) : null}
        {onEdit &&
        klass.state === "scheduled" &&
        bookings.useClassCoachAdd &&
        bookings.useClassCoachRemove ? (
          <AlsoOnIt
            bookings={{
              useClassCoachAdd: bookings.useClassCoachAdd,
              useClassCoachRemove: bookings.useClassCoachRemove,
            }}
            klass={klass}
            people={people}
            onChanged={onChanged}
          />
        ) : null}
        <div className="flex gap-2">
          <Button onClick={onOpen}>Open class</Button>
          {onEdit && klass.state === "scheduled" ? (
            <Button variant="outline" onClick={onEdit}>
              {t("gym.setup.edit")}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
