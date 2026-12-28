// What a member has standing with their coaches, on the website (stage 174, ADRs 2341 and 2344):
// who their coach is, the times kept every week, the next review, and asking for somebody else.
// The same run as the phone's (useCoaching). No drawing has these; they follow the page they are
// on. Who is asked about is never told: it goes to whoever manages the coaches.
import {
  type BookingsHooks,
  type Coaching,
  type MyCoachPerson,
  type MyOneToOne,
  reviewLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Loading, Rows } from "../bookings-one-to-one-parts/parts.tsx";
import { WeeklyTimes } from "../bookings-one-to-one-parts/weekly-times.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";

/** Who they would like, asked in a dialog: one of the coaches, or (on a booking) anyone else. */
function AskWho({
  title,
  staff,
  anyone,
  coaching,
  onSend,
  onClose,
}: {
  title: string;
  /** Null while they are being read. */
  staff: readonly { id: string; name: string | null }[] | null;
  anyone: boolean;
  coaching: Coaching;
  onSend: (staffMemberId: string | null) => Promise<boolean>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(anyone ? "anyone" : "");
  return (
    <Dialog open onOpenChange={(open) => !open && !coaching.busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("gym.myCoach.askLine")}</DialogDescription>
        </DialogHeader>
        {staff ? (
          <Rows
            label={t("gym.myCoach.askWho")}
            choices={[
              ...(anyone ? [{ key: "anyone", label: t("gym.myCoach.anyoneElse") }] : []),
              ...staff.map((s) => ({ key: s.id, label: s.name ?? t("gym.bookings.coach") })),
            ]}
            chosen={chosen}
            onChoose={setChosen}
          />
        ) : (
          <Loading />
        )}
        {coaching.problem ? <FieldError>{coaching.problem}</FieldError> : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="touch"
            disabled={coaching.busy}
            onClick={onClose}
          >
            {t("gym.coachDay.notNow")}
          </Button>
          <Button
            type="button"
            size="touch"
            disabled={coaching.busy || !chosen}
            onClick={async () => {
              if (await onSend(chosen === "anyone" ? null : chosen)) onClose();
            }}
          >
            {t("gym.myCoach.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "I'd like a different coach", on a booking: asked once, and it can be taken back. */
export function DifferentCoach({
  bookings,
  coaching,
  one,
}: {
  bookings: Pick<BookingsHooks, "useOneToOneTimes">;
  coaching: Coaching;
  one: MyOneToOne;
}) {
  const [open, setOpen] = useState(false);
  const times = bookings.useOneToOneTimes(
    open && one.serviceId ? { serviceId: one.serviceId } : null,
  );
  const asked = coaching.askedOn(one.id);
  if (asked) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 text-sm">
        <p className="text-muted-foreground">{t("gym.myCoach.waiting")}</p>
        <Button
          type="button"
          variant="link"
          size="touch"
          className="px-0"
          disabled={coaching.busy}
          onClick={() => void coaching.takeBack(asked.id)}
        >
          {t("gym.myCoach.takeBack")}
        </Button>
      </div>
    );
  }
  return (
    <>
      <Button
        type="button"
        variant="link"
        size="touch"
        className="justify-self-start px-0"
        onClick={() => setOpen(true)}
      >
        {t("gym.myCoach.different")}
      </Button>
      {open ? (
        <AskWho
          anyone
          title={t("gym.myCoach.different")}
          staff={
            times.data?.staffMembers.filter((s) => s.id !== one.staffMember?.id) ??
            (times.error ? [] : null)
          }
          coaching={coaching}
          onSend={(id) => coaching.askDifferent(one, id)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** Their coach, times kept every week and next reviews, under what is coming up. */
export function Standing({
  bookings,
  coaching,
}: {
  bookings: Pick<BookingsHooks, "useCoachList">;
  coaching: Coaching;
}) {
  const [asking, setAsking] = useState<MyCoachPerson | null>(null);
  const coaches = bookings.useCoachList().data?.coaches ?? [];
  const several = coaching.people.length > 1;
  if (!coaching.any && !coaches.length) return null;
  return (
    <>
      {coaching.said ? (
        <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
          {coaching.said}
        </p>
      ) : null}
      {coaching.problem && !asking ? <FieldError>{coaching.problem}</FieldError> : null}
      <WeeklyTimes
        times={coaching.weekly}
        lineOf={(w) =>
          [
            t("gym.weeklyTime.with", {
              service: w.service ?? t("gym.oneToOne.one"),
              name: w.staffMember.name ?? "",
            }),
            several && w.person?.name ? t("gym.oneToOne.forName", { name: w.person.name }) : "",
          ]
            .filter(Boolean)
            .join(" · ")
        }
        busy={coaching.busy}
        onStop={coaching.stopWeekly}
      />
      {coaches.length ||
      coaching.people.some((p) => p.coach || p.asks.length || p.reviews.length) ? (
        <div className="grid gap-2">
          <h3 className="font-medium text-sm">{t("gym.myCoach.title")}</h3>
          <ul className="divide-y rounded-md border">
            {coaching.people.map((p) => {
              const mine = p.asks.find((a) => a.kind === "mine");
              return (
                <li
                  key={p.personId}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2"
                >
                  <div className="grid min-h-11 content-center text-sm">
                    <span className="font-medium">{p.coach?.name ?? t("gym.myCoach.none")}</span>
                    {several ? (
                      <span className="text-muted-foreground">
                        {t("gym.oneToOne.forName", { name: p.name ?? "" })}
                      </span>
                    ) : null}
                    {p.reviews.map((r) => (
                      <span key={r.serviceId} className="text-muted-foreground">
                        {[r.service, reviewLine(r)].filter(Boolean).join(" · ")}
                      </span>
                    ))}
                    {mine ? (
                      <span className="text-muted-foreground">
                        {t("gym.myCoach.waitingMine", { name: mine.staffMember?.name ?? "" })}
                      </span>
                    ) : null}
                  </div>
                  {mine ? (
                    <Button
                      type="button"
                      variant="link"
                      size="touch"
                      disabled={coaching.busy}
                      onClick={() => void coaching.takeBack(mine.id)}
                    >
                      {t("gym.myCoach.takeBack")}
                    </Button>
                  ) : !p.coach && coaches.length ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="touch"
                      aria-label={
                        several ? t("gym.myCoach.askFor", { name: p.name ?? "" }) : undefined
                      }
                      onClick={() => setAsking(p)}
                    >
                      {t("gym.myCoach.ask")}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {asking ? (
        <AskWho
          anyone={false}
          title={t("gym.myCoach.askWho")}
          staff={coaches}
          coaching={coaching}
          onSend={(id) => (id ? coaching.askMine(asking, id) : Promise.resolve(false))}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </>
  );
}
