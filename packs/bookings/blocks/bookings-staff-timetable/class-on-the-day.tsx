// What the day of a class adds to its card on the week (stage 173): a class with too few people, to
// call off now or run anyway (.kim/mockups/gym/classes, desk.js "week-small"), more people than it
// takes now, and who else gives it. The last is drawn nowhere: a line for each, and a picker as the
// card's own for who takes it.
import { formatClock, formatDay, say } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { XIcon } from "lucide-react";
import { useId, useState } from "react";
import { useSmallAnswer } from "../bookings-today/small-classes.tsx";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

type Klass = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>["classes"][number];

/** Too few people booked: when it is looked at, what happens then, and both answers now. */
export function SmallClassNote({
  bookings,
  klass,
  onChanged,
}: {
  bookings: Pick<BookingsHooks, "useKeepClass" | "useCancelClass">;
  klass: Klass;
  onChanged: () => void;
}) {
  const answer = useSmallAnswer(bookings);
  const [failed, setFailed] = useState(false);
  const { short } = klass.day;
  if (!short) return null;
  const reply = async (done: Promise<unknown>) => {
    setFailed(false);
    try {
      await done;
      onChanged();
    } catch {
      setFailed(true);
    }
  };
  const day = formatDay(short.at, { zone: klass.timeZone, weekday: "short", year: false });
  const time = `${formatClock(short.at, klass.timeZone)}, ${day}`;
  return (
    <div className="flex flex-col gap-2">
      <Alert role="note" variant="warning">
        <AlertDescription className="text-current">
          {t(short.byItself ? "gym.small.cancelItself" : "gym.small.asked", {
            count: short.has,
            needs: short.needs,
            time,
          })}
        </AlertDescription>
      </Alert>
      <Button
        variant="outline"
        className="text-destructive"
        disabled={answer.busy}
        onClick={() => void reply(answer.callOff(klass.id))}
      >
        {t("gym.small.cancelNow")}
      </Button>
      <Button
        variant="outline"
        disabled={answer.busy}
        onClick={() => void reply(answer.keep(klass.id))}
      >
        {t("gym.small.run")}
      </Button>
      {short.has ? <p className="text-sm text-muted-foreground">{t("gym.small.told")}</p> : null}
      {failed ? <FieldError>{t("gym.roll.notDone")}</FieldError> : null}
    </div>
  );
}

/** Who gives a class beside whoever takes it: taken off, or another put on, once or every week. */
export function AlsoOnIt({
  bookings,
  klass,
  people,
  onChanged,
}: {
  bookings: Pick<BookingsHooks, "useClassCoachAdd" | "useClassCoachRemove">;
  klass: Klass;
  /** Who takes classes now. */
  people: readonly { id: string; name: string }[];
  onChanged: () => void;
}) {
  const add = bookings.useClassCoachAdd();
  const remove = bookings.useClassCoachRemove();
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [everyWeek, setEveryWeek] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { also } = klass.day;
  const busy = add.isPending || remove.isPending;
  const free = people.filter(
    (one) => one.id !== klass.staffMemberId && !also.some((a) => a.staffMemberId === one.id),
  );
  const put = async (staffMemberId: string) => {
    setSaid(null);
    setProblem(null);
    const name = people.find((one) => one.id === staffMemberId)?.name ?? "";
    try {
      const out = await add.mutateAsync({ classId: klass.id, staffMemberId, everyWeek });
      if (out.result === "refused") return setProblem(say(out.message));
      setSaid(
        out.skipped
          ? t("gym.staffClass.alsoSkipped", { name, count: out.skipped })
          : t("gym.staffClass.alsoAdded", { name }),
      );
      setAdding(false);
      onChanged();
    } catch {
      setProblem(t("gym.roll.notDone"));
    }
  };
  const takeOff = async (one: string, all: boolean) => {
    setSaid(null);
    setProblem(null);
    try {
      await remove.mutateAsync({ id: one, everyWeek: all });
      onChanged();
    } catch {
      setProblem(t("gym.roll.notDone"));
    }
  };
  if (!free.length && !also.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {also.length ? <span className="text-sm font-medium">{t("gym.staffClass.also")}</span> : null}
      {also.map((one) => {
        const name = one.name ?? "No name";
        const off = (
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-muted-foreground"
            disabled={busy}
            aria-label={t("gym.staffClass.alsoTakeOff", { name })}
            {...(one.everyWeek ? {} : { onClick: () => void takeOff(one.id, false) })}
          >
            <XIcon />
          </Button>
        );
        return (
          <div key={one.id} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1">
              {name}
              {one.everyWeek ? (
                <span className="text-muted-foreground">
                  {" "}
                  · {t("gym.staffClass.alsoEveryWeek")}
                </span>
              ) : null}
            </span>
            {one.everyWeek ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>{off}</DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void takeOff(one.id, false)}>
                    {t("gym.staffClass.alsoTakeOffOne")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void takeOff(one.id, true)}>
                    {t("gym.staffClass.alsoTakeOffAll")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              off
            )}
          </div>
        );
      })}
      {adding ? (
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor={`${id}-also`}>{t("gym.staffClass.alsoAdd")}</FieldLabel>
          {klass.weekly ? (
            <span className="flex items-center gap-2">
              <Checkbox
                id={`${id}-weekly`}
                checked={everyWeek}
                onCheckedChange={(on) => setEveryWeek(on === true)}
              />
              <FieldLabel htmlFor={`${id}-weekly`} className="font-normal">
                {t("gym.staffClass.alsoEveryWeek")}
              </FieldLabel>
            </span>
          ) : null}
          <Select value="" disabled={busy} onValueChange={(next) => void put(next)}>
            <SelectTrigger id={`${id}-also`} className="w-full">
              <SelectValue placeholder={t("gym.staffClass.alsoPick")} />
            </SelectTrigger>
            <SelectContent>
              {free.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  {one.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : free.length ? (
        <Button
          variant="ghost"
          size="sm"
          className="w-fit px-0 text-primary-ink"
          onClick={() => setAdding(true)}
        >
          + {t("gym.staffClass.alsoAdd")}
        </Button>
      ) : null}
      {said ? (
        <p role="status" className="text-sm text-muted-foreground">
          {said}
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
