// A member's make-up classes on the website's My bookings (stage 182): theirs and their children's,
// each with its last day and what it can be used for, and "See classes", which opens the classes
// that take it. No drawing shows these: they are made from the shared parts, the list of classes as
// "Change booking" is. What a make-up can be used for, and whether there is a place, is the host's.
import {
  type BookingsHooks,
  dayAndTime,
  haveWords,
  lastDayWords,
  type MakeUp,
  type MakeUpPerson,
  makeUpForWords,
  missedWords,
  placesLabel,
  takesFromWords,
  useMakeUpBooking,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";

export type MakeUpHooks = Pick<BookingsHooks, "useMakeUps" | "useMakeUpClasses" | "useBook">;

/** Nothing is drawn when nobody has one. */
export function MakeUps({
  bookings,
  say,
  stale,
}: {
  bookings: MakeUpHooks;
  /** What was done, in words, for the page to say. */
  say: (message: string) => void;
  stale: () => void;
}) {
  const read = bookings.useMakeUps();
  const [open, setOpen] = useState<{ person: MakeUpPerson; makeUp: MakeUp } | null>(null);
  const people = read.data?.people ?? [];
  if (!people.length) return null;
  return (
    <div className="grid gap-4 md:px-40 max-md:px-4">
      {people.map((person) => (
        <QueueGroup
          key={person.personId}
          className="self-stretch"
          tone="plain"
          hasNote={!person.self}
          {...(person.self ? {} : { note: t("gym.makeUp.onlyFor", { name: person.name }) })}
          label={person.self ? t("gym.makeUp.title") : haveWords(person)}
          count={person.makeUps.length}
          rows={person.makeUps.map((makeUp, i) => {
            const title = lastDayWords(makeUp);
            const words = t("gym.makeUp.see");
            return (
              <WorkRow
                key={makeUp.id}
                className="self-stretch"
                state="default"
                divider={i > 0}
                title={title}
                line={[makeUpForWords(makeUp), missedWords(makeUp)].filter(Boolean).join(" · ")}
                hasAction
                hasAttention={false}
                hasFact1={false}
                hasFact2={false}
                hasFact3={false}
                hasLine
                hasName={false}
                action={
                  <RowAction
                    className="max-md:self-stretch"
                    touch={false}
                    state="ready"
                    label={words}
                    buttonPress={{
                      onClick: () => setOpen({ person, makeUp }),
                      className: "max-md:h-11 max-md:w-full",
                      "aria-label": `${words}, ${title}`,
                    }}
                  />
                }
              />
            );
          })}
        />
      ))}
      {open ? (
        <UseDialog
          bookings={bookings}
          chosen={open}
          onClose={() => setOpen(null)}
          onBooked={(words) => {
            say(words);
            setOpen(null);
          }}
          onStale={() => {
            void read.refetch?.();
            stale();
          }}
        />
      ) : null}
    </div>
  );
}

function UseDialog({
  bookings,
  chosen,
  onClose,
  onBooked,
  onStale,
}: {
  bookings: MakeUpHooks;
  chosen: { person: MakeUpPerson; makeUp: MakeUp };
  onClose: () => void;
  onBooked: (said: string) => void;
  onStale: () => void;
}) {
  const using = useMakeUpBooking({ useState }, bookings, chosen, {
    booked: onBooked,
    stale: onStale,
  });
  return (
    <Dialog open onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("gym.makeUp.takes")}</DialogTitle>
          <DialogDescription>{lastDayWords(chosen.makeUp)}</DialogDescription>
        </DialogHeader>
        {using.problem ? <FieldError>{using.problem}</FieldError> : null}
        {using.failed ? (
          <FieldError>{t("gym.repeat.noAnswer")}</FieldError>
        ) : using.loading ? (
          <PageSkeleton inPage shape="list" label="the classes it takes" />
        ) : using.classes.length ? (
          <ul className="grid divide-y rounded-lg border">
            {using.classes.map((klass) => {
              const when = klass.startsAt ? dayAndTime(klass.startsAt, klass.timeZone) : "";
              return (
                <li key={klass.id} className="flex items-center justify-between gap-3 p-3">
                  <span className="grid">
                    <span className="text-sm font-medium tabular-nums">{when}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {[
                        klass.title,
                        klass.staffMember?.name,
                        takesFromWords(klass) || placesLabel(klass.places),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {klass.takesFrom ? null : (
                    <Button
                      size="sm"
                      className="max-md:h-11"
                      disabled={using.to !== null}
                      aria-busy={using.to === klass.id}
                      aria-label={`${t("gym.makeUp.book")} ${klass.title ?? "Class"}, ${when}`}
                      onClick={() => void using.bookIt(klass)}
                    >
                      {t("gym.makeUp.book")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("gym.makeUp.none")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
