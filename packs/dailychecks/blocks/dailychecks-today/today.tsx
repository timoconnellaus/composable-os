// Today's checklists (ADR 0651; rebuilt in stage 86 step 2 as a day's-work screen): the
// checklists done on their own (opening, closing, cleaning) that are due today and that the
// viewer may do. Each says how far it has got and when it is due, then its steps as rows with a
// tick: one tap ticks a step done, the same tap again clears it. "Not done" is the rare way, a
// small button at the row's end that opens the one note box, under that row only, asking why. A
// step that needs a note to be ticked done opens the same box when ticked. Whoever ticks a step
// ticks it as themselves (the owner, 2026-12-02); whoever ticks the last step finishes it, and a
// finished one never changes.
//
// The host decides everything here: what is due, who may do it (`canTick`), whether a step needs
// a note, when it is finished. This shows its answer and its refusals.
//
// What someone writes on a step and why it was not done are private: kept only in this screen's
// state, sent with `forgetAfter` (never in a URL, storage or a query's key), cleared when the
// page is left, and read again when the browser brings it back.
//
// Words from the pack's message file (U32), the product's glossary given by the admin.
import { formatClock, type Glossary, translator } from "@composable-os/client";
import {
  type DailyChecksHooks,
  type DayItem,
  dayRefusal,
  forgetAfter,
  messages,
  stepsOf,
} from "@composable-os/pack-dailychecks/client";
import { useId, useMemo, useState } from "react";
import overrides from "../../messages/dailychecks.ts";
import { Button } from "../ui-button/button.tsx";
import { Card } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { Tick } from "../ui-tick/tick.tsx";
import { WorkFlag, WorkList, WorkRow } from "../ui-work-row/work-row.tsx";

export type TodayHooks = Pick<DailyChecksHooks, "useToday" | "useTick" | "useDone">;

type T = ReturnType<typeof translator<typeof messages>>;
type Step = ReturnType<typeof stepsOf>[number];

/** The one note box open in a checklist: on which step, and what it asks. */
interface Box {
  step: number;
  /** `why`: why it was not done. `note`: the note a step needs to be ticked done. */
  asks: "why" | "note";
  text: string;
}

/** A refusal's words, by its kind, from the message file. */
function refusalWords(t: T, error: unknown): { kind: string; words: string } {
  const { kind } = dayRefusal(error);
  const key = `refusal.${kind}`;
  return {
    kind,
    words: key in messages ? t(key as keyof typeof messages) : t("refusal.other"),
  };
}

/** A step's tick that stands: done or not done, never one that was cleared. */
const standing = (step: Step) => (step.tick && step.tick.state !== "cleared" ? step.tick : null);

export function TodaysChecklists({
  dailychecks,
  glossary,
  only,
}: {
  dailychecks: TodayHooks;
  /** The product's terms, given by the admin. */
  glossary?: Glossary;
  /** One checklist (its template's id), drawn bare: for a sheet that already names it. */
  only?: string;
}) {
  const t = useMemo(
    () => translator(messages, { ...(glossary ? { glossary } : {}), overrides }),
    [glossary],
  );
  const answer = dailychecks.useToday();
  const [hidden, setHidden] = useState(false);
  const [epoch, setEpoch] = useState(0);
  useForgetOnLeave(
    () => {
      setHidden(true);
      setEpoch((e) => e + 1);
    },
    () => void Promise.resolve(answer.refetch?.()).then(() => setHidden(false)),
  );
  const data = hidden ? undefined : answer.data;
  const items = data ? (only ? data.items.filter((i) => i.template.id === only) : data.items) : [];
  const refused = answer.error ? refusalWords(t, answer.error) : null;
  return (
    <section className="grid gap-4" aria-label={t("today.label")}>
      {answer.isPending || hidden ? (
        <p aria-busy="true" className="text-sm text-muted-foreground">
          {t("today.loading")}
        </p>
      ) : null}
      {refused ? <FieldError data-refusal={refused.kind}>{refused.words}</FieldError> : null}
      {data && !items.length ? (
        <EmptyState
          data-empty="today"
          title={only ? t("today.gone.title") : t("today.empty.title")}
          description={only ? t("today.gone.help") : t("today.empty.help")}
        />
      ) : null}
      {data
        ? items.map((item) => (
            <DayChecklist
              key={`${item.template.id}:${epoch}`}
              t={t}
              hooks={dailychecks}
              item={item}
              zone={data.zone}
              you={data.you}
              youManage={data.youManage}
              bare={Boolean(only)}
              refetch={() => answer.refetch?.()}
            />
          ))
        : null}
    </section>
  );
}

