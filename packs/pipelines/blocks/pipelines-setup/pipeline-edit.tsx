// One pipeline's set-up (stage 103 step 5): its name, its steps in order with what moves a card
// to each, where a card ends, who new cards go to, and (once saved) the follow-ups on each step.
import type { TextsHooks } from "@composable-os/client";
import {
  type BoardStep,
  MOVES_ON,
  type PipelineSaveInput,
  type PipelineSummary,
  type PipelinesHooks,
  refusalOf,
  type STARTERS,
  stepPlanKey,
} from "@composable-os/pack-pipelines/client";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldNeed } from "../ui-field/field.tsx";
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
  "useStaff" | "useSavePipeline" | "useFollowUpPlan" | "useSaveFollowUpPlan" | "useFollowUpPreview"
>;

type Starter = (typeof STARTERS)[number];
type MovesOn = BoardStep["movesOn"];

interface Row {
  /** Its own key on the page: a saved step's id, else made here. */
  key: string;
  id?: string;
  name: string;
  movesOn: MovesOn;
  quietDays: number;
  /** An ending: it went well (Done) or it did not (Dropped). */
  type: "won" | "lost";
  /** A starter's follow-ups, saved with the pipeline the first time. */
  followUps?: Starter["steps"][number]["followUps"];
}

export interface Draft {
  id?: string;
  name: string;
  steps: Row[];
  ends: Row[];
  newCardsGoTo: string;
}

let made = 0;
const fresh = (more: Partial<Row> = {}): Row => {
  made += 1;
  return { key: `new_${made}`, name: "", movesOn: "hand", quietDays: 0, type: "lost", ...more };
};

export const blankDraft = (): Draft => ({
  name: "",
  steps: [fresh()],
  ends: [fresh({ type: "won" })],
  newCardsGoTo: "",
});

export function starterDraft(starter: Starter, taken: readonly string[]): Draft {
  return {
    name: taken.includes(starter.name) ? `${starter.name} 2` : starter.name,
    steps: starter.steps.map((s) =>
      fresh({ name: s.name, movesOn: s.movesOn, quietDays: s.quietDays, followUps: s.followUps }),
    ),
    ends: starter.ends.map((s) => fresh({ name: s.name, movesOn: s.movesOn, type: s.type })),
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

const missing = (d: Draft) =>
  !d.name.trim()
    ? "Name the pipeline"
    : !d.steps.length
      ? "Add a step"
      : [...d.steps, ...d.ends].some((s) => !s.name.trim())
        ? "Name every step"
        : !d.ends.length
          ? "Add where a card ends"
          : "";

function Rows({
  rows,
  ends,
  onChange,
}: {
  rows: Row[];
  ends: boolean;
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
            data-testid={ends ? "ending-row" : "step-row"}
          >
            <span className="text-sm text-muted-foreground tabular-nums">{ends ? "" : i + 1}</span>
            <Input
              aria-label={`${what} ${i + 1}`}
              placeholder={ends ? "Joined, Not now" : "Step name"}
              value={row.name}
              onChange={(e) => set(i, { name: e.target.value })}
            />
            <div className="col-start-2 flex min-w-0 gap-2 sm:col-start-3">
              <Select value={row.movesOn} onValueChange={(v) => set(i, { movesOn: v as MovesOn })}>
                <SelectTrigger className="w-full min-w-0" aria-label={`A card moves to ${named}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MOVES_ON.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {ends && (
                <Select
                  value={row.type}
                  onValueChange={(v) => set(i, { type: v === "won" ? "won" : "lost" })}
                >
                  <SelectTrigger className="w-32 shrink-0" aria-label={`${named} counts as`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="won">Done</SelectItem>
                    <SelectItem value="lost">Dropped</SelectItem>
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
  onBack,
  onSaved,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  draft: Draft;
  /** The names the other pipelines have. */
  taken: readonly string[];
  onBack: () => void;
  /** Saved: the pipeline as the host holds it now. */
  onSaved: (saved: PipelineSummary | null) => void;
}) {
  const staff = pipelines.useStaff();
  const save = pipelines.useSavePipeline();
  const savePlan = pipelines.useSaveFollowUpPlan();
  const [draft, setDraft] = useState(start);
  const [dirty, setDirty] = useState(!start.id);
  const [tab, setTab] = useState<"steps" | "followUps">("steps");
  const [refused, setRefused] = useState<string | null>(null);
  const [savedAs, setSavedAs] = useState(start);

  const change = (more: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...more }));
    setDirty(true);
  };
  const why =
    missing(draft) ||
    (taken.some((n) => n === draft.name.trim() && n !== savedAs.name)
      ? "Another pipeline has that name"
      : "");

  async function onSave() {
    setRefused(null);
    try {
      const saved = await save.mutateAsync(saveInput(draft));
      // A starter's follow-ups, saved once with the new pipeline: texts still wait for a person
      // to send unless the business has switched that off.
      if (!draft.id) {
        const open = saved.steps.filter((s) => s.type === "open");
        for (const [i, row] of draft.steps.entries()) {
          const step = open[i];
          if (!step || !row.followUps?.length) continue;
          await savePlan.mutateAsync({
            key: stepPlanKey(step.id),
            items: row.followUps.map((f, at) => ({
              id: `f${at + 1}`,
              after: f.after,
              kind: f.kind,
              words: f.words,
            })),
            stopOnReply: true,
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
            Pipelines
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
            <Field className="max-w-sm">
              <FieldLabel>
                Name <FieldNeed need="required" />
              </FieldLabel>
              <Input value={draft.name} onChange={(e) => change({ name: e.target.value })} />
            </Field>
            <section className="grid gap-3">
              <h2 className="text-sm font-medium">Steps</h2>
              <Rows rows={draft.steps} ends={false} onChange={(steps) => change({ steps })} />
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
              <Rows rows={draft.ends} ends onChange={(ends) => change({ ends })} />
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
            <Field className="max-w-sm">
              <FieldLabel>
                New cards go to <FieldNeed need="optional" />
              </FieldLabel>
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
            data-testid="save-bar"
          >
            <span className="text-sm text-muted-foreground" data-testid="what-is-missing">
              {why || (dirty ? "Not saved" : "")}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="outline" onClick={onBack}>
                Cancel
              </Button>
              <Button
                disabled={!!why || !dirty || save.isPending || savePlan.isPending}
                onClick={() => void onSave()}
              >
                Save pipeline
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
