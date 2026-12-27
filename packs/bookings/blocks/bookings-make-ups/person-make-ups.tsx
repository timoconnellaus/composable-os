// A person's make-up classes, for the desk (stage 182), on their page beside what they have every
// week: each with its last day, what it can be used for and what it is in place of; add one, or take
// one off, with a reason. No drawing shows this: it is made from the shared parts, as "Every week"
// beside it is. What a make-up pays for is the host's to say.
import { dateIn, purchaseErrorWords } from "@composable-os/client";
import {
  type BookingsHooks,
  lastDayWords,
  makeUpForWords,
  missedWords,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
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
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";

type Hooks = Pick<BookingsHooks, "useMakeUpsFor" | "useMakeUpGive" | "useMakeUpTakeOff">;
type Read = NonNullable<ReturnType<BookingsHooks["useMakeUpsFor"]>["data"]>;
type Held = Read["makeUps"][number];

/** A question with a reason to type: what is above it, and what a yes does. */
function WithReason({
  title,
  line,
  yes,
  no,
  busy,
  problem,
  children,
  onYes,
  onClose,
}: {
  title: string;
  line?: string;
  yes: string;
  no: string;
  busy: boolean;
  problem: string | null;
  children?: ReactNode;
  onYes: (reason: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto sm:max-w-md"
        {...(line ? {} : { "aria-describedby": undefined })}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {line ? <DialogDescription>{line}</DialogDescription> : null}
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onYes(reason.trim());
          }}
        >
          {children}
          <Field need="required" missing={t("gym.makeUp.reasonMissing")}>
            <FieldLabel htmlFor={id}>{t("gym.makeUp.reason")}</FieldLabel>
            <Input
              id={id}
              className="max-md:h-11"
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <DialogFooter>
            <Button type="button" variant="outline" className="max-md:h-11" onClick={onClose}>
              {no}
            </Button>
            <Button type="submit" className="max-md:h-11" disabled={busy}>
              {yes}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function AddOne({
  bookings,
  personId,
  classTypes,
  onDone,
  onClose,
}: {
  bookings: Hooks;
  personId: string;
  classTypes: Read["classTypes"];
  onDone: () => void;
  onClose: () => void;
}) {
  const give = bookings.useMakeUpGive();
  const id = useId();
  // Those the business makes up by itself, to start from.
  const [types, setTypes] = useState<readonly string[]>(() =>
    classTypes.filter((one) => one.has).map((one) => one.id),
  );
  const [lastDay, setLastDay] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <WithReason
      title={t("gym.makeUp.add")}
      yes={t("gym.makeUp.add")}
      no={t("gym.classSettings.cancel")}
      busy={give.isPending}
      problem={problem}
      onClose={onClose}
      onYes={async (reason) => {
        if (!types.length) return setProblem(t("gym.makeUp.usedInMissing"));
        setProblem(null);
        try {
          await give.mutateAsync({
            personId,
            classTypeIds: [...types],
            lastDay: lastDay || null,
            reason,
          });
          onDone();
        } catch (error) {
          setProblem(purchaseErrorWords(error) ?? t("gym.repeat.noAnswer"));
        }
      }}
    >
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-sm font-medium">{t("gym.makeUp.usedIn")}</legend>
        {classTypes.map((one) => (
          <Field key={one.id} orientation="horizontal" className="min-h-9 max-md:min-h-11">
            <Checkbox
              id={`${id}-${one.id}`}
              checked={types.includes(one.id)}
              onCheckedChange={(on) =>
                setTypes((all) => (on ? [...all, one.id] : all.filter((each) => each !== one.id)))
              }
            />
            <FieldLabel htmlFor={`${id}-${one.id}`} className="font-normal">
              {one.name}
            </FieldLabel>
          </Field>
        ))}
      </fieldset>
      <Field need="optional">
        <FieldLabel htmlFor={`${id}-day`}>{t("gym.makeUp.lastDay")}</FieldLabel>
        <Input
          id={`${id}-day`}
          type="date"
          className="max-md:h-11"
          min={dateIn(new Date())}
          value={lastDay}
          onChange={(event) => setLastDay(event.target.value)}
        />
      </Field>
    </WithReason>
  );
}

export function PersonMakeUps({ bookings, personId }: { bookings: Hooks; personId: string }) {
  const read = bookings.useMakeUpsFor(personId);
  const takeOff = bookings.useMakeUpTakeOff();
  const [adding, setAdding] = useState(false);
  const [asked, setAsked] = useState<Held | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (read.isPending) return <PageSkeleton inPage shape="list" label={t("gym.makeUp.title")} />;
  if (read.error || !read.data) return <FieldError>{t("gym.makeUp.notRead")}</FieldError>;
  const { makeUps, classTypes, on } = read.data;
  const done = (words: string) => {
    setSaid(words);
    setAdding(false);
    setAsked(null);
    void read.refetch?.();
  };
  return (
    <section className="grid justify-items-start gap-3" aria-label={t("gym.makeUp.title")}>
      {makeUps.length ? (
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("gym.makeUp.title")}
          count={makeUps.length}
          rows={makeUps.map((one, i) => {
            const title = lastDayWords(one);
            const words = t("gym.makeUp.takeOff");
            return (
              <WorkRow
                key={one.id}
                className="self-stretch"
                state="default"
                divider={i > 0}
                title={title}
                line={[makeUpForWords(one), missedWords(one) || one.reason]
                  .filter(Boolean)
                  .join(" · ")}
                hasAction
                hasAttention={false}
                hasFact1={false}
                hasFact2={false}
                hasFact3={false}
                hasLine
                hasName={false}
                action={
                  <RowAction
                    touch={false}
                    state="ready"
                    label={words}
                    buttonPress={{
                      onClick: () => {
                        setSaid(null);
                        setProblem(null);
                        setAsked(one);
                      },
                      className: "max-md:h-11",
                      "aria-label": `${words}, ${title}`,
                    }}
                  />
                }
              />
            );
          })}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {t(on ? "gym.makeUp.nothing" : "gym.makeUp.off")}
        </p>
      )}
      {classTypes.length ? (
        <Button
          variant="outline"
          className="max-md:h-11"
          onClick={() => {
            setSaid(null);
            setAdding(true);
          }}
        >
          <PlusIcon />
          {t("gym.makeUp.add")}
        </Button>
      ) : null}
      {said ? <p role="status">{said}</p> : null}
      {adding ? (
        <AddOne
          bookings={bookings}
          personId={personId}
          classTypes={classTypes}
          onDone={() => done(t("gym.makeUp.added"))}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {asked ? (
        <WithReason
          title={t("gym.makeUp.takeOffAsk")}
          line={t("gym.makeUp.takeOffLine")}
          yes={t("gym.makeUp.takeOff")}
          no={t("gym.makeUp.keep")}
          busy={takeOff.isPending}
          problem={problem}
          onClose={() => setAsked(null)}
          onYes={async (reason) => {
            setProblem(null);
            try {
              await takeOff.mutateAsync({ makeUpId: asked.id, reason });
              done(t("gym.makeUp.takenOff"));
            } catch (error) {
              setProblem(purchaseErrorWords(error) ?? t("gym.repeat.noAnswer"));
            }
          }}
        />
      ) : null}
    </section>
  );
}
