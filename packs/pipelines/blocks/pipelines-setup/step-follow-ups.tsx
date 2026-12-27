// The follow-ups on a pipeline's steps (stage 103 step 5, ADR 1370): what each step does after a
// card reaches it (a text, or a task for staff, each after a wait), whether a reply stops what is
// left, and after how many days without contact a card there is marked quiet.
//
// Nothing here is saved as it is changed: the changes are held with the steps' and saved together
// with Save pipeline. The host keeps a step's follow-ups and decides, when each is due, whether it may go
// (`followUp.plan.*`); this page writes the words and shows them as a person would get them.
import {
  measureText,
  TEXTS_MOST,
  type TextsHooks,
  withoutOddCharacters,
} from "@composable-os/client";
import {
  FOLLOW_UP_AFTER,
  type FollowUpItem,
  type FollowUpPlan,
  type Move,
  type PipelinesHooks,
  type PipelinesWords,
  QUIET_DAYS,
  type Signal,
  type StaffUser,
  stepPlanKey,
  waitWords,
} from "@composable-os/pack-pipelines/client";
import { PlusIcon, XIcon } from "lucide-react";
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
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemTitle } from "../ui-item/item.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { MessageWriter } from "../ui-message-writer/message-writer.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

type Hooks = Pick<PipelinesHooks, "useFollowUpPlan" | "useFollowUpPreview">;

/** A step's follow-ups as the person has changed them, not saved yet. */
export interface PlanDraft {
  items: FollowUpItem[];
  stopOnReply: boolean;
  /** Left out until a person says whether the texts are offers. */
  marketing?: boolean;
}

interface Step {
  key: string;
  id?: string;
  name: string;
  quietDays: number;
  /** The move that brings a card here: what its texts can be about. */
  movesOn: string | null;
}

/** How long, in the sentence "is marked quiet after 2 days"; "Never" for a step that never does. */
const quietWords = (days: number) =>
  days === 0
    ? "Never"
    : days === 7
      ? "1 week"
      : days === 14
        ? "2 weeks"
        : `${days} ${days === 1 ? "day" : "days"}`;

/**
 * Who a text goes to: by whether the step's texts are offers, and whether it is the text that
 * answers an enquiry, which a board with a card for each record never has.
 */
const whoGetsIt = (
  item: Pick<FollowUpItem, "kind" | "after">,
  offers: boolean,
  words: PipelinesWords,
  perRecord: boolean,
) =>
  !offers
    ? `Goes to every ${words.person} on this step`
    : item.kind === "text" && item.after === 0 && !perRecord
      ? words.firstText
      : `Only to ${words.people} who said yes to ${words.offers}`;

