// One pipeline's set-up (stage 103 step 5): its name, its steps in order with what moves a card
// to each, where a card ends, who new cards go to, and the follow-ups on each step. The two tabs
// are one draft, saved together; a step taken out says first where its cards go.
import type { TextsHooks } from "@composable-os/client";
import {
  type BoardStep,
  BY_HAND,
  type Move,
  type PipelineSaveInput,
  type PipelineSummary,
  type PipelinesHooks,
  type PipelinesWords,
  refusalOf,
  stepPlanKey,
  type Template,
} from "@composable-os/pack-pipelines/client";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";
import { type PlanDraft, StepFollowUps } from "./step-follow-ups.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "useStaff"
  | "useMoves"
  | "useSignals"
  | "useSavePipeline"
  | "useRemoveStep"
  | "useFollowUpPlan"
  | "useSaveFollowUpPlan"
  | "useFollowUpPreview"
>;

type MovesOn = BoardStep["movesOn"];
/** The select's value for a step someone moves a card to. */
const HAND = "hand";

interface Row {
  /** Its own key on the page: a saved step's id, else made here. */
  key: string;
  id?: string;
  name: string;
  movesOn: MovesOn;
  quietDays: number;
  /** An ending: it went well (Done) or it did not (Dropped). */
  type: "won" | "lost";
  /** A template's suggestion that the step's texts are not offers: a person is asked. */
  ownMatter?: boolean;
}

export interface Draft {
  id?: string;
  name: string;
  steps: Row[];
  ends: Row[];
  newCardsGoTo: string;
  /** Chosen when it is made: a card for each person, or for each record (a quote). */
  oneCardFor: "person" | "record";
  /** Follow-ups changed and not saved yet, by the row's key. */
  plans: Record<string, PlanDraft>;
}

const fresh = (more: Partial<Row> = {}): Row => ({
  key: `new_${crypto.randomUUID()}`,
  name: "",
  movesOn: null,
  quietDays: 0,
  type: "lost",
  ...more,
});

export const blankDraft = (): Draft => ({
  name: "",
  steps: [fresh()],
  ends: [fresh({ type: "won" })],
  newCardsGoTo: "",
  oneCardFor: "person",
  plans: {},
});

/**
 * A copy of a template to make the business's own. What moves a card is named by key: one the
 * business no longer has leaves the step to be moved by hand.
 */
export function templateDraft(
  template: Template,
  taken: readonly string[],
  moves: readonly Move[],
): Draft {
  const moveOf = (key: string | undefined) =>
    (key ? moves.find((m) => m.key === key)?.id : null) ?? null;
  const plans: Record<string, PlanDraft> = {};
  const steps = template.steps.map((s) => {
    const row = fresh({
      name: s.name,
      movesOn: moveOf(s.move),
      quietDays: s.quietDays ?? 0,
      ...(s.ownMatter ? { ownMatter: true } : {}),
    });
    // Texts still wait for a person to send unless the business has switched that off.
    if (s.followUps?.length) {
      plans[row.key] = {
        items: s.followUps.map((f, at) => ({
          id: `f${at + 1}`,
          after: f.after,
          kind: f.kind,
          words: f.words,
        })),
        stopOnReply: true,
      };
    }
    return row;
  });
  return {
    name: taken.includes(template.name) ? `${template.name} 2` : template.name,
    oneCardFor: template.oneCardFor,
    plans,
    steps,
    ends: template.ends.map((s) => fresh({ name: s.name, movesOn: moveOf(s.move), type: s.type })),
    newCardsGoTo: "",
  };
}

export function draftOf(pipeline: Omit<PipelineSummary, "open" | "onSteps">): Draft {
  const row = (s: BoardStep): Row => ({
    key: s.id,
    id: s.id,
    name: s.name,
    movesOn: s.movesOn,
    quietDays: s.quietDays,
    type: s.type === "won" ? "won" : "lost",
  });
  return {
    id: pipeline.id,
    name: pipeline.name,
    steps: pipeline.steps.filter((s) => s.type === "open").map(row),
    ends: pipeline.steps.filter((s) => s.type !== "open").map(row),
    newCardsGoTo: pipeline.newCardsGoTo ?? "",
    oneCardFor: pipeline.oneCardFor,
    plans: {},
  };
}

