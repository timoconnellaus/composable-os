// One person's levels, for staff: where they are in each set, what is left for the next level with
// each skill ticked in one press, and Move up. The host answers who is ready; staff can move
// someone who is not, and are told what is not done. Everything has its Undo.
//
// Where a level is decided at a grading, they are invited to the next one from here, as drawn in
// .kim/mockups/gym/coaching/mock.html (#move-someone-up), and somebody who missed the day is passed
// here. Under it, every level they reached, each with its certificate.
import {
  gradingWhen,
  type LevelsHooks,
  lastWords,
  leftWords,
  levelWords,
  type NextGrading,
  type PersonSet,
  type Reached,
  reachedWords,
  type SkillLine,
  skillWords,
  timeWords,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { type ReactNode, useId, useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui-dialog/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { type CertificateHooks, CertificateView } from "./certificate.tsx";
import { Along, LevelMark, type Said, SaidNote } from "./parts.tsx";

export type PersonHooks = Pick<
  LevelsHooks,
  "usePerson" | "useTick" | "useUntick" | "useMove" | "useUndoMove" | "useGrade" | "useUndoGrade"
> &
  CertificateHooks &
  // Only where the business has events.
  Partial<InviteHooks>;
type InviteHooks = Pick<LevelsHooks, "useNextGradings" | "useInvite" | "useUninvite">;

/** Does it, reads the person again, and then says what was done. */
type Act = (what: () => Promise<Said | null>) => Promise<void>;
type Undoing = (what: () => Promise<unknown>) => () => Promise<void>;

const canInvite = (levels: Partial<InviteHooks>): levels is InviteHooks =>
  Boolean(levels.useNextGradings && levels.useInvite && levels.useUninvite);

function SkillTick({
  skill,
  busy,
  onTick,
}: {
  skill: SkillLine;
  busy: boolean;
  onTick: (done: boolean) => Promise<void>;
}) {
  const id = useId();
  // As pressed, until the person has been read again with it.
  const [pressed, setPressed] = useState<boolean | null>(null);
  const press = async (done: boolean) => {
    setPressed(done);
    await onTick(done);
    setPressed(null);
  };
  return (
    <li className="flex items-center gap-2 border-t px-2 py-1 first:border-t-0">
      <Field orientation="horizontal" className="min-w-0 flex-1 gap-1">
        <Checkbox
          id={id}
          className="size-11 shrink-0"
          size="touch"
          checked={pressed ?? skill.done}
          disabled={busy}
          onCheckedChange={(value) => void press(value === true)}
        />
        <div className="grid min-w-0 flex-1 gap-0.5 py-2">
          <FieldLabel htmlFor={id}>{skill.name}</FieldLabel>
          <FieldDescription>
            {pressed === null ? skillWords(skill) : t(pressed ? "levels.done" : "levels.notYet")}
          </FieldDescription>
        </div>
      </Field>
      {skill.video ? (
        <Button asChild variant="link" size="touch" className="shrink-0 px-2">
          <a
            href={skill.video}
            target="_blank"
            rel="noreferrer"
            aria-label={t("levels.videoOf", { skill: skill.name })}
          >
            {t("levels.video")}
          </a>
        </Button>
      ) : null}
    </li>
  );
}

export function PersonLevelsView({
  levels,
  personId,
  setId,
}: {
  levels: PersonHooks;
  personId: string;
  /** Only this set. Left out: every one. */
  setId?: string | undefined;
}) {
  const asked = levels.usePerson(personId);
  const tick = levels.useTick();
  const untick = levels.useUntick();
  const move = levels.useMove();
  const undoMove = levels.useUndoMove();
  const grade = levels.useGrade();
  const undoGrade = levels.useUndoGrade();
  const [said, setSaid] = useState<Said | null>(null);
  const [failed, setFailed] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);
  const [busy, setBusy] = useState(false);

  if (asked.isPending) return <PageSkeleton inPage shape="list" label={t("levels.levels")} />;
  if (asked.error || !asked.data) return <FieldError>{t("levels.notLoaded")}</FieldError>;
  const { person } = asked.data;
  const name = person.name || t("levels.noName");
  const sets = asked.data.sets.filter((set) => setId === undefined || set.setId === setId);

  /** Does it, reads the person again, and then says what was done, so the two never disagree. */
  const act: Act = async (what) => {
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
  const undoing: Undoing = (what) => () =>
    act(async () => {
      await what();
      return { words: t("levels.undone") };
    });
  /** Back to the level they were at, from the day they reached it. */
  const backTo = (level: NonNullable<PersonSet["level"]>) =>
    move.mutateAsync({ personId, levelId: level.id, since: level.since });

  const onTick = (set: PersonSet, skill: SkillLine, done: boolean) =>
    act(async () => {
      if (!done) {
        if (!skill.doneId) return null;
        await untick.mutateAsync({ doneId: skill.doneId });
        const on = skill.doneOn;
        return {
          words: t("levels.unticked", { skill: skill.name }),
          undo: undoing(() =>
            tick.mutateAsync({ personId, skillId: skill.id, ...(on ? { on } : {}) }),
          ),
        };
      }
      const answer = await tick.mutateAsync({ personId, skillId: skill.id, elsewhere });
      if (answer.result !== "done") return null;
      const before = set.level;
      return {
        words: answer.moved
          ? t("levels.tickedAndMoved", { skill: skill.name, name })
          : t("levels.ticked", { skill: skill.name }),
        undo: undoing(async () => {
          await untick.mutateAsync({ doneId: answer.doneId });
          if (answer.moved && before) await backTo(before);
        }),
      };
    });

  const onMove = (set: PersonSet, levelId: string) =>
    act(async () => {
      const before = set.level;
      const answer = await move.mutateAsync({ personId, levelId, from: before?.id ?? null });
      if (answer.result === "moved_already") return { words: t("levels.movedAlready") };
      if (answer.result !== "moved") throw new Error(answer.result);
      const order = (id: string) => set.levels.findIndex((level) => level.id === id);
      const down = before && order(levelId) < order(before.id);
      return {
        words: t("levels.moved", { name, level: answer.level.name }),
        undo: undoing(() =>
          down ? backTo(before) : undoMove.mutateAsync({ standingId: answer.standingId }),
        ),
      };
    });

  /** Passed on another day than the grading's: they missed it, or are up to it in a class. */
  const onPass = (levelId: string) =>
    act(async () => {
      const answer = await grade.mutateAsync({ personId, levelId, outcome: "passed" });
      if (answer.result === "already") return { words: t("levels.movedAlready") };
      if (answer.result !== "passed") throw new Error(answer.result);
      const { resultId } = answer;
      return {
        words: t("levels.passedNow", { name, level: answer.level.name }),
        undo: undoing(() => undoGrade.mutateAsync({ resultId })),
      };
    });

  return (
    <div className="grid gap-6">
      <SaidNote said={said} busy={busy} />
      {failed ? <FieldError>{t("levels.failed")}</FieldError> : null}
      {sets.length ? null : <p>{t("levels.noneSetUp")}</p>}
      {sets.map((set) => (
        <OneSet
          key={set.setId}
          set={set}
          busy={busy}
          onTick={(skill, done) => onTick(set, skill, done)}
          onMove={(levelId) => void onMove(set, levelId)}
          onPass={(levelId) => void onPass(levelId)}
          invite={
            canInvite(levels) && set.next ? (
              <Invite
                levels={levels}
                person={{ id: personId, name }}
                levelId={set.next.id}
                ready={set.next.ready}
                busy={busy}
                act={act}
                undoing={undoing}
              />
            ) : null
          }
          certificates={levels}
          name={name}
        />
      ))}
      {sets.some((set) => set.skill || set.next?.skills.length) ? (
        <SettingSentence
          control="switch"
          before={t("levels.elsewhere")}
          switchProps={{ checked: elsewhere, onCheckedChange: setElsewhere }}
        />
      ) : null}
    </div>
  );
}

/** The soonest grading for their next level: invite them, or that they are invited. */
function Invite({
  levels,
  person,
  levelId,
  ready,
  busy,
  act,
  undoing,
}: {
  levels: InviteHooks;
  person: { id: string; name: string };
  levelId: string;
  ready: boolean;
  busy: boolean;
  act: Act;
  undoing: Undoing;
}) {
  const asked = levels.useNextGradings(person.id);
  const invite = levels.useInvite();
  const uninvite = levels.useUninvite();
  const theirs = asked.data?.gradings.filter((one) => one.levelIds.includes(levelId)) ?? [];
  const already = theirs.find((one) => one.invited);
  const next = already ?? theirs[0];
  if (!next) return null;
  const told = { name: next.name, when: gradingWhen(next) };
  if (already) return <p className="text-sm">{t("levels.invitedTo", told)}</p>;
  const onInvite = (grading: NextGrading) =>
    act(async () => {
      const answer = await invite.mutateAsync({ gradingId: grading.id, personIds: [person.id] });
      await asked.refetch?.();
      if (answer.result === "over") return { words: t("levels.inviteOver") };
      if (answer.result === "not_on_sale") return { words: t("levels.inviteNotOnSale") };
      if (answer.result !== "invited") throw new Error(answer.result);
      const made = answer.invited[0]?.invitationId;
      return {
        words: t(made ? "levels.nowInvited" : "levels.alreadyInvited", { name: person.name }),
        undo: made
          ? undoing(async () => {
              await uninvite.mutateAsync({ invitationId: made });
              await asked.refetch?.();
            })
          : undefined,
      };
    });
  return (
    <Button
      size="touch"
      className="h-auto min-h-11 whitespace-normal"
      variant={ready ? "default" : "outline"}
      disabled={busy}
      onClick={() => void onInvite(next)}
    >
      {t("levels.inviteTo", told)}
    </Button>
  );
}

/** Every level they reached, newest first, and how their last grading went. */
function History({
  set,
  name,
  levels,
}: {
  set: PersonSet;
  name: string;
  levels: CertificateHooks;
}) {
  const id = useId();
  const [open, setOpen] = useState<Reached | null>(null);
  const last = set.lastGrading;
  if (!set.history.length && !last) return null;
  return (
    <div className="grid gap-2">
      <h3 id={id} className="text-sm font-medium">
        {t("levels.history")}
      </h3>
      {last && !last.passed ? (
        <div className="grid gap-0.5 text-sm">
          <p>{[lastWords(last), last.by].filter(Boolean).join(" · ")}</p>
          {last.note ? <p className="text-muted-foreground">{last.note}</p> : null}
        </div>
      ) : null}
      <ul aria-labelledby={id} className="rounded-lg border bg-card">
        {set.history.map((one) => (
          <li
            key={one.standingId}
            className="flex min-h-14 flex-wrap items-center gap-x-3 border-t px-3 py-2 first:border-t-0"
          >
            <LevelMark level={one} look={set.style} />
            <div className="grid min-w-0 flex-1 basis-40 gap-0.5 text-sm">
              <span className="font-medium">{one.name}</span>
              <span className="text-muted-foreground">{reachedWords(one)}</span>
            </div>
            {one.certificate ? (
              <Button
                variant="link"
                size="touch"
                className="px-2"
                aria-label={t("levels.certificateFor", { name, level: one.name })}
                onClick={() => setOpen(one)}
              >
                {t("levels.certificate")}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {open ? (
        <Dialog open onOpenChange={(still) => !still && setOpen(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("levels.certificate")}</DialogTitle>
            </DialogHeader>
            <CertificateView levels={levels} standingId={open.standingId} look={set.style} />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function OneSet({
  set,
  busy,
  onTick,
  onMove,
  onPass,
  invite,
  certificates,
  name,
}: {
  set: PersonSet;
  busy: boolean;
  onTick: (skill: SkillLine, done: boolean) => Promise<void>;
  onMove: (levelId: string) => void;
  onPass: (levelId: string) => void;
  invite: ReactNode;
  certificates: CertificateHooks;
  name: string;
}) {
  const id = useId();
  const { level, next, skill: lone } = set;
  const left = next ? leftWords(next) : "";
  return (
    <section aria-labelledby={id} className="grid gap-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-base font-semibold">
            {set.set}
          </h2>
          {set.skill ? null : <p className="text-sm text-muted-foreground">{levelWords(level)}</p>}
        </div>
        {level ? <LevelMark level={level} look={set.style} /> : null}
      </div>
      {lone ? (
        <ul className="rounded-lg border bg-card">
          <SkillTick skill={lone} busy={busy} onTick={(done) => onTick(lone, done)} />
        </ul>
      ) : null}
      {next ? (
        <>
          <h3 className="flex items-center gap-2 text-sm font-medium">
            {t("levels.for", { level: next.name })}
            {next.ready ? <Badge>{t("levels.ready")}</Badge> : null}
          </h3>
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
            <ul className="rounded-lg border bg-card">
              {next.skills.map((skill) => (
                <SkillTick
                  key={skill.id}
                  skill={skill}
                  busy={busy}
                  onTick={(done) => onTick(skill, done)}
                />
              ))}
            </ul>
          ) : null}
          {next.movedBy === "coach" ? null : (
            <p className="text-sm text-muted-foreground">
              {t(next.movedBy === "grading" ? "levels.atGrading" : "levels.byItself")}
            </p>
          )}
          {level && left ? (
            <p className="text-sm text-muted-foreground">{t("levels.notReady", { what: left })}</p>
          ) : null}
          {invite}
          {next.movedBy === "grading" && level ? (
            <Button size="touch" variant="outline" disabled={busy} onClick={() => onPass(next.id)}>
              {t("levels.pass")}
            </Button>
          ) : (
            <Button
              size="touch"
              className="h-auto min-h-11 whitespace-normal"
              variant={next.ready || !level ? "default" : "outline"}
              disabled={busy}
              onClick={() => onMove(next.id)}
            >
              {level ? t("levels.moveUp") : t("levels.giveLevel", { level: next.name })}
            </Button>
          )}
        </>
      ) : null}
      {set.kind === "levels" && !next ? <p className="text-sm">{t("levels.top")}</p> : null}
      {set.levels.length > 1 ? (
        <Field>
          <FieldLabel>{t("levels.changeLevel")}</FieldLabel>
          <Select value={level?.id ?? ""} disabled={busy} onValueChange={onMove}>
            <SelectTrigger size="touch" className="w-full">
              <SelectValue placeholder={t("levels.noLevel")} />
            </SelectTrigger>
            <SelectContent>
              {set.levels.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  <LevelMark level={one} look={set.style} />
                  {one.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      <History set={set} name={name} levels={certificates} />
    </section>
  );
}
