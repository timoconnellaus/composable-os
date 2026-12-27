// Pipeline set-up (stage 103 step 5, ADR 1370): the business's pipelines, a new one from a
// template or blank, one pipeline's steps and the follow-ups on each, the sources people arrive
// from, what moves a card by itself and how messages go out. Reached from a board's Pipeline
// settings. The templates, the sources and what moves a card are the business's records: a
// product's setup makes the first ones and the business changes them.
//
// It holds no rule. A step in use is not removed, a plan is an admin's to save and what may be
// sent to whom is decided when it is due: all the host's, shown here as it answers.
import type { ScreenLinks, TextsHooks } from "@composable-os/client";
import {
  type PipelineSummary,
  type PipelinesHooks,
  type PipelinesWords,
  pipelinesWords,
} from "@composable-os/pack-pipelines/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";
import { MessageSettings } from "./messages.tsx";
import { Moves } from "./moves.tsx";
import { blankDraft, type Draft, draftOf, PipelineEdit, templateDraft } from "./pipeline-edit.tsx";
import { Sources } from "./sources.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "usePipelines"
  | "useStaff"
  | "useSources"
  | "useSavePipeline"
  | "useRemoveStep"
  | "useSaveSource"
  | "useMoves"
  | "useSignals"
  | "useSaveMove"
  | "useRemoveMove"
  | "useTemplates"
  | "useFollowUpPlan"
  | "useSaveFollowUpPlan"
  | "useFollowUpPreview"
  | "useFollowUpSettings"
  | "useUpdateFollowUpSettings"
>;

type Tab = "pipelines" | "sources" | "moves" | "messages";
type View = { kind: "list" } | { kind: "new" } | { kind: "edit"; draft: Draft };

/** How many a board holds: people, or cards where a person may have one for each record. */
const holds = (pipeline: PipelineSummary, words: PipelinesWords) => {
  const [one, many] =
    pipeline.oneCardFor === "record" ? ["card", "cards"] : [words.person, words.people];
  return `${pipeline.open} ${pipeline.open === 1 ? one : many}`;
};

export function PipelinesSetup({
  pipelines,
  texts,
  links,
  recordId,
  words: given,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  links?: ScreenLinks;
  /** The product's own words for this pack's screens (`pipelines.<key>`). */
  words?: Readonly<Record<string, string>>;
  /** The pipeline opened (`?record=`); the list without one. */
  recordId?: string;
}) {
  const words = pipelinesWords(given);
  const list = pipelines.usePipelines();
  const templates = pipelines.useTemplates();
  const moves = pipelines.useMoves();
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
        <TabsTrigger value="pipelines">{words.title}</TabsTrigger>
        <TabsTrigger value="sources">Sources</TabsTrigger>
        <TabsTrigger value="moves">What moves a card</TabsTrigger>
        <TabsTrigger value="messages">Messages</TabsTrigger>
      </TabsList>
    </Tabs>
  );
  const back = board ? (
    <PageBack href={board}>
      <PageBackMark />
      {words.title}
    </PageBack>
  ) : undefined;

  if (tab === "sources") {
    return <Sources pipelines={pipelines} back={back} tabs={tabs} />;
  }
  if (tab === "moves") {
    return <Moves pipelines={pipelines} back={back} tabs={tabs} />;
  }
  if (tab === "messages") {
    return <MessageSettings pipelines={pipelines} words={words} back={back} tabs={tabs} />;
  }

  if (view.kind === "edit") {
    return (
      <PipelineEdit
        pipelines={pipelines}
        texts={texts}
        words={words}
        draft={view.draft}
        taken={(list.data?.items ?? []).filter((p) => p.id !== view.draft.id).map((p) => p.name)}
        onBack={() => setView({ kind: "list" })}
        onSteps={Object.assign({}, ...(list.data?.items ?? []).map((p) => p.onSteps))}
        onSaved={() => void list.refetch?.()}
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
              {words.title}
            </PageBack>
          }
        />
        <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6">
          {(templates.data?.items ?? []).map((starter) => (
            <ItemButton
              key={starter.id}
              data-cos="part:pipelines.starter"
              onClick={() =>
                setView({
                  kind: "edit",
                  draft: templateDraft(starter, names, moves.data?.items ?? []),
                })
              }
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
            data-cos="part:pipelines.starter"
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
        title={words.title}
        count={
          <PageCount value={list.data ? items.length : undefined} isPending={list.isPending} />
        }
        back={back}
        tabs={tabs}
        actions={<Button onClick={() => setView({ kind: "new" })}>New pipeline</Button>}
      />
      <div className="grid gap-2 p-4 sm:p-6">
        {list.isPending && <PageSkeleton shape="list" label="pipelines" />}
        {!list.isPending && !list.data && (
          <FieldError>The pipelines could not be loaded. Try again soon.</FieldError>
        )}
        {list.data && !items.length && (
          <EmptyState
            title={words.none}
            action={<Button onClick={() => setView({ kind: "new" })}>New pipeline</Button>}
          />
        )}
        {items.map((pipeline) => (
          <ItemButton
            key={pipeline.id}
            data-cos="row:pipelines.pipeline"
            onClick={() => setView({ kind: "edit", draft: draftOf(pipeline) })}
          >
            <ItemContent>
              <ItemTitle>{pipeline.name}</ItemTitle>
              <ItemDescription>{pipeline.steps.map((s) => s.name).join(" → ")}</ItemDescription>
            </ItemContent>
            <span className="shrink-0 text-sm text-muted-foreground">{holds(pipeline, words)}</span>
          </ItemButton>
        ))}
      </div>
    </div>
  );
}