/** The whole pipeline as the host saves it. */
export function saveInput(draft: Draft): PipelineSaveInput {
  return {
    ...(draft.id ? { id: draft.id } : { oneCardFor: draft.oneCardFor }),
    name: draft.name.trim(),
    steps: draft.steps.map((s) => ({
      ...(s.id ? { id: s.id } : {}),
      name: s.name.trim(),
      movesOn: s.movesOn,
      quietDays: s.quietDays,
    })),
    ends: draft.ends.map((s) => ({
      ...(s.id ? { id: s.id } : {}),
      name: s.name.trim(),
      movesOn: s.movesOn,
      type: s.type,
    })),
    newCardsGoTo: draft.newCardsGoTo || null,
  };
}

/** Why a save stopped, saying what was kept: the steps are saved before their follow-ups. */
function refusedWords(at: "remove" | "steps" | "followUps", error: unknown): string {
  const refusal = refusalOf(error);
  const told =
    (refusal?.code === "conflict" || refusal?.code === "invalid_input") && refusal.message
      ? refusal.message
      : null;
  if (at === "followUps") {
    return refusal?.code === "forbidden"
      ? "The steps are saved. Only an admin can change the follow-ups."
      : `The steps are saved, but not the follow-ups. ${told ?? "Try again soon."}`;
  }
  return refusal?.code === "forbidden"
    ? "You can't change this pipeline. Ask an admin."
    : (told ?? "The pipeline could not be saved. Try again soon.");
}

/** What the steps still need; the name is the Name field's own to ask for (ADR 1317). */
const missing = (d: Draft) =>
  !d.steps.length
    ? "Add a step"
    : [...d.steps, ...d.ends].some((s) => !s.name.trim())
      ? "Name every step"
      : !d.ends.length
        ? "Add where a card ends"
        : "";

