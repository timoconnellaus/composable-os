// Who has a plan and has stopped coming, on Today (stage 173): one row each, until somebody has
// spoken to them or they come in. No drawing has it: a row as today's classes are drawn
// (.kim/mockups/gym/classes, "today"). Nobody shows nothing.
import { formatDay, type ScreenLinks } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

type Person = NonNullable<ReturnType<BookingsHooks["useStoppedComing"]>["data"]>["people"][number];
/** Shown before "Show more": Today is a page of short lists. */
const SHOWN = 5;

export function TodayStoppedComing({
  bookings,
  links,
}: {
  bookings: Pick<BookingsHooks, "useStoppedComing" | "useStoppedDone">;
  links?: ScreenLinks;
}) {
  const read = bookings.useStoppedComing();
  const done = bookings.useStoppedDone();
  const [shown, setShown] = useState(SHOWN);
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (read.isPending) return null;
  if (read.error || !read.data) return <FieldError>{t("gym.stopped.notRead")}</FieldError>;
  const { people } = read.data;
  if (!people.length && !said) return null;
  const dealtWith = async ({ personId, since, name }: Person) => {
    setSaid(null);
    setFailed(false);
    try {
      await done.mutateAsync({ personId, since });
      setSaid(t("gym.stopped.said", { name }));
    } catch {
      setFailed(true);
    }
    await read.refetch?.();
  };
  return (
    <section aria-label={t("gym.stopped.label")} className="grid gap-2 px-6 pt-4">
      {people.length ? (
        <QueueGroup
          tone="plain"
          hasNote={false}
          label={t("gym.stopped.label")}
          count={people.length}
          rows={people.slice(0, shown).map((person, i) => (
            <WorkRow
              key={person.personId}
              className="self-stretch"
              divider={i > 0}
              title={person.name}
              line={t(person.never ? "gym.stopped.never" : "gym.stopped.line", {
                day: formatDay(person.since, { year: false }),
                plan: person.plan,
              })}
              fact1={t("gym.stopped.days", { count: person.days })}
              hasFact2={false}
              hasFact3={false}
              hasAction
              action={
                <>
                  {links ? (
                    <Button asChild variant="ghost" className="max-md:h-11 max-md:w-full">
                      <a
                        href={links.record("person", person.personId)}
                        aria-label={t("gym.stopped.open", { name: person.name })}
                      >
                        {t("gym.stopped.see")}
                      </a>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    className="max-md:h-11 max-md:w-full"
                    disabled={done.isPending}
                    aria-label={t("gym.stopped.doneNamed", { name: person.name })}
                    onClick={() => void dealtWith(person)}
                  >
                    {t("gym.stopped.done")}
                  </Button>
                </>
              }
            />
          ))}
        />
      ) : null}
      {people.length > shown ? (
        <Button type="button" variant="ghost" onClick={() => setShown(shown + 20)}>
          {t("gym.stopped.more")}
        </Button>
      ) : null}
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {failed ? <FieldError>{t("gym.roll.notDone")}</FieldError> : null}
    </section>
  );
}