function FollowUpSheet({
  pipelines,
  texts,
  step,
  staff,
  offers,
  perRecord,
  words: packWords,
  blanks,
  onClose,
  onAdd,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  /** The step's texts are offers, which need a yes. */
  offers: boolean;
  /** The board has a card for each record, not each person. */
  perRecord: boolean;
  words: PipelinesWords;
  step: string;
  staff: StaffUser[];
  /** What a text about the record that moves cards here can hold, besides the host's own. */
  blanks: { key: string; group: string }[];
  onClose: () => void;
  onAdd: (item: Omit<FollowUpItem, "id">) => void;
}) {
  const [after, setAfter] = useState("0");
  const [kind, setKind] = useState<"text" | "task">("text");
  const [words, setWords] = useState("");
  const [task, setTask] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const saved = texts.useSavedTexts?.();
  const preview = pipelines.useFollowUpPreview(kind === "text" ? words : "");
  const wordsId = useId();
  const formId = useId();
  const minutes = Number(after);
  const written = kind === "text" ? words : task;
  const tooLong = kind === "text" && !!preview.data?.tooLong;

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Follow-up on ${step}`}
      className="sm:max-w-120"
      footer={
        <>
          {tooLong && (
            <p className="text-[0.8125rem] text-muted-foreground" data-cos="part:pipelines.missing">
              Shorten the text
            </p>
          )}
          <Button type="submit" form={formId} disabled={tooLong}>
            Add follow-up
          </Button>
        </>
      }
    >
      <Form
        id={formId}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onAdd({
            after: minutes,
            kind,
            words: written.trim(),
            ...(kind === "task" && assigneeId ? { assigneeId } : {}),
          });
        }}
      >
        <Field>
          <FieldLabel>When</FieldLabel>
          <Select value={after} onValueChange={setAfter}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FOLLOW_UP_AFTER.map((w) => (
                <SelectItem key={w.minutes} value={String(w.minutes)}>
                  {w.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>What</FieldLabel>
          <ToggleGroup
            type="single"
            variant="outline"
            value={kind}
            onValueChange={(next) => next && setKind(next === "task" ? "task" : "text")}
          >
            <ToggleGroupItem value="text">Text</ToggleGroupItem>
            <ToggleGroupItem value="task">Task</ToggleGroupItem>
          </ToggleGroup>
        </Field>
        {kind === "text" ? (
          <>
            <Field need="required" missing="Write the text" empty={!words.trim()}>
              <FieldLabel htmlFor={wordsId}>Text</FieldLabel>
              <MessageWriter
                alone
                fieldId={wordsId}
                value={words}
                onValueChange={setWords}
                label="Text"
                placeholder="Write the text"
                count={measureText(preview.data?.text ?? words)}
                most={TEXTS_MOST}
                many
                onTakeOut={() => setWords(withoutOddCharacters(words))}
                details={[...(saved?.data?.details ?? [{ key: "first name" }]), ...blanks]}
                saved={(saved?.data?.items ?? []).map((s) => ({
                  id: s.id,
                  name: s.name,
                  words: s.words,
                }))}
              />
            </Field>
            <p
              className="text-[0.8125rem] text-muted-foreground"
              data-cos="part:pipelines.followUp.whoGetsIt"
            >
              {whoGetsIt({ kind, after: minutes }, offers, packWords, perRecord)}.
            </p>
            {preview.data && (
              <section className="grid gap-2">
                <h2 className="text-sm font-medium">As a {packWords.person} gets it</h2>
                <p
                  className="rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-line"
                  data-cos="part:pipelines.followUp.preview"
                >
                  {preview.data.text}
                </p>
                {preview.data.missing.length > 0 && (
                  <FieldError>
                    There is no {preview.data.missing.join(" or ")} to put in this text.
                  </FieldError>
                )}
              </section>
            )}
          </>
        ) : (
          <>
            <Field need="required" missing="Say what the task is">
              <FieldLabel>Task</FieldLabel>
              <Textarea rows={1} value={task} onChange={(e) => setTask(e.target.value)} />
            </Field>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setTask((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}{first name}`)
                }
              >
                <PlusIcon />
                First name
              </Button>
            </div>
            <Field>
              <FieldLabel>For</FieldLabel>
              <Select
                none="Whoever looks after the card"
                value={assigneeId}
                onValueChange={setAssigneeId}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name || "No name"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
      </Form>
    </ItemSheet>
  );
}

/** The waits offered for a follow-up, with the one it has when a business's own is another. */
const waitsFor = (after: number) =>
  FOLLOW_UP_AFTER.some((w) => w.minutes === after)
    ? FOLLOW_UP_AFTER
    : [...FOLLOW_UP_AFTER, { minutes: after, label: waitWords(after) }].sort(
        (a, b) => a.minutes - b.minutes,
      );

