// One pipeline's set-up (stage 103 step 5): its name, its steps in order with what moves a card
// to each, where a card ends, who new cards go to, and (once saved) the follow-ups on each step.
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
import { useId, useState } from "react";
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
import { StepFollowUps } from "./step-follow-ups.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "useStaff"
  | "useMoves"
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
  /** A template's follow-ups, saved with the pipeline the first time. */
  followUps?: Template["steps"][number]["followUps"];
  /** A template's suggestion that the step's texts are not offers: a person is asked. */
  ownMatter?: boolean;
}

export interface Draft {
  id?: string;
  name: string;
  steps: Row[];
  ends: Row[];
  newCardsGoTo: string;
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
  return {
    name: taken.includes(template.name) ? `${template.name} 2` : template.name,
    steps: template.steps.map((s) =>
      fresh({
        name: s.name,
        movesOn: moveOf(s.move),
        quietDays: s.quietDays ?? 0,
        ...(s.followUps ? { followUps: s.followUps } : {}),
        ...(s.ownMatter ? { ownMatter: true } : {}),
      }),
    ),
    ends: template.ends.map((s) => fresh({ name: s.name, movesOn: moveOf(s.move), type: s.type })),
    newCardsGoTo: "",
  };
}

export function draftOf(pipeline: PipelineSummary): Draft {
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
  };
}

/** The whole pipeline as the host saves it. */
export function saveInput(draft: Draft): PipelineSaveInput {
  return {
    ...(draft.id ? { id: draft.id } : {}),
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
}: {
  rows: Row[];
  ends: boolean;
  moves: readonly Move[];
  words: PipelinesWords;
  onChange: (rows: Row[]) => void;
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
                onClick={() => onChange(rows.filter((_, at) => at !== i))}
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

export function PipelineEdit({
  pipelines,
  texts,
  draft: start,
  taken,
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
  onBack: () => void;
  /** Saved: the pipeline as the host holds it now. */
  onSaved: (saved: PipelineSummary | null) => void;
}) {
  const staff = pipelines.useStaff();
  const moves = pipelines.useMoves();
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

  const formId = useId();
  const change = (more: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...more }));
    setDirty(true);
    setRefused(null);
  };
  const why =
    missing(draft) ||
    (taken.some((n) => n === draft.name.trim() && n !== savedAs.name)
      ? "Another pipeline has that name"
      : "");

  const suggested = draft.id ? [] : draft.steps.filter((s) => s.ownMatter);

  async function onSave(notOffers = false) {
    setRefused(null);
    setAsking(false);
    try {
      // A step taken out is removed first, as the person's own act; the rest is then saved.
      const kept = new Set([...draft.steps, ...draft.ends].map((s) => s.id));
      for (const gone of [...savedAs.steps, ...savedAs.ends]) {
        if (gone.id && !kept.has(gone.id)) await removeStep.mutateAsync({ stepId: gone.id });
      }
      const saved = await save.mutateAsync(saveInput(draft));
      // A starter's follow-ups, saved once with the new pipeline: texts still wait for a person
      // to send unless the business has switched that off.
      if (!draft.id) {
        const open = saved.steps.filter((s) => s.type === "open");
        for (const [i, row] of draft.steps.entries()) {
          const step = open[i];
          const own = notOffers && !!row.ownMatter;
          if (!step || (!row.followUps?.length && !own)) continue;
          await savePlan.mutateAsync({
            key: stepPlanKey(step.id),
            items: (row.followUps ?? []).map((f, at) => ({
              id: `f${at + 1}`,
              after: f.after,
              kind: f.kind,
              words: f.words,
            })),
            stopOnReply: true,
            // Only what the person just said: a template never marks a step's texts by itself.
            marketing: !own,
          });
        }
      }
      const summary: PipelineSummary = { ...saved, open: 0 };
      const next = draftOf(summary);
      setDraft(next);
      setSavedAs(next);
      setDirty(false);
      onSaved(summary);
    } catch (error) {
      const refusal = refusalOf(error);
      setRefused(
        refusal?.code === "conflict" && refusal.message
          ? refusal.message
          : "The pipeline could not be saved. Try again soon.",
      );
    }
  }

  const users = staff.data?.items ?? [];
  return (
    <div className="flex flex-col">
      <PageHeader
        title={savedAs.id ? savedAs.name : draft.name.trim() || "New pipeline"}
        back={
          <PageBack onClick={onBack}>
            <PageBackMark />
            {words.title}
          </PageBack>
        }
        tabs={
          savedAs.id ? (
            <Tabs value={tab} onValueChange={(next) => setTab(next as "steps" | "followUps")}>
              <TabsList variant="line">
                <TabsTrigger value="steps">Steps</TabsTrigger>
                <TabsTrigger value="followUps">Follow-ups</TabsTrigger>
              </TabsList>
            </Tabs>
          ) : undefined
        }
      />
      {tab === "followUps" && savedAs.id ? (
        <StepFollowUps
          pipelines={pipelines}
          texts={texts}
          words={words}
          steps={savedAs.steps}
          ends={savedAs.ends.map((e) => e.name)}
          staff={users}
          onQuietDays={async (stepId, quietDays) => {
            const next = {
              ...savedAs,
              steps: savedAs.steps.map((s) => (s.id === stepId ? { ...s, quietDays } : s)),
            };
            const saved = await save.mutateAsync(saveInput(next));
            const now = draftOf({ ...saved, open: 0 });
            setSavedAs(now);
            if (!dirty) setDraft(now);
            onSaved({ ...saved, open: 0 });
          }}
        />
      ) : (
        <>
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
            {refused && <FieldError>{refused}</FieldError>}
          </div>
          <div
            className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background px-4 py-3 sm:px-6"
            data-cos="part:pipelines.saveBar"
          >
            <span className="text-sm text-muted-foreground" data-cos="part:pipelines.missing">
              {dirty ? "Not saved" : ""}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="outline" onClick={onBack}>
                Cancel
              </Button>
              <Button
                type="submit"
                form={formId}
                disabled={!dirty || save.isPending || savePlan.isPending}
              >
                Save pipeline
              </Button>
            </div>
          </div>
        </>
      )}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are these texts offers?</AlertDialogTitle>
            <AlertDialogDescription>
              The follow-up texts on {suggested.map((s) => s.name).join(", ")} look like they are
              about the person's own enquiry, quote or job. A text like that needs no yes to offers
              by text. A text that sells something does.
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
