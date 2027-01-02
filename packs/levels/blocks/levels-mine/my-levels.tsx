// A person's levels in My account (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html,
// #a-childs-level): the level they are at, what is left for the next, and a parent's children under
// their names. A single skill is one line. Staff tick and move.
//
// Above it, a grading they or a child are invited to (stage 175): book it on the event's own page,
// or say not this time. Under a level, its certificate, how the last grading went, and the classes
// it opens. Who sees a child's is the host's answer.
import {
  certificateOf,
  gradingWhen,
  type InSet,
  invitationWords,
  type LevelsHooks,
  lastWords,
  type MyInvitation,
  skillWords,
  timeWords,
  underLevel,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { CertificateView, type SaveFile } from "../levels-parts/certificate.tsx";
import { Along, LevelMark } from "../levels-parts/parts.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui-dialog/dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

type GradingHooks = Pick<LevelsHooks, "useMyGradings" | "useAnswerInvitation">;
export type MineHooks = Pick<LevelsHooks, "useMine"> &
  // Only where the business has events, classes or certificates.
  Partial<GradingHooks & Pick<LevelsHooks, "useNextClasses" | "useCertificate">>;

const hasGradings = (levels: MineHooks): levels is MineHooks & GradingHooks =>
  Boolean(levels.useMyGradings && levels.useAnswerInvitation);
const hasNext = (levels: MineHooks): levels is MineHooks & Pick<LevelsHooks, "useNextClasses"> =>
  Boolean(levels.useNextClasses);
const hasCertificate = (
  levels: MineHooks,
): levels is MineHooks & Pick<LevelsHooks, "useCertificate"> => Boolean(levels.useCertificate);

/** The gradings they and their children are invited to. */
function Invitations({
  levels,
  onBook,
}: {
  levels: GradingHooks;
  onBook?: ((eventId: string, child: string | null) => void) | undefined;
}) {
  const asked = levels.useMyGradings();
  const answer = levels.useAnswerInvitation();
  const [failed, setFailed] = useState(false);
  const say = async (one: MyInvitation, coming: boolean) => {
    setFailed(false);
    try {
      await answer.mutateAsync({ invitationId: one.id, coming });
    } catch {
      setFailed(true);
    }
    await asked.refetch?.();
  };
  const invitations = asked.data?.invitations ?? [];
  if (!invitations.length) return null;
  return (
    <div className="grid gap-3">
      {failed ? <FieldError>{t("levels.failed")}</FieldError> : null}
      {invitations.map((one) => (
        <Card key={one.id}>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <LevelMark level={one.level} look={one.style} />
              {invitationWords(one)}
            </CardTitle>
            <CardDescription>
              {[one.event.name, gradingWhen(one.event), one.event.venue]
                .filter(Boolean)
                .join(" · ")}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {one.booked ? (
              <p className="text-sm font-medium">{t("levels.placeBooked")}</p>
            ) : (
              <>
                {one.declined ? <p className="text-sm">{t("levels.saidNo")}</p> : null}
                {!one.declined && !onBook ? (
                  <p className="text-sm">{t("levels.bookThere")}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {onBook && !one.declined ? (
                    <Button
                      size="touch"
                      aria-label={
                        one.self ? t("levels.bookYours") : t("levels.bookFor", { name: one.name })
                      }
                      onClick={() => onBook(one.event.id, one.self ? null : one.personId)}
                    >
                      {t("levels.book")}
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="touch"
                    disabled={answer.isPending}
                    onClick={() => void say(one, one.declined)}
                  >
                    {t(one.declined ? "levels.comeAfterAll" : "levels.notThisTime")}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** The classes a level they are at has opened. */
function Opens({
  levels,
  person,
  levelId,
  onBookClass,
}: {
  levels: Pick<LevelsHooks, "useNextClasses">;
  person: { personId: string; name: string; self: boolean };
  levelId: string;
  onBookClass?: ((classTypeId: string) => void) | undefined;
}) {
  const asked = levels.useNextClasses();
  const classes =
    asked.data?.opens.find((one) => one.personId === person.personId && one.levelId === levelId)
      ?.classes ?? [];
  if (!classes.length) return null;
  return (
    <div className="grid gap-1 text-sm">
      <h4 className="font-medium">
        {person.self ? t("levels.opensYou") : t("levels.opens", { name: person.name })}
      </h4>
      <ul>
        {classes.map((one) => (
          <li key={one.id} className="flex min-h-11 items-center">
            {onBookClass ? (
              <Button
                variant="link"
                size="touch"
                className="px-0"
                onClick={() => onBookClass(one.id)}
              >
                {one.name}
              </Button>
            ) : (
              one.name
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MySet({
  set,
  person,
  levels,
  onBookClass,
  onSave,
}: {
  set: InSet;
  person: { personId: string; name: string; self: boolean };
  levels: MineHooks;
  onBookClass?: ((classTypeId: string) => void) | undefined;
  onSave?: SaveFile | undefined;
}) {
  const { level, next, skill, lastGrading: last } = set;
  const [open, setOpen] = useState(false);
  const certificate = certificateOf(set);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {level ? <LevelMark level={level} look={set.style} /> : null}
          {level?.name ?? set.set}
        </CardTitle>
        <CardDescription>{skill ? skillWords(skill) : underLevel(set)}</CardDescription>
      </CardHeader>
      {last || certificate || level ? (
        <CardContent className="grid gap-3 empty:hidden">
          {last ? (
            <div className="grid gap-0.5 text-sm">
              <p>{[lastWords(last), last.by].filter(Boolean).join(" · ")}</p>
              {last.note ? <p className="text-muted-foreground">{last.note}</p> : null}
            </div>
          ) : null}
          {certificate && hasCertificate(levels) ? (
            <Button
              variant="outline"
              size="touch"
              className="w-fit"
              aria-label={
                person.self
                  ? undefined
                  : t("levels.certificateFor", { name: person.name, level: certificate.name })
              }
              onClick={() => setOpen(true)}
            >
              {t("levels.seeCertificate")}
            </Button>
          ) : null}
          {level && hasNext(levels) ? (
            <Opens levels={levels} person={person} levelId={level.id} onBookClass={onBookClass} />
          ) : null}
        </CardContent>
      ) : null}
      {open && certificate && hasCertificate(levels) ? (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("levels.certificate")}</DialogTitle>
            </DialogHeader>
            <CertificateView
              levels={levels}
              standingId={certificate.standingId}
              look={set.style}
              onSave={onSave}
            />
          </DialogContent>
        </Dialog>
      ) : null}
      {next ? (
        <CardContent className="grid gap-4">
          <h4 className="flex items-center gap-2 text-sm font-medium">
            {t("levels.for", { level: next.name })}
            {next.ready ? <Badge>{t("levels.ready")}</Badge> : null}
          </h4>
          {next.classes ? (
            <Along
              label={t("levels.classes")}
              words={t("levels.classesOf", next.classes)}
              value={next.classes.attended}
              max={next.classes.needed}
            />
          ) : null}
          {next.time ? (
            <p className="flex justify-between gap-3 text-sm">
              <span className="font-medium">{t("levels.time")}</span>
              <span>{timeWords(next.time)}</span>
            </p>
          ) : null}
          {next.skills.length ? (
            <ul className="grid">
              {next.skills.map((one) => (
                <li
                  key={one.id}
                  className="flex min-h-11 items-center justify-between gap-3 border-t py-2 text-sm first:border-t-0"
                >
                  {one.video ? (
                    <a
                      href={one.video}
                      target="_blank"
                      rel="noreferrer"
                      className="py-3 underline underline-offset-4"
                      aria-label={t("levels.videoOf", { skill: one.name })}
                    >
                      {one.name}
                    </a>
                  ) : (
                    <span>{one.name}</span>
                  )}
                  <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                    {one.done ? <CheckIcon aria-hidden="true" className="size-4" /> : null}
                    {t(one.done ? "levels.done" : "levels.notYet")}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

export function MyLevels({
  levels,
  onBook,
  onBookClass,
  onSave,
}: {
  levels: MineHooks;
  /**
   * Opens an event's own page, to book it, for a child where it is theirs (`opensFor` of
   * ticketing-book-event). Left out: they are told where to book.
   */
  onBook?: (eventId: string, child: string | null) => void;
  /** Opens the classes of a type. Left out: they are named. */
  onBookClass?: (classTypeId: string) => void;
  /** Saves a file of the host's, for a site that signs people in with a token. */
  onSave?: SaveFile;
}) {
  const { data, isPending, error } = levels.useMine();
  if (isPending) return <PageSkeleton inPage shape="record" label={t("levels.mineTitle")} />;
  if (error || !data) return <FieldError>{t("levels.mineNotLoaded")}</FieldError>;
  return (
    <div className="grid gap-6">
      {hasGradings(levels) ? <Invitations levels={levels} onBook={onBook} /> : null}
      {data.people.length ? null : <p>{t("levels.mineEmpty")}</p>}
      {data.people.map((person) => (
        <section key={person.personId} aria-label={person.name} className="grid gap-3">
          {person.self && data.people.length === 1 ? null : (
            <h3 className="text-base font-semibold">{person.name}</h3>
          )}
          {person.sets.map((set) => (
            <MySet
              key={set.setId}
              set={set}
              person={person}
              levels={levels}
              onBookClass={onBookClass}
              onSave={onSave}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