export function StepFollowUps({
  pipelines,
  texts,
  steps,
  ends,
  staff,
  words,
  perRecord,
  drafts,
  onPlan,
  onQuietDays,
  signals,
  moves,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  words: PipelinesWords;
  /** The board has a card for each record, not each person. */
  perRecord: boolean;
  steps: Step[];
  ends: string[];
  staff: StaffUser[];
  /** The steps' follow-ups changed and not saved yet, by the step's key on the page. */
  drafts: Readonly<Record<string, PlanDraft>>;
  onPlan: (stepKey: string, plan: PlanDraft) => void;
  /** Changes a step's days before a card is quiet, saved with the pipeline. */
  onQuietDays: (stepKey: string, days: number) => void;
  /** What the installed packs say happens to a person, and what a text about each can hold. */
  signals: readonly Signal[];
  moves: readonly Move[];
}) {
  const [chosen, setChosen] = useState(steps[0]?.key ?? "");
  const step = steps.find((s) => s.key === chosen) ?? steps[0];
  const saved = pipelines.useFollowUpPlan(step?.id ? stepPlanKey(step.id) : null);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(false);

  if (!step) return null;
  const stepKey = step.key;
  const stepName = step.name.trim() || "this step";
  const draft = drafts[stepKey];
  const loading = !draft && !!step.id && saved.isPending;
  const failed = !draft && !!step.id && !saved.isPending && !saved.data;
  const kept: FollowUpPlan | undefined = step.id ? saved.data : undefined;
  const plan: PlanDraft = draft ?? {
    items: kept?.items ?? [],
    stopOnReply: kept?.stopOnReply ?? true,
    ...(kept ? { marketing: kept.marketing } : {}),
  };
  const items = [...plan.items].sort((a, b) => a.after - b.after);
  const names = new Map(staff.map((u) => [u.id, u.name ?? ""]));
  const offers = plan.marketing ?? true;
  // A blank of the record that brings cards here (a service due), once however many signals.
  const brings = new Set(moves.find((m) => m.id === step.movesOn)?.signals ?? []);
  const blanks = [
    ...new Map(
      signals.filter((s) => brings.has(s.id)).flatMap((s) => s.blanks.map((b) => [b.key, b])),
    ).values(),
  ];
  const change = (more: Partial<PlanDraft>) => onPlan(stepKey, { ...plan, ...more });

  return (
    <div className="grid gap-6 p-4 sm:p-6 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Steps" className="grid content-start gap-1">
        {steps.map((s, i) => (
          <ItemButton
            key={s.key}
            variant={s.key === stepKey ? "muted" : "default"}
            aria-current={s.key === stepKey ? "true" : undefined}
            onClick={() => setChosen(s.key)}
          >
            <ItemContent>
              <ItemTitle>{s.name.trim() || `Step ${i + 1}`}</ItemTitle>
            </ItemContent>
          </ItemButton>
        ))}
        {ends.map((name, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: an ending being added has no name yet
          <span key={`${i}:${name}`} className="px-3 py-2 text-sm text-muted-foreground">
            {name}
          </span>
        ))}
      </nav>
      {loading && <PageSkeleton inPage shape="list" label="follow-ups" />}
      {failed && <FieldError>The follow-ups could not be loaded. Try again soon.</FieldError>}
      {!loading && !failed && (
        <div className="grid content-start gap-6">
          <section className="grid gap-3">
            <h2 className="text-sm font-medium">When a card reaches {stepName}</h2>
            {!items.length && <EmptyState title={`No follow-ups on ${stepName}`} />}
            {items.length > 0 && (
              <ul className="grid gap-2" data-cos="list:pipelines.followUps">
                {items.map((item, i) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-start gap-3 rounded-md border px-3 py-2"
                  >
                    <Select
                      value={String(item.after)}
                      onValueChange={(after) =>
                        change({
                          items: plan.items.map((x) =>
                            x.id === item.id ? { ...x, after: Number(after) } : x,
                          ),
                        })
                      }
                    >
                      <SelectTrigger className="w-36 shrink-0" aria-label={`When ${i + 1} is due`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {waitsFor(item.after).map((w) => (
                          <SelectItem key={w.minutes} value={String(w.minutes)}>
                            {w.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="grid min-w-48 flex-1 gap-0.5">
                      <span className="text-sm break-words">{item.words}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.kind === "task"
                          ? `Task for ${
                              item.assigneeId
                                ? names.get(item.assigneeId) || "a staff member"
                                : "whoever looks after the card"
                            }`
                          : `Text. ${whoGetsIt(item, offers, words, perRecord)}`}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove follow-up ${i + 1}`}
                      onClick={() => change({ items: plan.items.filter((x) => x.id !== item.id) })}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <Button variant="outline" onClick={() => setAdding(true)}>
                <PlusIcon />
                Add follow-up
              </Button>
            </div>
          </section>
          <section className="grid gap-1" data-cos="part:pipelines.textsAre">
            <h2 className="text-sm font-medium">These texts</h2>
            <SettingSentence
              control="switch"
              before={
                offers
                  ? `${perRecord ? "These texts" : "Texts after the first"} are offers. They go only to ${words.people} who said yes.`
                  : `These texts are about the ${words.person}'s own enquiry, quote or job. They need no yes.`
              }
              switchProps={{
                checked: offers,
                "aria-label": "These texts are offers",
                onCheckedChange: (on: boolean) =>
                  on ? change({ marketing: true }) : setAsking(true),
              }}
            />
          </section>
          <section className="grid gap-1">
            <h2 className="text-sm font-medium">These stop when</h2>
            <p className="flex items-center justify-between gap-3 py-1 text-sm">
              <span>The card moves to another step</span>
              <span className="text-[0.8125rem] text-muted-foreground">Always</span>
            </p>
            <SettingSentence
              control="switch"
              before={`The ${words.person} replies`}
              switchProps={{
                checked: plan.stopOnReply,
                "aria-label": `Stop when the ${words.person} replies`,
                onCheckedChange: (on: boolean) => change({ stopOnReply: on }),
              }}
            />
            <p className="flex items-center justify-between gap-3 py-1 text-sm">
              <span>The {words.person} asks for no more messages</span>
              <span className="text-[0.8125rem] text-muted-foreground">Always</span>
            </p>
          </section>
          <section className="grid gap-1">
            <h2 className="text-sm font-medium">Quiet cards</h2>
            <SettingSentence
              before={`A card on ${stepName} is marked quiet${step.quietDays > 0 ? " after" : ""}`}
              value={quietWords(step.quietDays)}
              hasAfter={step.quietDays > 0}
              after="with no contact by staff and no reply"
              hasSays
              says="Nothing is sent and the card stays where it is."
              selectTriggerProps={{
                value: String(step.quietDays),
                onValueChange: (days: string) => onQuietDays(stepKey, Number(days)),
              }}
              selectTriggerChildren={QUIET_DAYS.map((days) => (
                <SelectItem key={days} value={String(days)}>
                  {quietWords(days)}
                </SelectItem>
              ))}
            />
          </section>
        </div>
      )}
      {adding && (
        <FollowUpSheet
          pipelines={pipelines}
          texts={texts}
          step={stepName}
          staff={staff}
          offers={offers}
          perRecord={perRecord}
          words={words}
          blanks={blanks}
          onClose={() => setAdding(false)}
          onAdd={(item) => {
            const taken = new Set(items.map((x) => x.id));
            let n = items.length + 1;
            while (taken.has(`f${n}`)) n += 1;
            change({ items: [...plan.items, { ...item, id: `f${n}` }] });
            setAdding(false);
          }}
        />
      )}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>These texts are not offers?</AlertDialogTitle>
            <AlertDialogDescription>
              Every text on {stepName} will go without a yes to {words.offers}. Say so only if none
              of them sells anything: a text that does, sent to someone who has not said yes, can
              break spam law.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep as offers</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAsking(false);
                change({ marketing: false });
              }}
            >
              They are not offers
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