function Rows({
  rows,
  ends,
  moves,
  words,
  onChange,
  onRemove,
}: {
  rows: Row[];
  ends: boolean;
  moves: readonly Move[];
  words: PipelinesWords;
  onChange: (rows: Row[]) => void;
  onRemove: (row: Row) => void;
}) {
  const set = (i: number, more: Partial<Row>) =>
    onChange(rows.map((r, at) => (at === i ? { ...r, ...more } : r)));
  const swap = (i: number, j: number) => {
    const next = [...rows];
    const [a, b] = [next[i], next[j]];
    if (!a || !b) return;
    next[i] = b;
    next[j] = a;
    onChange(next);
  };
  const what = ends ? "Ending" : "Step";
  return (
    <div className="grid gap-2">
      {rows.map((row, i) => {
        const named = row.name.trim() || `${what.toLowerCase()} ${i + 1}`;
        return (
          <div
            key={row.key}
            className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)_auto]"
            data-cos={ends ? "row:pipelines.ending" : "row:pipelines.step"}
          >
            <span className="text-sm text-muted-foreground tabular-nums">{ends ? "" : i + 1}</span>
            <Input
              aria-label={`${what} ${i + 1}`}
              placeholder={ends ? words.endingHint : "Step name"}
              value={row.name}
              onChange={(e) => set(i, { name: e.target.value })}
            />
            <div className="col-span-2 col-start-2 flex min-w-0 flex-col gap-2 sm:col-span-1 sm:col-start-3 sm:flex-row">
              <Select
                value={row.movesOn ?? HAND}
                onValueChange={(v) => set(i, { movesOn: v === HAND ? null : v })}
              >
                <SelectTrigger className="w-full min-w-0" aria-label={`A card moves to ${named}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={HAND}>{BY_HAND}</SelectItem>
                  {moves.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {ends && (
                <Select
                  value={row.type}
                  onValueChange={(v) => set(i, { type: v === "won" ? "won" : "lost" })}
                >
                  <SelectTrigger
                    className="w-full sm:w-32 sm:shrink-0"
                    aria-label={`${named} counts as`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="won">{words.won}</SelectItem>
                    <SelectItem value="lost">{words.lost}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="col-start-3 row-start-1 flex sm:col-start-4">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${named} up`}
                disabled={i === 0}
                onClick={() => swap(i, i - 1)}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${named} down`}
                disabled={i === rows.length - 1}
                onClick={() => swap(i, i + 1)}
              >
                <ArrowDownIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${named}`}
                disabled={rows.length === 1}
                onClick={() => onRemove(row)}
              >
                <XIcon />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Taking out a step in use: what stops, and where its cards go. */
function RemoveStep({
  pipelines,
  row,
  ending,
  cards,
  plan,
  targets,
  onClose,
  onRemove,
}: {
  pipelines: Pick<Hooks, "useFollowUpPlan">;
  row: Row;
  ending: boolean;
  /** Open cards on it. An ending's are not counted: it may have some from long ago. */
  cards: number;
  /** Its follow-ups as changed here, when they were. */
  plan: PlanDraft | undefined;
  targets: Row[];
  onClose: () => void;
  onRemove: (moveCardsTo: string) => void;
}) {
  const [to, setTo] = useState(targets[0]?.id ?? "");
  const saved = pipelines.useFollowUpPlan(row.id && !ending ? stepPlanKey(row.id) : null);
  const followUps = (plan ?? saved.data)?.items.length ?? 0;
  const said = [
    ending || !cards ? "" : `${cards} ${cards === 1 ? "card is" : "cards are"} on this step.`,
    followUps ? `Its ${followUps} ${followUps === 1 ? "follow-up" : "follow-ups"} will stop.` : "",
    targets.length
      ? ""
      : `Add another ${ending ? "ending" : "step"} and save the pipeline first, so its cards can move.`,
  ].filter(Boolean);
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {row.name.trim() || "this step"}?</AlertDialogTitle>
          {said.length > 0 && <AlertDialogDescription>{said.join(" ")}</AlertDialogDescription>}
        </AlertDialogHeader>
        {targets.length > 0 && (
          <Field>
            <FieldLabel>{ending || cards !== 1 ? "Move its cards to" : "Move it to"}</FieldLabel>
            <Select value={to} onValueChange={setTo}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {targets.map((s) => (
                  <SelectItem key={s.key} value={s.id ?? ""}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{ending ? "Keep ending" : "Keep step"}</AlertDialogCancel>
          {to && (
            <AlertDialogAction variant="destructive" onClick={() => onRemove(to)}>
              {ending ? "Remove ending" : "Remove step"}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function PipelineEdit({
  pipelines,
  texts,
  draft: start,
  taken,
  onSteps,
  words,
  onBack,
  onSaved,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  words: PipelinesWords;
  draft: Draft;
  /** The names the other pipelines have. */
  taken: readonly string[];
  /** Open cards on each saved step, by its id. */
  onSteps: Readonly<Record<string, number>>;
  onBack: () => void;
  /** Something was saved: the list reads again. */
  onSaved: () => void;
}) {
  const staff = pipelines.useStaff();
  const moves = pipelines.useMoves();
  const signals = pipelines.useSignals();
  const save = pipelines.useSavePipeline();
  const removeStep = pipelines.useRemoveStep();
  // A template's steps whose texts it suggests are not offers: a person says so, or they are.
  const [asking, setAsking] = useState(false);
  const savePlan = pipelines.useSaveFollowUpPlan();
  const [draft, setDraft] = useState(start);
  const [dirty, setDirty] = useState(!start.id);
  const [tab, setTab] = useState<"steps" | "followUps">("steps");
  const [refused, setRefused] = useState<string | null>(null);
  const [savedAs, setSavedAs] = useState(start);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState<{ row: Row; ending: boolean } | null>(null);
  // Where a removed step's cards go, by the step's id; and the steps already removed, so a save
  // that failed part of the way does not ask for one again.
  const [moveCardsTo, setMoveCardsTo] = useState<Record<string, string>>({});
  const gone = useRef(new Set<string>());
  // The follow-ups the host already holds as they are here: not sent again with the next save.
  const sent = useRef(new Set<PlanDraft>());
  // Nothing on the page can change while a save is on its way.
  const [saving, setSaving] = useState(false);

  const formId = useId();
  const change = (more: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...more }));
    setDirty(true);
    setSaved(false);
    setRefused(null);
  };
  const takeOut = (row: Row, ending: boolean, to?: string) => {
    setRemoving(null);
    const id = row.id;
    if (id) {
      // Cards sent to this step by an earlier removal go on to where its own go.
      setMoveCardsTo((all) => ({
        ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v === id && to ? to : v])),
        ...(to ? { [id]: to } : {}),
      }));
    }
    change(
      ending
        ? { ends: draft.ends.filter((s) => s.key !== row.key) }
        : { steps: draft.steps.filter((s) => s.key !== row.key) },
    );
  };
  /** A step the host would not remove is on the page again, where it was. */
  const putBack = (id: string) => {
    const back = (rows: Row[], were: Row[]) => {
      const at = were.findIndex((s) => s.id === id);
      const row = were[at];
      if (!row) return rows;
      // After the nearest step before it that is still on the page: others may be out as well.
      const before = were.slice(0, at).map((s) => s.id);
      const after = rows.findLastIndex((s) => s.id && before.includes(s.id)) + 1;
      return [...rows.slice(0, after), row, ...rows.slice(after)];
    };
    setDraft((d) => ({
      ...d,
      steps: back(d.steps, savedAs.steps),
      ends: back(d.ends, savedAs.ends),
    }));
    setMoveCardsTo(({ [id]: _, ...others }) => others);
  };
  const remove = (row: Row, ending: boolean) => {
    const sentHere = Object.values(moveCardsTo).includes(row.id ?? "");
    if (row.id && (ending || onSteps[row.id] || sentHere)) setRemoving({ row, ending });
    else takeOut(row, ending);
  };
  const why =
    missing(draft) ||
    (taken.some((n) => n === draft.name.trim() && n !== savedAs.name)
      ? "Another pipeline has that name"
      : "");

  const suggested = draft.id
    ? []
    : draft.steps.filter((s) => s.ownMatter && draft.plans[s.key]?.marketing === undefined);

  async function onSave(notOffers = false) {
    setRefused(null);
    setAsking(false);
    // What the person just said of a template's texts: a template never marks them by itself.
    const plans = { ...draft.plans };
    for (const row of suggested) {
      const plan = plans[row.key];
      if (plan || notOffers) {
        plans[row.key] = {
          ...(plan ?? { items: [], stopOnReply: true }),
          marketing: !notOffers,
        };
      }
    }
    setSaving(true);
    // How far the save got, so a refusal says what was kept.
    let at: "remove" | "steps" | "followUps" = "remove";
    let current: string | undefined;
    let removed = false;
    try {
      // A step taken out is removed first, as the person's own act; the rest is then saved.
      const kept = new Set([...draft.steps, ...draft.ends].map((s) => s.id));
      for (const { id } of [...savedAs.steps, ...savedAs.ends]) {
        if (!id || kept.has(id) || gone.current.has(id)) continue;
        current = id;
        const to = moveCardsTo[id];
        try {
          await removeStep.mutateAsync({ stepId: id, ...(to ? { moveCardsTo: to } : {}) });
        } catch (error) {
          // Already gone: an earlier answer was lost on its way back.
          if (refusalOf(error)?.code !== "not_found") throw error;
        }
        gone.current.add(id);
        removed = true;
      }
      at = "steps";
      const held = draftOf(await save.mutateAsync(saveInput(draft)));
      // The rows keep their keys, so the follow-ups changed here stay on their steps. They stay in
      // the draft after they are saved: they are what the host holds.
      const keyed = (rows: Row[], were: Row[]) =>
        rows.map((row, i) => ({ ...row, key: were[i]?.key ?? row.key }));
      const next: Draft = {
        ...held,
        steps: keyed(held.steps, draft.steps),
        ends: keyed(held.ends, draft.ends),
        plans,
      };
      setDraft(next);
      setSavedAs(next);
      setMoveCardsTo({});
      at = "followUps";
      for (const { key, id } of next.steps) {
        const plan = plans[key];
        if (!plan || !id || sent.current.has(plan)) continue;
        await savePlan.mutateAsync({ key: stepPlanKey(id), ...plan });
        sent.current.add(plan);
      }
      setDirty(false);
      setSaved(true);
    } catch (error) {
      if (at === "remove" && current) putBack(current);
      const words = refusedWords(at, error);
      setRefused(removed && at !== "followUps" ? `A step is removed. ${words}` : words);
    } finally {
      setSaving(false);
      // Read again however far it got: a step may be gone and the rest not saved.
      onSaved();
    }
  }

  const users = staff.data?.items ?? [];
  return (
    <div className="flex flex-col">
      <PageHeader
        title={savedAs.id ? savedAs.name : draft.name.trim() || "New pipeline"}
        back={
          <PageBack onClick={() => !saving && onBack()} aria-disabled={saving}>
            <PageBackMark />
            {words.title}
          </PageBack>
        }
        tabs={
          <Tabs value={tab} onValueChange={(next) => setTab(next as "steps" | "followUps")}>
            <TabsList variant="line">
              <TabsTrigger value="steps">Steps</TabsTrigger>
              <TabsTrigger value="followUps">Follow-ups</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      <fieldset disabled={saving} className="contents">
        {tab === "followUps" && (
          <StepFollowUps
            pipelines={pipelines}
            texts={texts}
            words={words}
            perRecord={draft.oneCardFor === "record"}
            steps={draft.steps}
            signals={signals.data?.items ?? []}
            moves={moves.data?.items ?? []}
            ends={draft.ends.map((e) => e.name.trim()).filter(Boolean)}
            staff={users}
            drafts={draft.plans}
            onPlan={(key, plan) => change({ plans: { ...draft.plans, [key]: plan } })}
            onQuietDays={(key, quietDays) =>
              change({ steps: draft.steps.map((s) => (s.key === key ? { ...s, quietDays } : s)) })
            }
          />
        )}
        {/* One form for both tabs: the name and the steps stay on the page, out of sight. */}
        <div className={tab === "steps" ? "contents" : "hidden"}>
          <div className="grid max-w-3xl gap-6 p-4 sm:p-6">
            {/* The form holds the name alone: the rows below have buttons of their own. */}
            <Form
              id={formId}
              className="max-w-sm"
              onSubmit={(event) => {
                event.preventDefault();
                if (why) setRefused(why);
                else if (suggested.length) setAsking(true);
                else void onSave();
              }}
            >
              <Field need="required" missing="Name the pipeline">
                <FieldLabel>Name</FieldLabel>
                <Input value={draft.name} onChange={(e) => change({ name: e.target.value })} />
              </Field>
            </Form>
            <section className="grid gap-3">
              <h2 className="text-sm font-medium">Steps</h2>
              <Rows
                rows={draft.steps}
                ends={false}
                moves={moves.data?.items ?? []}
                words={words}
                onChange={(steps) => change({ steps })}
                onRemove={(row) => remove(row, false)}
              />
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => change({ steps: [...draft.steps, fresh()] })}
                >
                  <PlusIcon />
                  Add step
                </Button>
              </div>
            </section>
            <section className="grid gap-3">
              <h2 className="text-sm font-medium">Where a card ends</h2>
              <Rows
                rows={draft.ends}
                ends
                moves={moves.data?.items ?? []}
                words={words}
                onChange={(ends) => change({ ends })}
                onRemove={(row) => remove(row, true)}
              />
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => change({ ends: [...draft.ends, fresh()] })}
                >
                  <PlusIcon />
                  Add an ending
                </Button>
              </div>
            </section>
            <Field className="max-w-sm" need="optional">
              <FieldLabel>New cards go to</FieldLabel>
              <Select
                none="Whoever adds them"
                value={draft.newCardsGoTo}
                onValueChange={(newCardsGoTo) => change({ newCardsGoTo })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name || "No name"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        </div>
      </fieldset>
      {refused && (
        <div className="px-4 pb-4 sm:px-6">
          <FieldError>{refused}</FieldError>
        </div>
      )}
      <div
        className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background px-4 py-3 sm:px-6"
        data-cos="part:pipelines.saveBar"
      >
        <span
          className="text-sm text-muted-foreground"
          data-cos="part:pipelines.missing"
          aria-live="polite"
        >
          {dirty ? "Not saved" : saved ? "Saved" : ""}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" disabled={saving} onClick={onBack}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            // What is missing is said on the Steps tab, so it is shown.
            onClick={() => (!draft.name.trim() || why) && setTab("steps")}
            disabled={!dirty || saving}
          >
            Save pipeline
          </Button>
        </div>
      </div>
      {removing && (
        <RemoveStep
          key={removing.row.key}
          pipelines={pipelines}
          row={removing.row}
          ending={removing.ending}
          cards={removing.row.id ? (onSteps[removing.row.id] ?? 0) : 0}
          plan={draft.plans[removing.row.key]}
          targets={[...(removing.ending ? [] : draft.steps), ...draft.ends].filter(
            (s) => s.id && s.name.trim() && s.key !== removing.row.key,
          )}
          onClose={() => setRemoving(null)}
          onRemove={(to) => takeOut(removing.row, removing.ending, to)}
        />
      )}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are these texts offers?</AlertDialogTitle>
            <AlertDialogDescription>
              The follow-up texts on {suggested.map((s) => s.name).join(", ")} look like they are
              about the {words.person}'s own enquiry, quote or job. A text like that needs no yes to{" "}
              {words.offers}. A text that sells something does.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => void onSave(false)}>
              They are offers
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => void onSave(true)}>Not offers</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
