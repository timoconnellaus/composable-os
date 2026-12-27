// What a coach asks and when (stage 176): their clients, and the plans everyone on is asked, each
// with its day; and one opened to change its questions, how often it is due and by what time, or to
// stop it. What was sent keeps the questions it answered. The host refuses what does not fit.
import {
  DAILY_QUESTIONS_MAX,
  DUE_HOURS,
  EVERY,
  type Every,
  everyWord,
  hourWords,
  type ProgramsHooks,
  QUESTION_KINDS,
  QUESTION_WORDS_MAX,
  QUESTIONS_MAX,
  type Question,
  type QuestionKind,
  rhythmWords,
  type UpdateClient,
  type UpdateSetUp,
  updateDay,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { TodaySection } from "../ui-today/today.tsx";
import { type UpdateRow, UpdateRows } from "./update-rows.tsx";
import { wordsOf } from "./update-words.ts";
import { BackTo, BODY, type Said, Saying } from "./updates-view.tsx";

type Hooks = Pick<
  ProgramsHooks,
  "useUpdateSetUps" | "useSaveUpdateSetUp" | "useUpdatePlans" | "useSaveUpdatePlan"
>;
/** What one asks and when, as the form holds it. */
type Asking = Pick<UpdateSetUp, "every" | "day" | "hour" | "questions">;

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const statusOf = (setUp: UpdateSetUp | null | undefined) =>
  !setUp
    ? t("gym.updates.notAsked")
    : setUp.on
      ? rhythmWords(setUp)
      : `${rhythmWords(setUp)} · ${t("gym.updates.stopped")}`;

export function SetUpScreen({
  programs,
  clients,
  onBack,
  onSaved,
}: {
  programs: Hooks;
  clients: readonly UpdateClient[];
  onBack: () => void;
  onSaved: () => void;
}) {
  const plans = programs.useUpdatePlans();
  const [open, setOpen] = useState<
    { of: "client"; personId: string; name: string } | { of: "plan"; planId: string } | null
  >(null);
  const [said, setSaid] = useState<Said | null>(null);
  const saved = (setUp: UpdateSetUp, today: string) => {
    setSaid({
      message:
        setUp.on && setUp.next
          ? t("gym.updates.saved", { day: updateDay(setUp.next, today) })
          : t("gym.updates.nowStopped"),
    });
    setOpen(null);
    onSaved();
    void plans.refetch?.();
  };
  const leave = () => setOpen(null);
  if (open?.of === "client")
    return (
      <ClientSetUp
        programs={programs}
        personId={open.personId}
        name={open.name}
        onBack={leave}
        onSaved={saved}
      />
    );
  const plan = open ? plans.data?.plans.find((one) => one.planId === open.planId) : undefined;
  if (plan && plans.data)
    return (
      <PlanSetUp
        programs={programs}
        plan={plan}
        start={plans.data.start}
        onBack={leave}
        onSaved={saved}
      />
    );
  const clientRows: UpdateRow[] = clients.map((client) => ({
    id: client.personId,
    title: client.name ?? t("gym.updates.someone"),
    line: statusOf(client.setUps.find((one) => one.on) ?? client.setUps[0]),
    onPress: () => {
      setSaid(null);
      setOpen({
        of: "client",
        personId: client.personId,
        name: client.name ?? t("gym.updates.someone"),
      });
    },
  }));
  // A gym that sells no plans has none to ask everyone on, and who may not ask a plan sees none.
  const planRows: UpdateRow[] = (plans.data?.plans ?? []).map((one) => ({
    id: one.planId,
    title: one.plan ?? "",
    line: statusOf(one.setUp),
    onPress: () => {
      setSaid(null);
      setOpen({ of: "plan", planId: one.planId });
    },
  }));
  return (
    <>
      <PageHeader
        back={<BackTo label={t("gym.updates.title")} onBack={onBack} />}
        title={t("gym.updates.whoTitle")}
      />
      <div className={BODY}>
        <Saying said={said} refused={null} />
        {clientRows.length ? (
          <UpdateRows rows={clientRows} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("gym.updates.noClients")}</p>
        )}
        {planRows.length ? (
          <TodaySection
            title={t("gym.updates.plansTitle")}
            hasCount={false}
            hasAction={false}
            content={
              <>
                <p className="text-sm text-muted-foreground">{t("gym.updates.plansLine")}</p>
                <UpdateRows rows={planRows} />
              </>
            }
          />
        ) : null}
      </div>
    </>
  );
}