function DayChecklist({
  t,
  hooks,
  item,
  zone,
  you,
  youManage,
  bare,
  refetch,
}: {
  t: T;
  hooks: TodayHooks;
  item: DayItem;
  zone: string;
  you: string;
  youManage: boolean;
  bare: boolean;
  refetch: () => unknown;
}) {
  const id = useId();
  const tick = hooks.useTick();
  const done = hooks.useDone();
  const [box, setBox] = useState<Box | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [refusal, setRefusal] = useState<{
    step: number | null;
    kind: string;
    words: string;
  } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const busy = tick.isPending || done.isPending;
  const steps = stepsOf(item);
  const name = item.template.name;
  const ticked = steps.filter((s) => standing(s)?.done).length;
  // Someone else's tick is changed only by whoever manages checklists (the host refuses it).
  const mayChange = (step: Step) => {
    const now = standing(step);
    return item.canTick && (!now || now.by === you || youManage);
  };
  const requiredLeft = steps.some((s) => s.required && !standing(s));
  const anyLeft = steps.some((s) => !standing(s));

  async function act(step: number | null, what: () => Promise<unknown>, words: string | null) {
    setRefusal(null);
    setSaid(null);
    setSaving(step);
    try {
      await what();
      setSaid(words);
      setBox(null);
    } catch (error) {
      setRefusal({ step, ...refusalWords(t, error) });
    }
    setSaving(null);
    await refetch();
  }

  const send = (position: number, state: "done" | "not_done" | "clear", words = "") =>
    act(
      position,
      () =>
        forgetAfter(tick, {
          template: item.template.id,
          date: item.date,
          step: position,
          state,
          ...(state === "done" && words.trim() ? { note: words.trim() } : {}),
          ...(state === "not_done" && words.trim() ? { why: words.trim() } : {}),
        }),
      null,
    );

  const run = item.run;
  const finished =
    run?.state === "done" && run.closedAt
      ? t(item.late ? "today.finishedLate" : "today.finished", {
          time: formatClock(run.closedAt, zone),
          name: run.closedByName ?? "",
        })
      : null;
  const count = t("today.count", { done: ticked, total: steps.length });
  const due = item.dueAt ? t("today.due", { time: formatClock(item.dueAt, zone) }) : null;

  const body = (
    <>
      <header className="grid gap-0.5 px-4 pt-3 pb-2">
        {bare ? null : (
          <h3 id={`${id}-name`} className="font-semibold">
            {name}
          </h3>
        )}
        <p className="text-sm text-muted-foreground" data-checklist-state={item.state}>
          {finished ? (
            <span data-finished="true">{finished}</span>
          ) : item.state === "missed" ? (
            <WorkFlag>{t("today.missed")}</WorkFlag>
          ) : (
            <>
              {[count, due].filter(Boolean).join(" · ")}
              {item.late ? (
                <>
                  {" · "}
                  <WorkFlag data-late="true">{t("today.pastDue")}</WorkFlag>
                </>
              ) : null}
            </>
          )}
        </p>
        {run?.closedWhy ? (
          <p className="text-xs text-muted-foreground">
            {t("today.closedWhy", { why: run.closedWhy })}
          </p>
        ) : null}
      </header>
      <WorkList aria-label={t("today.steps", { name })} className="border-t">
        {steps.map((step) => {
          const now = standing(step);
          const editable = mayChange(step);
          const open = box?.step === step.position ? box : null;
          const detail: React.ReactNode[] = [];
          if (step.missed) detail.push(<WorkFlag key="missed">{t("step.missed")}</WorkFlag>);
          if (now && !now.done) {
            detail.push(
              <WorkFlag key="not">
                {now.why ? t("step.notDoneWhy", { why: now.why }) : t("step.notDone")}
              </WorkFlag>,
            );
          }
          if (now) {
            detail.push(t("step.by", { name: now.byName ?? "", time: formatClock(now.at, zone) }));
            if (now.note) detail.push(t("step.note", { note: now.note }));
            else if (now.withheld) detail.push(t("step.withheld"));
          } else if (!step.required && !step.missed) detail.push(t("step.optional"));
          const rowRefusal = refusal?.step === step.position ? refusal : null;
          return (
            <StepRows key={step.position}>
              <WorkRow
                data-step={step.position}
                data-ticked={now ? (now.done ? "done" : "not_done") : undefined}
                data-missed={step.missed ? "true" : undefined}
                title={step.text}
                wrap
                quiet={Boolean(now?.done)}
                detail={
                  detail.length ? (
                    <span data-tick-label={now ? "true" : undefined}>
                      {detail.map((part, index) => (
                        // The parts of one line, never reordered.
                        // biome-ignore lint/suspicious/noArrayIndexKey: see above
                        <span key={index}>
                          {index > 0 ? " · " : null}
                          {part}
                        </span>
                      ))}
                    </span>
                  ) : undefined
                }
                control={
                  <Tick
                    checked={Boolean(now?.done)}
                    label={
                      now?.done
                        ? t("step.untick", { step: step.text })
                        : t("step.tick", { step: step.text })
                    }
                    disabled={!editable || busy}
                    busy={saving === step.position}
                    onCheckedChange={(checked) => {
                      if (!checked) void send(step.position, "clear");
                      else if (step.asksNote) {
                        setRefusal(null);
                        setBox({ step: step.position, asks: "note", text: "" });
                      } else void send(step.position, "done");
                    }}
                  />
                }
                action={
                  !editable || now?.done || open ? undefined : now ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground max-sm:h-11"
                      disabled={busy}
                      aria-label={t("step.untick", { step: step.text })}
                      onClick={() => void send(step.position, "clear")}
                    >
                      {t("step.clear")}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground max-sm:h-11"
                      disabled={busy}
                      aria-label={t("step.markNotDoneLabel", { step: step.text })}
                      onClick={() => {
                        setRefusal(null);
                        setBox({ step: step.position, asks: "why", text: "" });
                      }}
                    >
                      {t("step.markNotDone")}
                    </Button>
                  )
                }
              />
              {open || rowRefusal ? (
                <li className="grid gap-2 px-4 pt-1 pb-3 sm:pl-16" data-step-box={step.position}>
                  {open ? (
                    <form
                      className="grid gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void send(open.step, open.asks === "why" ? "not_done" : "done", open.text);
                      }}
                    >
                      <Field className="gap-1">
                        <FieldLabel htmlFor={`${id}-box`}>
                          {open.asks === "why" ? t("step.why.label") : t("step.note.label")}
                        </FieldLabel>
                        <Input
                          id={`${id}-box`}
                          value={open.text}
                          maxLength={open.asks === "why" ? 500 : 1000}
                          autoComplete="off"
                          autoFocus
                          className="max-sm:h-11"
                          onChange={(e) => setBox({ ...open, text: e.target.value })}
                        />
                      </Field>
                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          size="sm"
                          className="max-sm:h-11"
                          disabled={busy || !open.text.trim()}
                          aria-busy={busy}
                          aria-label={
                            open.asks === "why"
                              ? t("step.saveLabel", { step: step.text })
                              : t("step.saveNoteLabel", { step: step.text })
                          }
                        >
                          {t("step.save")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="max-sm:h-11"
                          onClick={() => setBox(null)}
                        >
                          {t("step.cancel")}
                        </Button>
                      </div>
                    </form>
                  ) : null}
                  {rowRefusal ? (
                    <FieldError data-refusal={rowRefusal.kind}>{rowRefusal.words}</FieldError>
                  ) : null}
                </li>
              ) : null}
            </StepRows>
          );
        })}
      </WorkList>
      {item.canTick && !requiredLeft && anyLeft ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-3">
          <Button
            type="button"
            variant="outline"
            className="max-sm:h-11"
            disabled={busy}
            aria-busy={busy}
            aria-label={t("today.finishLabel", { name })}
            onClick={() =>
              act(
                null,
                () => forgetAfter(done, { template: item.template.id, date: item.date }),
                t("today.said.finished"),
              )
            }
          >
            {t("today.finish")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("today.finishHelp")}</p>
        </div>
      ) : null}
      {said ? (
        <p role="status" className="px-4 pb-3 text-xs text-muted-foreground">
          {said}
        </p>
      ) : null}
      {refusal && refusal.step === null ? (
        <FieldError className="px-4 pb-3" data-refusal={refusal.kind}>
          {refusal.words}
        </FieldError>
      ) : null}
    </>
  );
  const shared = {
    "data-day-checklist": item.template.id,
    "data-state": item.state,
  };
  return bare ? (
    <article aria-label={name} className="-mx-4 grid" {...shared}>
      {body}
    </article>
  ) : (
    <Card className="gap-0 py-0">
      <article aria-labelledby={`${id}-name`} className="grid" {...shared}>
        {body}
      </article>
    </Card>
  );
}

/** A step's row and, under it, its note box: two items of the one list. */
function StepRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
