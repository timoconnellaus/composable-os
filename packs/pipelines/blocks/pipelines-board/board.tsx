// A pipeline's board (stage 103 step 4, ADR 1370): a column for each step with its cards, the
// endings in a column of their own, a card opened to its person, and a new enquiry added. A card
// is moved by dragging it to another column, or from its sheet (for a keyboard and a phone).
//
// It holds no rule. Which step a card may reach, what a move starts and stops and whether a card
// is quiet are the host's answers (`x.pipelines.board`, `x.pipelines.cardMove`), shown as given.
import type { ScreenLinks, TextsHooks } from "@composable-os/client";
import {
  type AskedHooks,
  type BoardStep,
  briefTotal,
  type BoardCard as Card,
  daysWords,
  initials,
  type NextClassHooks,
  type PipelinesHooks,
  pipelinesWords,
  sinceWords,
} from "@composable-os/pack-pipelines/client";
import { type ComponentProps, type DragEvent, useEffect, useMemo, useState } from "react";
import { BoardCard, BoardColumn } from "../ui-board/board.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Toggle } from "../ui-toggle/toggle.tsx";
import { cn } from "../ui-utils/utils.ts";
import { CardSheet } from "./card-sheet.tsx";
import { EnquirySheet } from "./enquiry-sheet.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "useBoard"
  | "useCard"
  | "useSources"
  | "useStaff"
  | "useAddCard"
  | "useMoveCard"
  | "useUpdateCard"
  | "useLogContact"
  | "useFollowUps"
  | "useOffers"
  | "useRecordOffers"
  | "useRecordBriefs"
  | "useSkipFollowUp"
  | "useStopFollowUps"
  | "useSendFollowUp"
  | "useMoves"
>;

/**
 * A card as something dragged: a mouse's shortcut for the move its sheet makes (the step row
 * there is how a keyboard and a phone move a card).
 */
function Dragged(props: ComponentProps<"div">) {
  return <div {...props} />;
}

/** What a card says under the name: a follow-up waiting for a person, else its last note. */
function lineOf(card: Card): string {
  if (card.note) return card.note;
  if (card.movedBy !== "hand" && card.movedWhy) return card.movedWhy;
  return "";
}

/** The most records one read answers for (`record.brief`). */
const BRIEFS_MAX = 200;

/** What needs someone: a quiet card, a text waiting to be sent, a reply. */
function attentionOf(card: Card): { words: string; tone: "late" | "plain" } | null {
  if (card.quietDays !== null) return { words: `Quiet ${daysWords(card.quietDays)}`, tone: "late" };
  if (card.next?.held) {
    return card.next.kind === "text" ? { words: "Text to send", tone: "late" } : null;
  }
  // A reply is good news, so it is never in the colour of an error.
  if (card.replied) return { words: "Replied", tone: "plain" };
  return null;
}