function ClientSetUp({
  programs,
  personId,
  name,
  onBack,
  onSaved,
}: {
  programs: Pick<Hooks, "useUpdateSetUps" | "useSaveUpdateSetUp">;
  personId: string;
  name: string;
  onBack: () => void;
  onSaved: (setUp: UpdateSetUp, today: string) => void;
}) {
  const read = programs.useUpdateSetUps({ personId });
  const save = programs.useSaveUpdateSetUp();
  const setUp = read.data ? (read.data.setUps.find((one) => one.on) ?? read.data.setUps[0]) : null;
  // One set up before they were marked as under 18 is still theirs to stop.
  if (read.data?.adult === false && !setUp?.on)
    return (
      <>
        <PageHeader
          back={<BackTo label={t("gym.updates.whoTitle")} onBack={onBack} />}
          title={t("gym.updates.askNamed", { name })}
        />
        <div className={BODY}>
          <p className="text-sm text-muted-foreground">{t("gym.updates.adultsOnly")}</p>
        </div>
      </>
    );
  return (
    <SetUpForm
      key={read.data ? "read" : "reading"}
      name={name}
      setUp={setUp ?? null}
      start={read.data?.start ?? null}
      error={read.error}
      busy={save.isPending}
      onBack={onBack}
      onSave={async (asking, on) => {
        const done = await save.mutateAsync({
          personId,
          ...(setUp ? { id: setUp.id } : {}),
          ...asking,
          on,
        });
        onSaved(done, read.data?.today ?? "");
      }}
    />
  );
}

function PlanSetUp({
  programs,
  plan,
  start,
  onBack,
  onSaved,
}: {
  programs: Pick<Hooks, "useSaveUpdatePlan" | "useUpdatePlans">;
  plan: { planId: string; plan: string | null; setUp: UpdateSetUp | null };
  start: Asking;
  onBack: () => void;
  onSaved: (setUp: UpdateSetUp, today: string) => void;
}) {
  const save = programs.useSaveUpdatePlan();
  const today = programs.useUpdatePlans().data?.today ?? "";
  return (
    <SetUpForm
      name={plan.plan ?? ""}
      setUp={plan.setUp}
      start={start}
      error={null}
      busy={save.isPending}
      onBack={onBack}
      onSave={async (asking, on) => {
        const done = await save.mutateAsync({
          planId: plan.planId,
          ...(plan.setUp ? { id: plan.setUp.id } : {}),
          ...asking,
          on,
        });
        onSaved(done, today);
      }}
    />
  );
}

/** An id of its own for a new question: it stays with it while its words change. */
const newId = (questions: readonly Question[]): string => {
  let n = questions.length + 1;
  while (questions.some((q) => q.id === `q${n}`)) n += 1;
  return `q${n}`;
};

function SetUpForm({
  name,
  setUp,
  start,
  error,
  busy,
  onBack,
  onSave,
}: {
  name: string;
  setUp: UpdateSetUp | null;
  /** What a new one starts with; null while it is read. */
  start: Asking | null;
  error: unknown;
  busy: boolean;
  onBack: () => void;
  onSave: (asking: Asking, on: boolean) => Promise<void>;
}) {
  const [asking, setAsking] = useState<Asking | null>(() => setUp ?? start);
  const [refused, setRefused] = useState<string | null>(null);
  const header = (
    <PageHeader
      back={<BackTo label={t("gym.updates.whoTitle")} onBack={onBack} />}
      title={t("gym.updates.askNamed", { name })}
      description={setUp ? t("gym.updates.askLine") : undefined}
    />
  );
  if (!asking)
    return (
      <>
        {header}
        <div className={BODY}>
          {error ? (
            <FieldError>{wordsOf(error)}</FieldError>
          ) : (
            <PageSkeleton shape="form" label={t("gym.updates.askNamed", { name })} />
          )}
        </div>
      </>
    );
  const { questions, every } = asking;
  const change = (part: Partial<Asking>) => setAsking({ ...asking, ...part });
  const changeOne = (id: string, part: Partial<Question>) =>
    change({ questions: questions.map((q) => (q.id === id ? { ...q, ...part } : q)) });
  const most = every === "day" ? DAILY_QUESTIONS_MAX : QUESTIONS_MAX;
  const save = (on: boolean) => {
    setRefused(null);
    const { day, hour } = asking;
    void onSave({ every, day, hour, questions: questions.map(clean) }, on).catch(
      (failed: unknown) => setRefused(wordsOf(failed)),
    );
  };
  return (
    <>
      {header}
      <div className={`${BODY} max-w-3xl`}>
        <Form onSubmit={() => save(true)} className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Pick
              label={t("gym.updates.howOften")}
              value={every}
              options={EVERY.map((one) => [one, everyWord(one)])}
              onPick={(one) => change({ every: one as Every })}
            />
            {every === "day" ? null : (
              <Pick
                label={t("gym.updates.dueOn")}
                value={asking.day}
                options={DAYS.map((day) => [day, t(`gym.updates.day.${day}`)])}
                onPick={(day) => change({ day: day as Asking["day"] })}
              />
            )}
            <Pick
              label={t("gym.updates.dueBy")}
              value={String(asking.hour)}
              options={DUE_HOURS.map((hour) => [String(hour), hourWords(hour)])}
              onPick={(hour) => change({ hour: Number(hour) })}
            />
          </div>
          <section className="grid gap-3">
            <h2 className="text-sm font-semibold">{t("gym.updates.questions")}</h2>
            <ol className="grid gap-3">
              {questions.map((question, i) => (
                <QuestionFields
                  key={question.id}
                  n={i + 1}
                  question={question}
                  hasPhoto={questions.some((q) => q.kind === "photo" && q.id !== question.id)}
                  only={questions.length === 1}
                  onChange={(part) => changeOne(question.id, part)}
                  onRemove={() =>
                    change({ questions: questions.filter((q) => q.id !== question.id) })
                  }
                />
              ))}
            </ol>
            {questions.length < most ? (
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="justify-self-start"
                onClick={() =>
                  change({
                    questions: [...questions, { id: newId(questions), kind: "words", words: "" }],
                  })
                }
              >
                <PlusIcon aria-hidden />
                {t("gym.updates.add")}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t(every === "day" ? "gym.updates.mostDaily" : "gym.updates.most", { count: most })}
              </p>
            )}
          </section>
          {refused ? <FieldError>{refused}</FieldError> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="touch" disabled={busy}>
              {t(
                !setUp ? "gym.updates.ask" : setUp.on ? "gym.updates.save" : "gym.updates.askAgain",
              )}
            </Button>
            {setUp?.on ? (
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={busy}
                onClick={() => save(false)}
              >
                {t("gym.updates.stop")}
              </Button>
            ) : null}
          </div>
        </Form>
      </div>
    </>
  );
}

