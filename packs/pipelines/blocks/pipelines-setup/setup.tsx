// Pipeline set-up (stage 103 step 5, ADR 1370): the business's pipelines, a new one from a
// starter or blank, one pipeline's steps and the follow-ups on each, the sources people arrive
// from and how messages go out. Reached from a board's Pipeline settings.
//
// It holds no rule. A step in use is not removed, a plan is an admin's to save and what may be
// sent to whom is decided when it is due: all the host's, shown here as it answers.
import type { ScreenLinks, TextsHooks } from "@composable-os/client";
import {
  type PipelineSummary,
  type PipelinesHooks,
  STARTERS,
} from "@composable-os/pack-pipelines/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";
import { MessageSettings } from "./messages.tsx";
import { blankDraft, type Draft, draftOf, PipelineEdit, starterDraft } from "./pipeline-edit.tsx";
import { Sources } from "./sources.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "usePipelines"
  | "useStaff"
  | "useSources"
  | "useSavePipeline"
  | "useSaveSource"
  | "useFollowUpPlan"
  | "useSaveFollowUpPlan"
  | "useFollowUpPreview"
  | "useFollowUpSettings"
  | "useUpdateFollowUpSettings"
>;

type Tab = "pipelines" | "sources" | "messages";
type View = { kind: "list" } | { kind: "new" } | { kind: "edit"; draft: Draft };

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function PipelinesSetup({
  pipelines,
  texts,
  links,
  recordId,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  links?: ScreenLinks;
  /** The pipeline opened (`?record=`); the list without one. */
  recordId?: string;
}) {
  const list = pipelines.usePipelines();
  const [tab, setTab] = useState<Tab>("pipelines");
  const [view, setView] = useState<View>({ kind: "list" });
  const [opened, setOpened] = useState(false);

  // Opened on a pipeline: its page, once the list is here.
  if (recordId && !opened && list.data) {
    const found = list.data.items.find((p) => p.id === recordId);
    setOpened(true);
    if (found) setView({ kind: "edit", draft: draftOf(found) });
  }

  const board = links?.screen("board");
  const tabs = (
    <Tabs value={tab} onValueChange={(next) => setTab(next as Tab)}>
      <TabsList variant="line">
        <TabsTrigger value="pipelines">Pipelines</TabsTrigger>
        <TabsTrigger value="sources">Sources</TabsTrigger>
        <TabsTrigger value="messages">Messages</TabsTrigger>
      </TabsList>
    </Tabs>
  );
  const back = board ? (
    <PageBack href={board}>
      <PageBackMark />
      Pipelines
    </PageBack>
  ) : undefined;

  if (tab === "sources") {
    return <Sources pipelines={pipelines} back={back} tabs={tabs} />;
  }
  if (tab === "messages") {
    return <MessageSettings pipelines={pipelines} back={back} tabs={tabs} />;
  }

  if (view.kind === "edit") {
    return (
      <PipelineEdit
        pipelines={pipelines}
        texts={texts}
        draft={view.draft}
        taken={(list.data?.items ?? []).map((p) => p.name)}
        onBack={() => setView({ kind: "list" })}
        onSaved={(saved: PipelineSummary | null) => {
          void list.refetch?.();
          setView(saved ? { kind: "edit", draft: draftOf(saved) } : { kind: "list" });
        }}
      />
    );
  }

  if (view.kind === "new") {
    const names = (list.data?.items ?? []).map((p) => p.name);
    return (
      <div className="flex flex-col">
        <PageHeader
          title="New pipeline"
          back={
            <PageBack onClick={() => setView({ kind: "list" })}>
              <PageBackMark />
              Pipelines
            </PageBack>
          }
        />
        <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6">
          {STARTERS.map((starter) => (
            <ItemButton
              key={starter.key}
              data-testid="starter"
              onClick={() => setView({ kind: "edit", draft: starterDraft(starter, names) })}
            >
              <ItemContent>
                <ItemTitle>{starter.name}</ItemTitle>
                <ItemDescription>
                  {[
                    ...starter.steps.map((s) => s.name),
                    starter.ends.map((s) => s.name).join(" or "),
                  ].join(" → ")}
                </ItemDescription>
              </ItemContent>
            </ItemButton>
          ))}
          <ItemButton
            data-testid="starter"
            onClick={() => setView({ kind: "edit", draft: blankDraft() })}
          >
            <ItemContent>
              <ItemTitle>Blank</ItemTitle>
              <ItemDescription>Your own steps</ItemDescription>
            </ItemContent>
          </ItemButton>
        </div>
      </div>
    );
  }

  const items = list.data?.items ?? [];
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Pipelines"
        count={
          <PageCount value={list.data ? items.length : undefined} isPending={list.isPending} />
        }
        back={back}
        tabs={tabs}
        actions={<Button onClick={() => setView({ kind: "new" })}>New pipeline</Button>}
      />
      <div className="grid gap-2 p-4 sm:p-6">
        {list.isPending && <p aria-busy="true">Loading…</p>}
        {!list.isPending && !list.data && (
          <FieldError>The pipelines could not be loaded. Try again soon.</FieldError>
        )}
        {list.data && !items.length && (
          <EmptyState
            title="No pipelines yet"
            action={<Button onClick={() => setView({ kind: "new" })}>New pipeline</Button>}
          />
        )}
        {items.map((pipeline) => (
          <ItemButton
            key={pipeline.id}
            data-testid="pipeline-row"
            onClick={() => setView({ kind: "edit", draft: draftOf(pipeline) })}
          >
            <ItemContent>
              <ItemTitle>{pipeline.name}</ItemTitle>
              <ItemDescription>{pipeline.steps.map((s) => s.name).join(" → ")}</ItemDescription>
            </ItemContent>
            <span className="shrink-0 text-sm text-muted-foreground">{people(pipeline.open)}</span>
          </ItemButton>
        ))}
      </div>
    </div>
  );
}
