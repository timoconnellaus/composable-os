// One to ones on a business's website, for a signed-in member: what can be booked, then their own
// coming up. The same steps, words and answers as the phone app's. A page the site links to, and a
// section of My account for whoever has booked something.
import { locationOn, locationsToPick } from "@composable-os/client";
import type { BookingsHooks, CoachingHooks, MyOneToOne } from "@composable-os/pack-bookings/client";
import {
  bookedWith,
  lengthsAndPrice,
  minutesWith,
  oneToOneTime,
  useCoaching,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import {
  BookOneToOne,
  type BookOneToOneHooks,
  type OneToOneAgreements,
} from "./book-one-to-one.tsx";
import { Standing } from "./coaching.tsx";
import { MyOneToOnePage } from "./my-one-to-one.tsx";

export interface OneToOnesProps {
  bookings: BookOneToOneHooks &
    Pick<
      BookingsHooks,
      | "useLocations"
      | "useOneToOnes"
      | "useMyOneToOnes"
      | "useCancelOneToOne"
      | "useMoveOneToOne"
      | "useCoachList"
    > &
    CoachingHooks;
  /** For what must be agreed to before booking (a waiver): asked on the way. */
  agreements?: OneToOneAgreements;
  /** A picture of the business's media library, at a width. Without it there is none. */
  mediaUrl?: (id: string, width: number) => string;
  /** The address of a coach's own page (the CoachList block); undefined for one who has none. */
  coachHref?: (id: string) => string | undefined;
}

/** What is open over the list: booking one, or one already booked. */
type Opened = { book: string } | { mine: string };

export function OneToOnes({ bookings, agreements, mediaUrl, coachHref }: OneToOnesProps) {
  // Which location's: the one picked, else the member's home. Nothing with one location.
  const places = bookings.useLocations();
  const [picked, setPicked] = useState<string | null>(null);
  const locations = locationsToPick(places.data?.items);
  const location = locationOn(places.data?.items, picked, places.data?.home);
  const placeId = useId();
  const offered = bookings.useOneToOnes(location);
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  // Theirs and their children's in one list: a parent has one place to look.
  const mine = bookings.useMyOneToOnes({ everyone: true });
  const cancel = bookings.useCancelOneToOne();
  const coaching = useCoaching({ useState }, bookings);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [notice, setNotice] = useState<{ message: string; undo?: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const reload = () => void mine.refetch?.();
  const say = (message: string, undo?: string) => {
    setOpened(null);
    setProblem(null);
    setNotice(undo ? { message, undo } : { message });
    reload();
  };

  /** Takes back one just booked. One that would cost something opens, and says what. */
  async function undo(appointmentId: string) {
    setNotice(null);
    try {
      const answer = await cancel.mutateAsync({ appointmentId, confirm: true, expect: "free" });
      if (answer.result !== "refused") reload();
      else if (answer.reason === "late_now") setOpened({ mine: appointmentId });
      else setProblem(answer.message);
    } catch {
      setProblem(t("gym.oneToOne.offline"));
    }
  }

  const services = offered.data?.services ?? [];
  const currency = offered.data?.currency ?? null;
  const theirs = mine.data?.oneToOnes ?? [];
  const nameOf = (one: MyOneToOne) =>
    people.find((p) => p.personId === one.personId && !p.self)?.name ?? null;

  const service = opened && "book" in opened && services.find((s) => s.id === opened.book);
  if (service) {
    return (
      <BookOneToOne
        key={`${service.id} ${location}`}
        bookings={bookings}
        location={location}
        agreements={agreements}
        service={service}
        currency={currency}
        mediaUrl={mediaUrl}
        coachHref={coachHref}
        onBack={() => setOpened(null)}
        onBooked={(made, forName) => say(bookedWith(made, forName), made.appointmentId)}
      />
    );
  }
  const one = opened && "mine" in opened && theirs.find((o) => o.id === opened.mine);
  if (one) {
    return (
      <MyOneToOnePage
        key={one.id}
        bookings={bookings}
        one={one}
        forName={nameOf(one)}
        currency={mine.data?.currency ?? currency}
        coaching={coaching}
        onBack={() => setOpened(null)}
        onChanged={(said) => say(said)}
        onStale={reload}
      />
    );
  }

  const open = (next: Opened) => {
    setNotice(null);
    setProblem(null);
    setOpened(next);
  };
  const undoes = notice?.undo;
  return (
    <section className="grid max-w-xl gap-6" aria-label={t("gym.oneToOne.title")}>
      {problem ? <FieldError>{problem}</FieldError> : null}
      {notice ? (
        <div
          role="status"
          className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-4 py-1"
        >
          {notice.message}
          {undoes ? (
            <Button type="button" variant="link" size="touch" onClick={() => void undo(undoes)}>
              {t("gym.app.undo")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {location ? (
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={placeId}>{t("gym.oneToOne.location")}</FieldLabel>
          <Select value={location} onValueChange={setPicked}>
            <SelectTrigger id={placeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {offered.error ? (
        <CouldNotLoad onAgain={() => void offered.refetch?.()} />
      ) : !offered.data ? (
        <Loading />
      ) : services.length ? (
        <ul className="grid gap-2">
          {services.map((s) => (
            <li key={s.id}>
              <RowButton
                title={s.title}
                line={lengthsAndPrice(s, currency)}
                onClick={() => open({ book: s.id })}
              />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={t("gym.oneToOne.noneOffered")}
          description={t("gym.oneToOne.noneOfferedLine")}
        />
      )}
      {theirs.length ? (
        <div className="grid gap-2">
          <h3 className="font-medium text-sm">{t("gym.oneToOne.comingUp")}</h3>
          <ul className="grid gap-2">
            {theirs.map((o) => {
              const forName = nameOf(o);
              return (
                <li key={o.id}>
                  <RowButton
                    title={oneToOneTime(o)}
                    line={[
                      o.title,
                      minutesWith(o.minutes, o.staffMember?.name),
                      forName ? t("gym.oneToOne.forName", { name: forName }) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    onClick={() => open({ mine: o.id })}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <Standing bookings={bookings} coaching={coaching} />
    </section>
  );
}

function RowButton({
  title,
  line,
  onClick,
}: {
  title: ReactNode;
  line: string;
  onClick: () => void;
}) {
  return (
    <ItemButton className="flex-nowrap" onClick={onClick}>
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription>{line}</ItemDescription>
      </ItemContent>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </ItemButton>
  );
}
