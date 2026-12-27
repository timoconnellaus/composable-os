// Who has a class every week, for the desk (stage 166): on a class's page, the people booked into it
// each week in the order the host books them, with a way to add someone; on a person's page, what
// they have every week. No drawing shows these: they are made from the shared parts, as the class
// list beside them is. Whether each week can be booked is the host's to say, by the person's own rules.
import {
  type AdultAnswer,
  type AdultRefused,
  adultAsk,
  type BookingsHooks,
  dayAndClock,
  everyDay,
  notBookedWords,
  weekdayName,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { StopQuestion } from "../bookings-parts/stop-question.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";
import { SearchSelect } from "../ui-search-select/search-select.tsx";

type Hooks = Pick<BookingsHooks, "useRepeatsFor" | "useRepeatStopFor">;
type Repeat = NonNullable<ReturnType<BookingsHooks["useRepeatsFor"]>["data"]>["repeats"][number];

/** The rows, each with its Stop, and the question that asks. */
function Weekly({
  label,
  repeats,
  titleOf,
  bookings,
  onDone,
}: {
  label: string;
  repeats: readonly Repeat[];
  titleOf: (repeat: Repeat, place: number) => string;
  bookings: Hooks;
  onDone: (said: string) => void;
}) {
  const stop = bookings.useRepeatStopFor();
  const [asked, setAsked] = useState<Repeat | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function stopIt(repeat: Repeat, keep: boolean) {
    setProblem(null);
    const day = weekdayName(repeat.weekday);
    try {
      const answer = await stop.mutateAsync({ repeatId: repeat.id, keep });
      onDone(
        answer.result === "refused"
          ? answer.message
          : !keep && answer.kept
            ? t("gym.repeat.stoppedKept", { day, count: answer.kept })
            : t("gym.repeat.stopped", { day }),
      );
    } catch {
      setProblem(t("gym.repeat.noAnswer"));
    }
    setAsked(null);
  }

  return (
    <>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <QueueGroup
        className="self-stretch"
        tone="plain"
        hasNote={false}
        label={label}
        count={repeats.length}
        rows={repeats.map((repeat, i) => {
          const facts = [
            repeat.state === "asking" ? t("gym.repeat.staff.asking") : "",
            repeat.notBooked ? notBookedWords(repeat.notBooked) : "",
            repeat.byStaff ? t("gym.repeat.staff.bySomeone") : "",
          ].filter(Boolean);
          const title = titleOf(repeat, i);
          const words = t("gym.repeat.staff.stop");
          return (
            <WorkRow
              key={repeat.id}
              className="self-stretch"
              state="default"
              divider={i > 0}
              title={title}
              line={facts.join(" · ")}
              hasAction
              hasAttention={false}
              hasFact1={false}
              hasFact2={false}
              hasFact3={false}
              hasLine={facts.length > 0}
              hasName={false}
              action={
                <RowAction
                  touch={false}
                  state="ready"
                  label={words}
                  buttonPress={{
                    onClick: () => setAsked(repeat),
                    disabled: stop.isPending,
                    className: "max-md:h-11",
                    "aria-label": `${words}, ${title}`,
                  }}
                />
              }
            />
          );
        })}
      />
      {asked ? (
        <StopQuestion
          weekday={asked.weekday}
          held={asked.held}
          busy={stop.isPending}
          onStop={(keep) => void stopIt(asked, keep)}
          onClose={() => setAsked(null)}
        />
      ) : null}
    </>
  );
}

/** On a class's page: who has it every week, and adding someone. */
export function ClassWeekly({
  bookings,
  classId,
}: {
  bookings: Hooks & Pick<BookingsHooks, "useRepeatSetFor" | "useFindPeople">;
  classId: string;
}) {
  const read = bookings.useRepeatsFor({ classId });
  const set = bookings.useRepeatSetFor();
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  // Which adult comes with a child every week (stage 167): asked for, and what was answered.
  const [adult, setAdult] = useState<AdultRefused | null>(null);
  const [comes, setComes] = useState<AdultAnswer>({});
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const found = bookings.useFindPeople({ query });
  if (read.isPending) return <PageSkeleton inPage shape="list" label={t("gym.repeat.everyWeek")} />;
  if (read.error || !read.data) return <FieldError>{t("gym.repeat.staff.notRead")}</FieldError>;
  const { repeats, at } = read.data;
  const people = (found.data?.people ?? []).map((one) => ({
    value: one.id,
    label: one.name ?? one.email ?? one.id,
    ...(one.name && one.email ? { detail: one.email } : {}),
  }));

  async function add(who: { id: string; name: string }, answered: AdultAnswer = {}) {
    const given = { ...comes, ...answered };
    setComes(given);
    setAdult(null);
    setSaid(null);
    setProblem(null);
    try {
      const answer = await set.mutateAsync({ classId, personId: who.id, ...given });
      const asked = adultAsk(answer);
      if (asked) setAdult(asked);
      else if (answer.result === "refused") setProblem(answer.message);
      else {
        setPerson(null);
        setComes({});
        setSaid(t("gym.repeat.staff.set", { name: who.name, day: weekdayName(answer.weekday) }));
      }
    } catch {
      setProblem(t("gym.repeat.noAnswer"));
    }
    void read.refetch?.();
  }

  return (
    <section className="grid gap-4 p-4" aria-label={t("gym.repeat.everyWeek")}>
      {repeats.length ? (
        <Weekly
          label={at ? everyDay(at) : t("gym.repeat.everyWeek")}
          repeats={repeats}
          titleOf={(repeat, i) => `${i + 1}. ${repeat.name ?? t("gym.repeat.staff.noName")}`}
          bookings={bookings}
          onDone={(words) => {
            setSaid(words);
            void read.refetch?.();
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t("gym.repeat.staff.none")}</p>
      )}
      {at ? (
        <div className="flex flex-wrap items-end gap-2">
          <Field className="w-full max-w-xs gap-1">
            <FieldLabel>{t("gym.repeat.staff.who")}</FieldLabel>
            <SearchSelect
              label={t("gym.repeat.staff.person")}
              placeholder={t("gym.repeat.staff.choose")}
              options={person ? [{ value: person.id, label: person.name }, ...others()] : people}
              value={person?.id ?? null}
              onQueryChange={setQuery}
              onValueChange={(id) => {
                const one = people.find((p) => p.value === id);
                if (one) setPerson({ id: one.value, name: one.label });
                setAdult(null);
                setComes({});
              }}
            />
          </Field>
          <Button
            className="max-md:h-11"
            disabled={!person || set.isPending}
            onClick={() => person && void add(person)}
          >
            {t("gym.repeat.bookEvery", { day: weekdayName(at.weekday) })}
          </Button>
        </div>
      ) : null}
      {adult && person ? (
        <AdultStep
          key={`${person.id}:${adult.reason}`}
          asked={adult}
          busy={set.isPending}
          {...(at
            ? { continueLabel: t("gym.repeat.bookEvery", { day: weekdayName(at.weekday) }) }
            : {})}
          onAnswer={(answer) => void add(person, answer)}
          onCancel={() => setAdult(null)}
        />
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {said ? <p role="status">{said}</p> : null}
    </section>
  );

  /** The people found, the one already chosen left out. */
  function others() {
    return people.filter((one) => one.value !== person?.id);
  }
}

/** On a person's page: the classes they have every week. */
export function PersonWeekly({ bookings, personId }: { bookings: Hooks; personId: string }) {
  const read = bookings.useRepeatsFor({ personId });
  const [said, setSaid] = useState<string | null>(null);
  if (read.isPending) return <PageSkeleton inPage shape="list" label={t("gym.repeat.everyWeek")} />;
  if (read.error || !read.data) return <FieldError>{t("gym.repeat.staff.notRead")}</FieldError>;
  const { repeats } = read.data;
  return (
    <section className="grid gap-3" aria-label={t("gym.repeat.everyWeek")}>
      {repeats.length ? (
        <Weekly
          label={t("gym.repeat.everyWeek")}
          repeats={repeats}
          titleOf={(repeat) => `${dayAndClock(repeat)} · ${repeat.title ?? "Class"}`}
          bookings={bookings}
          onDone={(words) => {
            setSaid(words);
            void read.refetch?.();
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t("gym.repeat.staff.nothing")}</p>
      )}
      {said ? <p role="status">{said}</p> : null}
    </section>
  );
}