/** A question with only what its kind has: one that was 1 to 5 leaves no ends behind. */
const clean = ({ id, kind, words, low, high, unit }: Question): Question => ({
  id,
  kind,
  words: words.trim(),
  ...(kind === "rating" && low?.trim() ? { low: low.trim() } : {}),
  ...(kind === "rating" && high?.trim() ? { high: high.trim() } : {}),
  ...((kind === "number" || kind === "body") && unit?.trim() ? { unit: unit.trim() } : {}),
});

function Pick({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: (readonly [string, string])[];
  onPick: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select value={value} onValueChange={onPick}>
        <SelectTrigger size="touch" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([key, words]) => (
            <SelectItem key={key} value={key}>
              {words}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function QuestionFields({
  n,
  question,
  hasPhoto,
  only,
  onChange,
  onRemove,
}: {
  n: number;
  question: Question;
  /** Another one asks for a photo already: an update asks for one at most. */
  hasPhoto: boolean;
  only: boolean;
  onChange: (part: Partial<Question>) => void;
  onRemove: () => void;
}) {
  const { kind } = question;
  const small = (label: string, field: "low" | "high" | "unit", max: number) => (
    <Field need="optional">
      <FieldLabel>{label}</FieldLabel>
      <Input
        className="h-11"
        maxLength={max}
        value={question[field] ?? ""}
        onChange={(event) => onChange({ [field]: event.target.value })}
      />
    </Field>
  );
  return (
    <li className="grid gap-3 rounded-md border bg-card p-4">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Field need="required" missing={t("gym.updates.questionMissing")}>
            <FieldLabel>{t("gym.updates.questionN", { n })}</FieldLabel>
            <Input
              className="h-11"
              maxLength={QUESTION_WORDS_MAX}
              value={question.words}
              onChange={(event) => onChange({ words: event.target.value })}
            />
          </Field>
          <Pick
            label={t("gym.updates.answerKind")}
            value={kind}
            options={QUESTION_KINDS.filter((one) => one !== "photo" || !hasPhoto).map((one) => [
              one,
              t(`gym.updates.kind.${one}`),
            ])}
            onPick={(one) => onChange({ kind: one as QuestionKind })}
          />
        </div>
        {only ? null : (
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label={t("gym.updates.remove", { n })}
            onClick={onRemove}
          >
            <XIcon aria-hidden />
          </Button>
        )}
      </div>
      {kind === "rating" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {small(t("gym.updates.lowWord"), "low", 30)}
          {small(t("gym.updates.highWord"), "high", 30)}
        </div>
      ) : kind === "number" || kind === "body" ? (
        <div className="grid gap-3 sm:grid-cols-2">{small(t("gym.updates.unit"), "unit", 12)}</div>
      ) : null}
    </li>
  );
}
