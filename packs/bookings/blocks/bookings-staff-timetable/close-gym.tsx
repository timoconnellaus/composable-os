// Closing the gym for a day or more, on the calendar (stage 102): the first and last day and an
// optional reason; when classes with people booked would be cancelled the page says how many
// before anything changes. A closed day pressed says its dates and opens the gym again. What is
// cancelled and who is told are the host's (closeGym, openGym).
import { formatDay, say } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

/** The choice of every location. */
const EVERYWHERE = "all";

export type CloseHooks = Pick<BookingsHooks, "useCloseGym" | "useOpenGym">;

type Day = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>;
export type Closed = NonNullable<Day["closed"]>;

/** "Fri 19 Apr" for one day, "Fri 19 Apr to Mon 22 Apr" for more. */
export function closedLine(from: string, until: string): string {
  const day = (date: string) => formatDay(date, { weekday: "short", year: false });
  return from === until ? day(from) : `${day(from)} to ${day(until)}`;
}

/** A special day whose classes still run: "Fri 26 Mar, Good Friday: nobody on. Classes are still on." */
export function stillOnLine(day: {
  date: string;
  name: string;
  shut: boolean;
  staffed: boolean;
}): string {
  const how = day.shut ? "closed" : day.staffed ? "special hours" : "nobody on";
  return `${formatDay(day.date, { weekday: "short", year: false })}, ${day.name}: ${how}. Classes are still on.`;
}

/** One location of several closed, over the calendar of them all: "Thu 14 Jan: Mill Street is closed." */
export function partlyLine(date: string, names: readonly string[]): string {
  const on = formatDay(date, { weekday: "short", year: false });
  const all = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return `${on}: ${all} ${names.length > 1 ? "are" : "is"} closed.`;
}

/** "2 bookings in 1 class are cancelled. Everyone booked is emailed." */
export function cancelledLine(cancelled: { classes: number; bookings: number }): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const verb = cancelled.bookings === 1 ? "is" : "are";
  return `${n(cancelled.bookings, "booking", "bookings")} in ${n(cancelled.classes, "class", "classes")} ${verb} cancelled. Everyone booked is emailed.`;
}

/** A field under its label; the Field marks an optional one and checks a required one. */
function Labelled({
  id,
  label,
  children,
  ...needed
}: {
  id: string;
  label: string;
  children: ReactNode;
} & ({ need: "required"; missing: string } | { need: "optional"; missing?: undefined })) {
  return (
    <Field className="grid gap-1.5" {...needed}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
    </Field>
  );
}

export function CloseGym({
  bookings,
  today,
  date,
  closed,
  locations = [],
  location = null,
  onDone,
  onClose,
}: {
  bookings: CloseHooks;
  today: string;
  /** The day it starts from: the day in sight. */
  date: string;
  /** The closure the day is in, when it is closed already. */
  closed?: Closed | null;
  /** Where it can close; empty with one location. */
  locations?: readonly { id: string; name: string }[];
  /** The location in sight, which it starts from; null: every one. */
  location?: string | null;
  /** The gym was closed or opened: what to say, and the week is read again. */
  onDone: (said: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const close = bookings.useCloseGym();
  const open = bookings.useOpenGym();
  const [from, setFrom] = useState(date < today ? today : date);
  const [until, setUntil] = useState(date < today ? today : date);
  const [reason, setReason] = useState("");
  const [where, setWhere] = useState(location ?? EVERYWHERE);
  // What the people booked read: never the reason above it, which is for staff (stage 154).
  const [membersReason, setMembersReason] = useState("");
  const [ask, setAsk] = useState<{
    classes: number;
    cancelled: { classes: number; bookings: number };
  } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = close.isPending || open.isPending;
  // A day left empty is said at its field; this is the days the wrong way round.
  const wrong = from && until && until < from ? "Until is before From" : null;
  const send = async (confirm?: number) => {
    setProblem(null);
    if (!from || !until) return;
    if (wrong) return setProblem(wrong);
    try {
      const out = await close.mutateAsync({
        from,
        until,
        today,
        ...(where === EVERYWHERE ? {} : { locations: [where] }),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(membersReason.trim() ? { membersReason: membersReason.trim() } : {}),
        ...(confirm ? { confirm } : {}),
      });
      if (out.result === "confirm") return setAsk(out);
      if (out.result === "refused") {
        setAsk(null);
        return setProblem(out.reason === "past" ? "Choose today or later" : "Until is before From");
      }
      onDone(`Closed ${closedLine(from, until)}`);
    } catch (error) {
      setAsk(null);
      setProblem(
        error instanceof Error && error.message ? error.message : "That did not work. Try again.",
      );
    }
  };
  const reopen = async () => {
    if (!closed) return;
    setProblem(null);
    try {
      await open.mutateAsync({ closureId: closed.id });
      onDone(`Open ${closedLine(closed.from, closed.until)}`);
    } catch {
      setProblem("That did not work. Try again.");
    }
  };
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent>
        {closed ? (
          <>
            <DialogHeader>
              <DialogTitle>{closed.reason || "Closed"}</DialogTitle>
              <DialogDescription>{`Closed ${closedLine(closed.from, closed.until)}`}</DialogDescription>
            </DialogHeader>
            {problem ? <FieldError>{problem}</FieldError> : null}
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Keep closed
              </Button>
              <Button disabled={busy} onClick={() => void reopen()}>
                Open again
              </Button>
            </DialogFooter>
          </>
        ) : ask ? (
          <>
            <DialogHeader>
              <DialogTitle>{`Close ${closedLine(from, until)}?`}</DialogTitle>
              <DialogDescription>{cancelledLine(ask.cancelled)}</DialogDescription>
            </DialogHeader>
            {problem ? <FieldError>{problem}</FieldError> : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setAsk(null)}>
                Keep open
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => void send(ask.classes)}>
                {say("Close the {term:business}")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <Form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <DialogHeader>
              <DialogTitle>{say("Close the {term:business}")}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4">
              <div className="grid grid-cols-2 gap-3">
                <Labelled
                  id={`${id}-from`}
                  label="From"
                  need="required"
                  missing="Choose the first day"
                >
                  <Input
                    id={`${id}-from`}
                    type="date"
                    min={today}
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      if (until < e.target.value) setUntil(e.target.value);
                    }}
                  />
                </Labelled>
                <Labelled
                  id={`${id}-until`}
                  label="Until"
                  need="required"
                  missing="Choose the last day"
                >
                  <Input
                    id={`${id}-until`}
                    type="date"
                    min={from || today}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                </Labelled>
              </div>
              {locations.length ? (
                <Field className="grid gap-1.5">
                  <FieldLabel htmlFor={`${id}-where`}>Location</FieldLabel>
                  <Select value={where} onValueChange={setWhere}>
                    <SelectTrigger id={`${id}-where`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={EVERYWHERE}>Every location</SelectItem>
                      {locations.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <Labelled id={`${id}-reason`} label={t("gym.class.reason")} need="optional">
                <Input
                  id={`${id}-reason`}
                  maxLength={120}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Labelled>
              <Labelled id={`${id}-members`} label={t("gym.class.membersReason")} need="optional">
                <Input
                  id={`${id}-members`}
                  maxLength={200}
                  value={membersReason}
                  onChange={(e) => setMembersReason(e.target.value)}
                />
              </Labelled>
              {problem ? <FieldError>{problem}</FieldError> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {say("Close the {term:business}")}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
