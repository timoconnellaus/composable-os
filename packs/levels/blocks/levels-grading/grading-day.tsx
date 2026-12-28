// An event's Grading tab: what it grades people for, who is ready, nearly ready and invited, and on
// the day a pass or a not yet for each. The day's list is drawn in
// .kim/mockups/gym/coaching/mock.html (#move-someone-up, "Grading day"). Who is ready, who may be
// invited and who can book are the host's answers. A day's-work screen, used on a phone on the mat.
import {
  type GradingDay as Answer,
  type GradingPerson,
  type LevelsHooks,
  placeWords,
  towardsWords,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { type ReactNode, useId, useState } from "react";
import { FindPerson } from "../levels-parts/find-person.tsx";
import { LevelMark, type Said, SaidNote } from "../levels-parts/parts.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { ForForm } from "./for-form.tsx";
import { NoteForm } from "./note-form.tsx";

export type GradingHooks = Pick<
  LevelsHooks,
  | "useGrading"
  | "useSetGrading"
  | "useInvite"
  | "useUninvite"
  | "useGrade"
  | "useUndoGrade"
  | "useFind"
>;
type Asking = { kind: "for" } | { kind: "find" } | { kind: "note"; one: GradingPerson };
type Outcome = "passed" | "not_yet";

const nameOf = (one: GradingPerson) => one.person.name || t("levels.noName");

export function GradingDay({ levels, eventId }: { levels: GradingHooks; eventId: string }) {
  const asked = levels.useGrading(eventId);
  const invite = levels.useInvite();
  const uninvite = levels.useUninvite();
  const grade = levels.useGrade();
  const undoGrade = levels.useUndoGrade();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (asked.isPending) {
    return <PageSkeleton inPage shape="list" label={t("levels.gradingFor")} />;
  }
  if (asked.error || !asked.data) return <FieldError>{t("levels.notLoaded")}</FieldError>;
  const { event, grading, people, sets } = asked.data;
  if (!event) return <EmptyState title={t("levels.gone")} />;

  /** Does it, reads the list again, and then says what was done, so the two never disagree. */
  const act = async (what: () => Promise<Said | null>) => {
    setBusy(true);
    setFailed(false);
    let done: Said | null = null;
    let wrong = false;
    try {
      done = await what();
    } catch {
      wrong = true;
    }
    await asked.refetch?.();
    setSaid(done);
    setFailed(wrong);
    setBusy(false);
  };
  const undoing = (what: () => Promise<unknown>) => () =>
    act(async () => {
      await what();
      return { words: t("levels.undone") };
    });

  const forForm =
    asking?.kind === "for" ? (
      <ForForm
        levels={levels}
        eventId={eventId}
        grading={grading}
        sets={sets}
        onClose={() => setAsking(null)}
        onSaved={(invited) => {
          setAsking(null);
          void act(async () => ({
            words: invited ? invitedWords(invited) : t("levels.savedOnly"),
          }));
        }}
      />
    ) : null;

  if (!grading) {
    return (
      <section className="grid gap-4" aria-label={t("levels.gradingFor")}>
        <SaidNote said={said} busy={busy} />
        <EmptyState
          title={t("levels.notGrading")}
          description={t(sets.length ? "levels.notGradingHow" : "levels.noSetsHow")}
          action={
            sets.length ? (
              <Button size="touch" onClick={() => setAsking({ kind: "for" })}>
                {t("levels.gradingFor")}
              </Button>
            ) : null
          }
        />
        {forForm}
      </section>
    );
  }

  const onInvite = (personIds?: string[]) =>
    act(async () => {
      const answer = await invite.mutateAsync({
        gradingId: grading.id,
        ...(personIds ? { personIds } : {}),
      });
      if (answer.result === "over") return { words: t("levels.inviteOver") };
      if (answer.result === "not_on_sale") return { words: t("levels.inviteNotOnSale") };
      if (answer.result !== "invited") throw new Error(answer.result);
      const { invited, already, noLevel } = answer;
      const [past] = noLevel;
      const [before] = already;
      if (!invited.length) {
        if (personIds && past) return { words: t("levels.atTop", { name: past.name }) };
        if (personIds && before)
          return { words: t("levels.alreadyInvited", { name: before.name }) };
        return { words: t("levels.noneInvited") };
      }
      const [first] = invited;
      return {
        words:
          personIds && first
            ? t("levels.nowInvited", { name: first.name })
            : invitedWords(invited.length),
        undo: undoing(async () => {
          for (const one of invited) {
            await uninvite.mutateAsync({ invitationId: one.invitationId });
          }
        }),
      };
    });

  const onUninvite = (one: GradingPerson) =>
    act(async () => {
      if (!one.invitation) return null;
      await uninvite.mutateAsync({ invitationId: one.invitation.id });
      return {
        words: t("levels.undone"),
        undo: () => onInvite([one.person.id]),
      };
    });

  const onGrade = (one: GradingPerson, outcome: Outcome) =>
    act(async () => {
      const answer = await grade.mutateAsync({
        personId: one.person.id,
        levelId: one.level.id,
        outcome,
        gradingId: grading.id,
      });
      if (!("resultId" in answer)) throw new Error(answer.result);
      const { resultId } = answer;
      const said = { name: nameOf(one), level: one.level.name };
      return {
        words: t(outcome === "passed" ? "levels.passedNow" : "levels.notYetNow", said),
        undo: resultId ? undoing(() => undoGrade.mutateAsync({ resultId })) : undefined,
      };
    });

  // From its day on, everybody with an invitation or a place is up to be graded.
  const begun = event.day !== "coming";
  const isUp = (one: GradingPerson) =>
    one.result !== null || one.invitation !== null || one.ticket !== "none";
  const up = people.filter(isUp);
  const ready = people.filter((one) => !isUp(one) && one.ready);
  const nearly = people.filter((one) => !isUp(one) && one.nearly);
  const wanted = ready.filter((one) => !one.away);
  const booked = up.filter((one) => one.ticket !== "none");
  const graded = grading.levelIds.length
    ? grading.set.levels.filter((level) => grading.levelIds.includes(level.id))
    : [];

  const inviteRow = (one: GradingPerson, under: string) => (
    <Row key={one.person.id} one={one} look={grading.set.style} under={under}>
      {event.takesPeople ? (
        <Button
          size="touch"
          variant="outline"
          disabled={busy}
          aria-label={t("levels.inviteOne", { name: nameOf(one) })}
          onClick={() => void onInvite([one.person.id])}
        >
          {t("levels.invite")}
        </Button>
      ) : null}
    </Row>
  );

  return (
    <section className="grid gap-6" aria-label={t("levels.gradingFor")}>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-0.5">
            <h2 className="font-medium">
              {[grading.set.name, ...graded.map((level) => level.name)].join(" · ")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {[
                t(grading.open ? "levels.everybody" : "levels.onlyInvited"),
                begun && booked.length
                  ? t("levels.hereOf", {
                      here: booked.filter((one) => one.ticket === "here").length,
                      all: booked.length,
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {grading.invitesItself ? (
              <p className="text-sm text-muted-foreground">{t("levels.invitesItself")}</p>
            ) : null}
          </div>
          <Button variant="outline" size="touch" onClick={() => setAsking({ kind: "for" })}>
            {t("levels.change")}
          </Button>
        </div>
        <SaidNote said={said} busy={busy} />
      </div>
      {failed ? <FieldError>{t("levels.failed")}</FieldError> : null}

      {event.day === "coming" && !event.takesPeople ? (
        <p className="text-sm">{t("levels.inviteNotOnSale")}</p>
      ) : null}
      {event.takesPeople && wanted.length ? (
        <Button size="touch" disabled={busy} onClick={() => void onInvite()}>
          {wanted.length === 1 ? t("levels.invite1") : t("levels.inviteN", { n: wanted.length })}
        </Button>
      ) : null}

      {begun ? null : (
        <Group title={t("levels.readyNow")} people={ready}>
          {(one) => inviteRow(one, one.away ? t("levels.away") : towardsWords(one.next))}
        </Group>
      )}
      <Group title={t(begun ? "levels.gradedAll" : "levels.invitedAll")} people={up}>
        {(one) => (
          <Row
            key={one.person.id}
            one={one}
            look={grading.set.style}
            under={placeWords(one)}
            note={one.result?.note ?? null}
          >
            {one.result ? (
              <>
                <Badge variant={one.result.passed ? "default" : "secondary"}>
                  {t(one.result.passed ? "levels.passed" : "levels.notYet")}
                </Badge>
                <Button
                  variant="link"
                  size="touch"
                  className="px-2"
                  disabled={busy}
                  aria-label={t(one.result.note ? "levels.editNoteOne" : "levels.addNoteOne", {
                    name: nameOf(one),
                  })}
                  onClick={() => setAsking({ kind: "note", one })}
                >
                  {t(one.result.note ? "levels.editNote" : "levels.addNote")}
                </Button>
                <Button
                  variant="link"
                  size="touch"
                  className="px-2"
                  disabled={busy}
                  aria-label={t("levels.undoOne", { name: nameOf(one) })}
                  onClick={() => {
                    const resultId = one.result?.id;
                    if (resultId) void undoing(() => undoGrade.mutateAsync({ resultId }))();
                  }}
                >
                  {t("levels.undo")}
                </Button>
              </>
            ) : begun ? (
              <>
                <Button
                  variant="outline"
                  size="touch"
                  disabled={busy}
                  aria-label={t("levels.notYetOne", { name: nameOf(one) })}
                  onClick={() => void onGrade(one, "not_yet")}
                >
                  {t("levels.notYet")}
                </Button>
                <Button
                  size="touch"
                  disabled={busy}
                  aria-label={t("levels.passOne", { name: nameOf(one) })}
                  onClick={() => void onGrade(one, "passed")}
                >
                  {t("levels.pass")}
                </Button>
              </>
            ) : one.invitation ? (
              <Button
                variant="link"
                size="touch"
                className="px-2"
                disabled={busy}
                aria-label={t("levels.takeBackOne", { name: nameOf(one) })}
                onClick={() => void onUninvite(one)}
              >
                {t("levels.takeBack")}
              </Button>
            ) : null}
          </Row>
        )}
      </Group>
      {begun ? (
        <Group title={t("levels.readyNow")} people={ready}>
          {(one) => inviteRow(one, one.away ? t("levels.away") : towardsWords(one.next))}
        </Group>
      ) : null}
      {event.day === "over" ? null : (
        <Group title={t("levels.nearlyReady")} people={nearly}>
          {(one) => inviteRow(one, towardsWords(one.next))}
        </Group>
      )}
      {people.length ? null : (
        <EmptyState title={t("levels.nobodyReady")} description={t("levels.nobodyReadyHow")} />
      )}
      {event.takesPeople ? (
        <Button
          variant="link"
          size="touch"
          className="w-fit px-0"
          onClick={() => setAsking({ kind: "find" })}
        >
          {t("levels.inviteSomeone")}
        </Button>
      ) : null}

      {forForm}
      {asking?.kind === "find" ? (
        <Dialog open onOpenChange={(open) => !open && setAsking(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("levels.inviteSomeone")}</DialogTitle>
            </DialogHeader>
            <FindPerson
              levels={levels}
              onPick={(person) => {
                setAsking(null);
                void onInvite([person.id]);
              }}
            />
            <DialogFooter>
              <Button variant="outline" size="touch" onClick={() => setAsking(null)}>
                {t("levels.cancel")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {asking?.kind === "note" ? (
        <NoteForm
          name={nameOf(asking.one)}
          result={asking.one.result}
          onClose={() => setAsking(null)}
          onSave={async (note, share) => {
            const { one } = asking;
            if (!one.result) return;
            await grade.mutateAsync({
              personId: one.person.id,
              levelId: one.level.id,
              outcome: one.result.passed ? "passed" : "not_yet",
              gradingId: grading.id,
              note,
              share,
            });
            setAsking(null);
            void act(async () => ({ words: t("levels.savedOnly") }));
          }}
        />
      ) : null}
    </section>
  );
}

const invitedWords = (n: number) =>
  n === 1 ? t("levels.oneInvited") : t("levels.nInvited", { n });

function Group({
  title,
  people,
  children,
}: {
  title: string;
  people: Answer["people"];
  children: (one: GradingPerson) => ReactNode;
}) {
  const id = useId();
  if (!people.length) return null;
  return (
    <div className="grid gap-2">
      <h3 id={id} className="flex items-center gap-2 text-sm font-medium">
        {title}
        <span className="font-normal text-muted-foreground tabular-nums">{people.length}</span>
      </h3>
      <ul aria-labelledby={id} className="overflow-hidden rounded-lg border bg-card">
        {people.map(children)}
      </ul>
    </div>
  );
}

/** One person: their level's mark, their name with a line under it, and what can be done. */
function Row({
  one,
  look,
  under,
  note,
  children,
}: {
  one: GradingPerson;
  look: "belt" | "mark";
  under: string;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <li className="flex min-h-14 flex-wrap items-center justify-end gap-x-3 gap-y-1 border-t px-3 py-2 first:border-t-0">
      <LevelMark level={one.level} look={look} />
      <div className="grid min-w-0 flex-1 basis-44 gap-0.5 text-sm">
        <span className="font-medium">{nameOf(one)}</span>
        <span className="text-muted-foreground">{under}</span>
        {note ? <span>{note}</span> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}
