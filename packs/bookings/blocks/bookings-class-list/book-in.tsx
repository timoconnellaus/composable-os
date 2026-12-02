// Book someone in (stage 86 step 2; a day's-work screen, D1 to D5): type a name and see who is on
// file with what they hold beside them ("2 of 2 left this week"), tap them, then tap the class.
// "Someone new" opens the name fields only when it is needed. The booking is made at once and
// said in a toast with Undo (U20); the screen is then ready for the next name (U24).
//
// Staff are not bound by the booking windows or by "booked by staff only"; a class that was
// cancelled or is over, the places, one booking per person per class, what a booking spends and
// whether someone new is already on file are the host's, and this shows its answers. What someone
// holds is the host's read too (each pass or membership and the uses left, never a price).
import { todayIn, viewerTimeZone } from "@composable-os/client";
import type {
  BookForResult,
  BookingsHooks,
  Holding,
  StaffClass,
} from "@composable-os/pack-bookings/client";
import { classPhase, holdingCount } from "@composable-os/pack-bookings/client";
import { useId, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { act } from "../ui-row-action/row-action.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import { WorkFlag, WorkList, WorkRow } from "../ui-work-row/work-row.tsx";
import { ClassRow, startOf, titleOf } from "./class-row.tsx";
import type { Glossary, Words } from "./words.ts";
import { useNow } from "./words.ts";

export type BookInHooks = Pick<
  BookingsHooks,
  "useDay" | "useFindPeople" | "useHolds" | "useBookFor" | "useReturnUse"
>;

type Refused = Extract<BookForResult, { result: "refused" }>;
type Duplicates = NonNullable<Refused["people"]>;

/** What someone holds, in a line: "2 of 2 left this week". Nothing left is what needs a look. */
export function holdsWords(
  t: Words,
  holds: readonly Holding[],
): { words: string; attention: boolean } {
  const count = holdingCount(holds);
  if (count.kind === "none") return { words: t("holds.none"), attention: true };
  const said =
    count.kind === "unlimited"
      ? t("holds.unlimited")
      : t(`holds.${count.kind}`, { left: count.left, uses: count.uses });
  const more = count.more > 0 ? ` · ${t("holds.more", { count: count.more })}` : "";
  return { words: `${said}${more}`, attention: count.kind !== "unlimited" && count.empty };
}

/** What a person holds, read when their row shows. */
function Holds({
  bookings,
  personId,
  t,
}: {
  bookings: Pick<BookInHooks, "useHolds">;
  personId: string;
  t: Words;
}) {
  const basics = bookings.useHolds({ id: personId });
  if (basics.isPending) return <Skeleton className="h-3 w-28" />;
  // A caller the host gives no holdings to still books: the line is left out.
  if (basics.error || !basics.data) return null;
  const { words, attention } = holdsWords(t, basics.data.holds);
  return attention ? <WorkFlag data-holds>{words}</WorkFlag> : <span data-holds>{words}</span>;
}

/** "Jess Tan" typed into the box, as the first and last name of someone new. */
function splitName(text: string): { given: string; family: string } {
  const [given = "", ...rest] = text.trim().split(/\s+/);
  return { given, family: rest.join(" ") };
}

export function BookIn({
  bookings,
  t,
  into,
  onBooked,
}: {
  bookings: BookInHooks;
  t: Words;
  glossary?: Glossary | undefined;
  /** Booking into this class (from its roll): the class is not asked. */
  into?: StaffClass;
  /** Told once someone is booked (a roll's sheet goes back to the roll). */
  onBooked?: () => void;
}) {
  const id = useId();
  const zone = viewerTimeZone();
  const today = todayIn(zone);
  const box = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [fresh, setFresh] = useState<{ given: string; family: string } | null>(null);
  const [date, setDate] = useState(today);
  // Null: the default, which follows what they hold (someone holding nothing paid at the desk).
  const [paidChoice, setPaidChoice] = useState<boolean | null>(null);
  const [duplicates, setDuplicates] = useState<{ klass: StaffClass; people: Duplicates } | null>(
    null,
  );
  const [full, setFull] = useState<StaffClass | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const found = bookings.useFindPeople({ query });
  const holds = bookings.useHolds(person ? { id: person.id } : null);
  const bookFor = bookings.useBookFor();
  const giveBack = bookings.useReturnUse();

  const typed = query.trim();
  const freshName = fresh ? `${fresh.given} ${fresh.family}`.trim() : "";
  const name = person?.name ?? freshName;
  const ready = Boolean(person) || Boolean(fresh?.given.trim());
  const paid =
    paidChoice ??
    (fresh ? true : holds.data ? holdingCount(holds.data.holds).kind === "none" : false);
  const labelOf = (klass: StaffClass) => `${titleOf(t, klass)}, ${startOf(klass)}`;

  function reset() {
    setQuery("");
    setPerson(null);
    setFresh(null);
    setPaidChoice(null);
    setDuplicates(null);
    setFull(null);
    setDate(today);
    requestAnimationFrame(() => box.current?.focus());
  }

  async function submit(
    klass: StaffClass,
    how: { personId?: string; who?: string; confirmNew?: boolean; waitlist?: boolean } = {},
  ) {
    const personId = how.personId ?? person?.id;
    const who = how.who ?? name;
    const words = { name: who, class: labelOf(klass) };
    setStatus(null);
    setFull(null);
    try {
      const done = await bookFor.mutateAsync({
        classId: klass.id,
        ...(personId
          ? { personId }
          : {
              newPerson: {
                givenName: fresh?.given.trim() ?? "",
                ...(fresh?.family.trim() ? { familyName: fresh.family.trim() } : {}),
              },
              confirmNew: how.confirmNew ?? false,
            }),
        // A place on the waitlist is never paid for at the desk: it spends when they are moved in.
        ...(how.waitlist ? { waitlist: true } : { paidAtDesk: paid }),
      });
      if (done.result === "booked") {
        const bookingId = done.bookingId;
        await act({
          id: bookingId,
          onAct: async () => {},
          undo: {
            kind: "reverse",
            run: async () => {
              const out = await giveBack.mutateAsync({
                bookingId,
                reason: t("book.undo.reason"),
              });
              if (out.result !== "excused") throw new Error(out.reason);
            },
          },
          done: t("book.done", words),
          undone: t("book.undone", words),
          undoLabel: t("common.undo"),
          onRefused: () => setStatus(t("book.undoFailed")),
        });
        reset();
        onBooked?.();
        return;
      }
      if (done.result === "waiting") {
        await act({
          id: done.bookingId,
          onAct: async () => {},
          done: t("book.waiting", words),
          undoLabel: t("common.undo"),
        });
        reset();
        onBooked?.();
        return;
      }
      if (done.people?.length) {
        setDuplicates({ klass, people: done.people });
        return;
      }
      if (done.reason === "full" && personId) {
        setFull(klass);
        return;
      }
      setStatus(
        done.reason === "no_use"
          ? t("book.refused.noUse", words)
          : done.reason === "already_booked"
            ? t("book.refused.already", words)
            : done.reason === "not_running"
              ? t("book.refused.notRunning", words)
              : done.reason === "full"
                ? t("book.full", words)
                : done.message,
      );
    } catch {
      setStatus(t("common.failed"));
    }
  }

  const people = found.data?.people ?? [];
  return (
    <section className="grid gap-4" aria-label={t("book.label")} data-testid="book-in">
      {person ? (
        <WorkList className="rounded-xl border">
          <WorkRow
            data-person={person.id}
            title={person.name}
            detail={<Holds bookings={bookings} personId={person.id} t={t} />}
            action={
              <Button variant="ghost" size="sm" className="max-sm:h-11" onClick={reset}>
                {t("book.change")}
              </Button>
            }
          />
        </WorkList>
      ) : fresh ? (
        <div className="grid gap-3 rounded-xl border p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{t("book.new")}</h3>
            <Button variant="ghost" size="sm" className="max-sm:h-11" onClick={reset}>
              {t("book.change")}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-given`}>{t("book.new.given")}</FieldLabel>
              <Input
                id={`${id}-given`}
                autoFocus
                autoComplete="off"
                value={fresh.given}
                onChange={(event) => setFresh({ ...fresh, given: event.target.value })}
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-family`}>{t("book.new.family")}</FieldLabel>
              <Input
                id={`${id}-family`}
                autoComplete="off"
                value={fresh.family}
                onChange={(event) => setFresh({ ...fresh, family: event.target.value })}
              />
            </Field>
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-who`}>{t("book.who")}</FieldLabel>
            <Input
              id={`${id}-who`}
              ref={box}
              autoFocus
              autoComplete="off"
              className="h-11"
              placeholder={t("book.who.placeholder")}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setStatus(null);
              }}
            />
          </Field>
          {typed.length >= 2 ? (
            <WorkList aria-label={t("book.matches")} className="rounded-xl border">
              {found.isPending ? (
                <li className="px-4 py-3" aria-busy="true">
                  <Skeleton className="h-8" />
                </li>
              ) : people.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted-foreground">
                  {t("book.none", { query: typed })}
                </li>
              ) : (
                people.map((match) => (
                  <WorkRow
                    key={match.id}
                    data-person={match.id}
                    title={match.name ?? t("roll.noName")}
                    detail={<Holds bookings={bookings} personId={match.id} t={t} />}
                    onOpen={() => {
                      setPerson({ id: match.id, name: match.name ?? t("roll.noName") });
                      setStatus(null);
                    }}
                  />
                ))
              )}
              <WorkRow
                data-person="new"
                title={t("book.new")}
                detail={t("book.new.help")}
                onOpen={() => setFresh(splitName(typed))}
              />
            </WorkList>
          ) : null}
        </div>
      )}

      {ready ? (
        <>
          {into ? (
            <Button
              className="max-sm:h-11"
              disabled={bookFor.isPending}
              onClick={() => void submit(into)}
            >
              {t("book.into", { name })}
            </Button>
          ) : (
            <ClassPicker
              bookings={bookings}
              t={t}
              name={name}
              date={date}
              today={today}
              zone={zone}
              busy={bookFor.isPending}
              onDate={setDate}
              onPick={(klass) => void submit(klass)}
            />
          )}
          <Field orientation="horizontal" className="min-h-11 items-center">
            <Switch id={`${id}-paid`} checked={paid} onCheckedChange={(on) => setPaidChoice(on)} />
            <FieldContent className="gap-0">
              <FieldLabel htmlFor={`${id}-paid`} className="font-normal">
                {t("book.paid")}
              </FieldLabel>
              <FieldDescription className="text-xs">{t("book.paid.help")}</FieldDescription>
            </FieldContent>
          </Field>
        </>
      ) : null}

      {full ? (
        <div className="grid gap-2 rounded-xl border p-4" role="status">
          <p className="text-sm">{t("book.full", { class: labelOf(full) })}</p>
          <Button
            variant="outline"
            className="justify-self-start max-sm:h-11"
            disabled={bookFor.isPending}
            onClick={() => void submit(full, { waitlist: true })}
          >
            {t("book.joinWaitlist")}
          </Button>
        </div>
      ) : null}

      {duplicates ? (
        <section className="grid gap-2 rounded-xl border p-4" aria-label={t("book.dup.title")}>
          <h3 className="text-sm font-medium">{t("book.dup.title")}</h3>
          <p className="text-sm text-muted-foreground">{t("book.dup.help")}</p>
          <div className="flex flex-wrap gap-2">
            {duplicates.people.map((match) => (
              <Button
                key={match.id}
                variant="outline"
                className="max-sm:h-11"
                disabled={bookFor.isPending}
                onClick={() =>
                  void submit(duplicates.klass, { personId: match.id, who: match.name })
                }
              >
                {t("book.dup.use", { name: match.name })}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="max-sm:h-11"
              disabled={bookFor.isPending}
              onClick={() => void submit(duplicates.klass, { confirmNew: true })}
            >
              {t("book.dup.new")}
            </Button>
          </div>
        </section>
      ) : null}

      {status ? <FieldError role="status">{status}</FieldError> : null}
    </section>
  );
}

/** The classes someone can be booked into on a day: what is on now and what is still to come. */
function ClassPicker({
  bookings,
  t,
  name,
  date,
  today,
  zone,
  busy,
  onDate,
  onPick,
}: {
  bookings: Pick<BookInHooks, "useDay">;
  t: Words;
  name: string;
  date: string;
  today: string;
  zone: string;
  busy: boolean;
  onDate: (date: string) => void;
  onPick: (klass: StaffClass) => void;
}) {
  const id = useId();
  const day = bookings.useDay({ date, timeZone: zone });
  const now = useNow();
  // Only a scheduled class that is not over can be booked; the host refuses the others anyway.
  const open = (day.data?.classes ?? []).filter(
    (klass) => klass.state === "scheduled" && classPhase(klass, now) !== "earlier",
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <h3 className="text-sm font-medium" id={`${id}-pick`}>
          {t("book.pick", { name })}
        </h3>
        <Field className="w-auto gap-1">
          <FieldLabel htmlFor={`${id}-day`} className="sr-only">
            {t("book.day")}
          </FieldLabel>
          <Input
            id={`${id}-day`}
            type="date"
            className="h-9 w-auto max-sm:h-11"
            min={today}
            value={date}
            onChange={(event) => {
              if (event.target.value) onDate(event.target.value);
            }}
          />
        </Field>
      </div>
      {day.isPending ? (
        <Skeleton className="h-28" aria-busy="true" />
      ) : day.error ? (
        <FieldError>{t("list.error")}</FieldError>
      ) : open.length === 0 ? (
        <EmptyState title={t("book.noClasses.title")} description={t("book.noClasses.help")} />
      ) : (
        <WorkList aria-labelledby={`${id}-pick`} className="rounded-xl border" aria-busy={busy}>
          {open.map((klass) => (
            <ClassRow key={klass.id} t={t} klass={klass} onOpen={() => onPick(klass)} />
          ))}
        </WorkList>
      )}
    </div>
  );
}
