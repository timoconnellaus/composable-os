// Goals on the web (stage 172): what a person is going for, in words or as a number in a lift or a
// test, with how far along they are, and the ones they reached. Set by them or their coach, seen
// by the two of them.

import {
  aimsOf,
  dayWords,
  type GoalIn,
  type GoalShown,
  newKey,
  type ProgramsHooks,
  type ProgressOut,
  type ResultTyped,
  type TestShown,
  typedOf,
  valueTyped,
  whyNot,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { FormDialog, MeasureInputs } from "./result-dialog.tsx";

export function GoalsCard({
  programs,
  personId,
  today,
  progress,
  tests,
  read,
  reread,
}: {
  programs: Pick<ProgramsHooks, "useGoalWrites">;
  personId?: string | undefined;
  today: string;
  progress: ProgressOut | undefined;
  tests: readonly TestShown[];
  read: ReturnType<ProgramsHooks["useGoals"]>;
  reread: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<{ goal: GoalShown | null; key: string } | null>(null);
  const theirs = Boolean(personId);
  const goals = read.data?.goals ?? [];
  const reached = goals.filter((g) => g.reachedOn);
  const row = (goal: GoalShown) => (
    <GoalRow
      key={goal.id}
      goal={goal}
      today={today}
      onChange={() => setEditing({ goal, key: goal.id })}
    />
  );
  return (
    <Card data-cos="part:programs.goals">
      <CardHeader>
        <CardTitle>{t("gym.results.goals")}</CardTitle>
        <CardDescription>
          {t(theirs ? "gym.results.onlyTheyAndCoach" : "gym.results.onlyYouAndCoach")}
        </CardDescription>
        <CardAction>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setEditing({ goal: null, key: newKey() })}
          >
            {t("gym.results.addGoal")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {read.error ? <FieldError>{t("gym.results.notLoaded")}</FieldError> : null}
        {!read.data && !read.error ? <PageSkeleton inPage shape="list" label="goals" /> : null}
        {read.data && !goals.length ? (
          <EmptyState
            title={t("gym.results.noGoals")}
            description={t(theirs ? "gym.results.noGoalsTheirs" : "gym.results.noGoalsLine")}
          />
        ) : null}
        {goals.length > reached.length ? (
          <ul className="grid divide-y">{goals.filter((g) => !g.reachedOn).map(row)}</ul>
        ) : null}
        {reached.length ? (
          <section className="grid gap-1">
            <h3 className="text-sm font-semibold">
              {t(theirs ? "gym.results.theyDidIt" : "gym.results.didIt")}
            </h3>
            <ul className="grid divide-y">{reached.map(row)}</ul>
          </section>
        ) : null}
      </CardContent>
      {editing ? (
        <GoalDialog
          key={editing.key}
          programs={programs}
          personId={personId}
          today={today}
          goal={editing.goal}
          newGoalKey={editing.key}
          aims={aimsOf(progress?.exercises ?? [], tests)}
          reread={reread}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Card>
  );
}

function GoalRow({
  goal,
  today,
  onChange,
}: {
  goal: GoalShown;
  today: string;
  onChange: () => void;
}) {
  const line = goal.reachedOn
    ? t("gym.results.goalReached", { day: dayWords(goal.reachedOn, today) })
    : [
        goal.percent === null
          ? null
          : goal.nowText
            ? t("gym.results.nowAt", { result: goal.nowText })
            : t("gym.results.noResult"),
        goal.by ? t("gym.results.by", { day: dayWords(goal.by, today) }) : null,
        goal.setAs === "staff" && goal.setByName
          ? t("gym.results.setBy", { name: goal.setByName })
          : null,
      ]
        .filter(Boolean)
        .join(" · ");
  return (
    <li className="flex items-center justify-between gap-4 py-2 text-sm">
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="font-medium">{goal.words}</span>
        {goal.percent === null || goal.reachedOn ? null : (
          <span
            role="progressbar"
            aria-label={goal.words}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={goal.percent}
            className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${goal.percent}%` }}
            />
          </span>
        )}
        {line ? <span className="text-muted-foreground">{line}</span> : null}
      </span>
      <Button
        size="xs"
        variant="ghost"
        aria-label={`${t("gym.results.goalChange")}, ${goal.words}`}
        onClick={onChange}
      >
        {t("gym.results.change")}
      </Button>
    </li>
  );
}

function GoalDialog({
  programs,
  personId,
  today,
  goal,
  newGoalKey,
  aims,
  reread,
  onClose,
}: {
  programs: Pick<ProgramsHooks, "useGoalWrites">;
  personId?: string | undefined;
  today: string;
  goal: GoalShown | null;
  newGoalKey: string;
  aims: ReturnType<typeof aimsOf>;
  reread: () => Promise<void>;
  onClose: () => void;
}) {
  const id = useId();
  const writes = programs.useGoalWrites(personId);
  const [kind, setKind] = useState<"number" | "words">(
    goal ? goal.kind : aims.length ? "number" : "words",
  );
  const [words, setWords] = useState(goal?.kind === "words" ? goal.words : "");
  const [aimId, setAimId] = useState(goal?.exerciseId ?? goal?.testId ?? "");
  const aim = aims.find((a) => a.id === aimId);
  const measure = goal?.measure ?? aim?.measure;
  const [typed, setTyped] = useState<ResultTyped>(() =>
    goal?.measure && goal.target !== null
      ? typedOf(goal.measure, goal.target)
      : { main: "", reps: "" },
  );
  const [by, setBy] = useState(goal?.by ?? "");
  const [wrong, setWrong] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
      await reread();
      onClose();
    } catch (error) {
      setProblem(whyNot(error));
      setBusy(false);
    }
  };
  const save = (values: Omit<GoalIn, "goalId" | "key">) =>
    void send(() =>
      writes.save({ ...values, ...(goal ? { goalId: goal.id } : { key: newGoalKey }) }),
    );
  const submit = () => {
    const day = by || null;
    if (kind === "words") return save({ words: words.trim(), by: day });
    if (!measure) return setProblem(t("gym.results.goalForMissing"));
    const { value, problem: bad } = valueTyped(measure, typed);
    setWrong(bad);
    if (value === null) return;
    // The number is sent only when it changed, so moving the day of a goal is never refused for it.
    if (goal) return save({ by: day, ...(value === goal.target ? {} : { target: value }) });
    save({
      by: day,
      target: value,
      ...(aim?.kind === "test" ? { testId: aimId } : { exerciseId: aimId }),
    });
  };
  return (
    <FormDialog
      title={t(goal ? "gym.results.goalChange" : "gym.results.addGoal")}
      line={goal?.kind === "number" ? goal.words : undefined}
      problem={problem}
      busy={busy}
      onSubmit={submit}
      onClose={onClose}
      aside={
        goal ? (
          <>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void send(() => writes.remove(goal.id))}
            >
              {t("gym.results.deleteGoal")}
            </Button>
            {goal.kind === "words" ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => save({ done: !goal.reachedOn })}
              >
                {goal.reachedOn
                  ? t("gym.results.goalUnmark")
                  : t(personId ? "gym.results.goalMarkTheirs" : "gym.results.goalMark")}
              </Button>
            ) : null}
          </>
        ) : null
      }
    >
      {!goal && aims.length ? (
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label={t("gym.results.goal")}
          value={kind}
          onValueChange={(next) => {
            if (next === "number" || next === "words") setKind(next);
          }}
        >
          <ToggleGroupItem value="number">{t("gym.results.goalNumber")}</ToggleGroupItem>
          <ToggleGroupItem value="words">{t("gym.results.goalInWords")}</ToggleGroupItem>
        </ToggleGroup>
      ) : null}
      {kind === "words" ? (
        <Field need="required" missing={t("gym.results.goalMissing")}>
          <FieldLabel htmlFor={`${id}-words`}>{t("gym.results.goalWords")}</FieldLabel>
          <Textarea
            id={`${id}-words`}
            maxLength={200}
            value={words}
            onChange={(e) => setWords(e.target.value)}
          />
        </Field>
      ) : (
        <>
          {goal ? null : (
            <Field need="required" missing={t("gym.results.goalForMissing")}>
              <FieldLabel htmlFor={`${id}-for`}>{t("gym.results.goalFor")}</FieldLabel>
              <Select
                value={aimId}
                onValueChange={(next) => {
                  setAimId(next);
                  setTyped({ main: "", reps: "" });
                  setWrong(null);
                }}
              >
                <SelectTrigger id={`${id}-for`} className="w-full">
                  <SelectValue placeholder={t("gym.results.goalPick")} />
                </SelectTrigger>
                <SelectContent>
                  {(["exercise", "test"] as const).map((of) => {
                    const list = aims.filter((a) => a.kind === of);
                    return list.length ? (
                      <SelectGroup key={of}>
                        <SelectLabel>
                          {t(of === "exercise" ? "gym.results.pickLift" : "gym.results.pickTest")}
                        </SelectLabel>
                        {list.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ) : null;
                  })}
                </SelectContent>
              </Select>
            </Field>
          )}
          {measure ? (
            <MeasureInputs
              key={aimId}
              measure={measure}
              label={t("gym.results.toReach")}
              typed={typed}
              onType={(next) => {
                setWrong(null);
                setTyped(next);
              }}
              error={wrong}
              missing={t("gym.results.goalNumberMissing")}
            />
          ) : null}
          {(goal?.nowText ?? aim?.best) ? (
            <p className="text-sm text-muted-foreground">
              {t("gym.results.bestSoFar", { result: goal?.nowText ?? aim?.best ?? "" })}
            </p>
          ) : null}
        </>
      )}
      <Field need="optional">
        <FieldLabel htmlFor={`${id}-by`}>{t("gym.results.byDay")}</FieldLabel>
        <Input
          id={`${id}-by`}
          type="date"
          min={goal?.by && goal.by < today ? goal.by : today}
          value={by}
          onChange={(e) => setBy(e.target.value)}
        />
      </Field>
    </FormDialog>
  );
}