export function PipelinesBoard({
  pipelines,
  bookings,
  forms,
  texts,
  links,
  recordId,
  words: given,
}: {
  pipelines: Hooks;
  /** Bookings' and Forms' hooks, where those packs are installed (ADR 1385). */
  bookings?: NextClassHooks;
  forms?: AskedHooks;
  texts: TextsHooks;
  links?: ScreenLinks;
  /** The product's own words for this pack's screens (`pipelines.<key>`). */
  words?: Readonly<Record<string, string>>;
  /**
   * The pipeline shown (`?record=`), or a card: its board with the card open. The first pipeline
   * without one.
   */
  recordId?: string;
}) {
  const words = pipelinesWords(given);
  const [chosen, setChosen] = useState<string | undefined>(recordId);
  const board = pipelines.useBoard(chosen);
  const staff = pipelines.useStaff();
  const move = pipelines.useMoveCard();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [quietOnly, setQuietOnly] = useState(false);
  const [over, setOver] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [said, setSaid] = useState<{
    words: string;
    undo?: { cardId: string; stepId: string };
  } | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  // A link to a card opens the card, once: closed, it stays closed when the board is read again.
  const asked = board.data?.openCard ?? null;
  useEffect(() => {
    if (asked) setOpen(asked);
  }, [asked]);

  const names = useMemo(
    () => new Map((staff.data?.items ?? []).map((u) => [u.id, u.name ?? ""])),
    [staff.data],
  );

  // A board with a card for each record says what the record is; one for people says their note.
  const byRecord = board.data?.pipeline?.oneCardFor === "record";
  const about = byRecord
    ? (board.data?.cards ?? [])
        .flatMap((c) => (c.about ? [c.about] : []))
        // In one order wherever the cards are, so moving a card does not read them again.
        .sort((a, b) => a.id.localeCompare(b.id))
    : [];
  // A board holds up to three reads of them.
  const briefs = [
    pipelines.useRecordBriefs(about.slice(0, BRIEFS_MAX)),
    pipelines.useRecordBriefs(about.slice(BRIEFS_MAX, 2 * BRIEFS_MAX)),
    pipelines.useRecordBriefs(about.slice(2 * BRIEFS_MAX, 3 * BRIEFS_MAX)),
  ];
  const briefOf = new Map(
    briefs.flatMap((read) => read.data?.items ?? []).map((b) => [`${b.object}:${b.id}`, b]),
  );

  if (board.isPending) {
    return (
      <div className="flex min-w-0 flex-col">
        <PageHeader title={words.title} />
        <PageSkeleton shape="board" label={words.title} className="px-4 pt-3 sm:px-6" />
      </div>
    );
  }
  if (board.error || !board.data) {
    return <FieldError>The board could not be loaded. Try again soon.</FieldError>;
  }
  const { pipeline, cards, now } = board.data;
  const setUp = links?.screen("setup", pipeline?.id);

  if (!pipeline) {
    return (
      <div className="flex flex-col">
        <PageHeader title={words.title} />
        <div className="p-4 sm:p-6">
          <EmptyState
            title={words.none}
            description="A pipeline is a board with a step for each stage a person goes through."
            action={
              setUp ? (
                <Button asChild>
                  <a href={links?.screen("setup")}>Set up a pipeline</a>
                </Button>
              ) : undefined
            }
          />
        </div>
      </div>
    );
  }

  const steps = pipeline.steps.filter((s) => s.type === "open");
  const ends = pipeline.steps.filter((s) => s.type !== "open");
  const quiet = cards.filter((c) => c.quietDays !== null);
  const shown = quietOnly ? quiet : cards;
  const first = steps[0];

  async function moveTo(cardId: string, stepId: string, undoing = false) {
    const card = cards.find((c) => c.id === cardId);
    if (!card || card.stepId === stepId) return;
    setRefused(null);
    try {
      const done = await move.mutateAsync({ cardId, stepId });
      setSaid({
        words: `${card.person.name} moved to ${done.step}`,
        ...(done.from && !undoing ? { undo: { cardId, stepId: done.from } } : {}),
      });
      await board.refetch?.();
    } catch {
      setSaid(null);
      setRefused(`${card.person.name} could not be moved. Try again soon.`);
    }
  }

  const column = (step: BoardStep, end: boolean) => {
    const list = shown.filter((c) => c.stepId === step.id);
    return (
      <BoardColumn
        key={step.id}
        role="group"
        aria-label={step.name}
        data-cos="part:pipelines.board.column"
        label={step.name}
        value={list.length}
        className={cn(
          end
            ? "border border-dashed bg-transparent"
            : "min-h-32 w-[78%] shrink-0 snap-start md:w-auto md:min-w-44 md:max-w-68 md:flex-1",
          over === step.id && "outline-2 -outline-offset-2 outline-ring",
        )}
        onDragOver={(event: DragEvent) => {
          if (!dragging) return;
          event.preventDefault();
          setOver(step.id);
        }}
        onDragLeave={() => setOver((at) => (at === step.id ? null : at))}
        onDrop={(event: DragEvent) => {
          event.preventDefault();
          setOver(null);
          if (dragging) void moveTo(dragging, step.id);
          setDragging(null);
        }}
        cards={list.map((card) => {
          const attention = attentionOf(card);
          const owner = card.ownerId ? initials(names.get(card.ownerId)) : "";
          const brief = card.about
            ? briefOf.get(`${card.about.object}:${card.about.id}`)
            : undefined;
          const line = brief?.about?.title ?? brief?.title ?? lineOf(card);
          const lead = briefTotal(brief) || card.source;
          return (
            <Dragged
              key={card.id}
              className="self-stretch"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                setDragging(card.id);
              }}
              onDragEnd={() => {
                setDragging(null);
                setOver(null);
              }}
            >
              <Pressable
                className="block w-full rounded-md"
                press={{ onClick: () => setOpen(card.id), "data-cos": "row:pipelines.card" }}
              >
                <BoardCard
                  className={cn(
                    card.quietDays !== null && "border-2 border-dashed border-foreground/60",
                    dragging === card.id && "opacity-40",
                  )}
                  title={card.person.name}
                  hasLine={!!line}
                  line={line}
                  fact1={[lead, sinceWords(card.stepSince, now)].filter(Boolean).join(" · ")}
                  hasFact2={!!owner}
                  fact2={owner}
                  hasAttention={!!attention}
                  attention={attention?.words ?? ""}
                  attentionTone={attention?.tone ?? "late"}
                />
              </Pressable>
            </Dragged>
          );
        })}
      />
    );
  };

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title={
          board.data.pipelines.length > 1 ? (
            <Select value={pipeline.id} onValueChange={setChosen}>
              <SelectTrigger aria-label="Pipeline" className="font-heading text-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {board.data.pipelines.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            pipeline.name
          )
        }
        count={<PageCount value={cards.filter((c) => c.status === "open").length} noun="open" />}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Toggle
              variant="outline"
              pressed={quietOnly}
              onPressedChange={setQuietOnly}
              disabled={!quiet.length && !quietOnly}
              data-cos="part:pipelines.board.quietOnly"
            >
              Quiet
              <PageCount value={quiet.length} noun="quiet" />
            </Toggle>
            {links && (
              <Button asChild variant="outline">
                <a href={links.screen("followUps")}>Follow-ups</a>
              </Button>
            )}
            {setUp && (
              <Button asChild variant="outline">
                <a href={setUp}>Pipeline settings</a>
              </Button>
            )}
            {!byRecord && <Button onClick={() => setAdding(true)}>{words.newCard}</Button>}
          </div>
        }
      />
      {(said || refused) && (
        <div className="flex items-center gap-3 px-4 pt-3 text-sm sm:px-6" aria-live="polite">
          {refused ? <FieldError>{refused}</FieldError> : <span>{said?.words}</span>}
          {said?.undo && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const back = said.undo;
                if (back) void moveTo(back.cardId, back.stepId, true);
              }}
            >
              Undo
            </Button>
          )}
        </div>
      )}
      {board.data.more && (
        <p className="px-4 pt-3 text-sm text-muted-foreground sm:px-6">
          This board has more cards than one page shows. The oldest are left out.
        </p>
      )}
      <div
        className="flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-4 pt-3 pb-8 sm:px-6 md:snap-none"
        data-cos="part:pipelines.board"
      >
        {steps.map((step) => column(step, false))}
        <div className="flex w-[78%] shrink-0 snap-start flex-col gap-3 md:w-52">
          {ends.map((step) => column(step, true))}
        </div>
      </div>
      {open && (
        <CardSheet
          words={words}
          pipelines={pipelines}
          bookings={bookings}
          forms={forms}
          texts={texts}
          links={links}
          cardId={open}
          staff={staff.data?.items ?? []}
          onClose={() => setOpen(null)}
          onChanged={() => void board.refetch?.()}
          onMoved={(words, undo) => {
            setOpen(null);
            setRefused(null);
            setSaid(undo ? { words, undo } : { words });
          }}
        />
      )}
      {adding && (
        <EnquirySheet
          words={words}
          pipelines={pipelines}
          pipelineId={pipeline.id}
          firstStep={first?.name ?? ""}
          onClose={() => setAdding(false)}
          onAdded={(words) => {
            setAdding(false);
            setRefused(null);
            setSaid({ words });
            void board.refetch?.();
          }}
        />
      )}
    </div>
  );
}
