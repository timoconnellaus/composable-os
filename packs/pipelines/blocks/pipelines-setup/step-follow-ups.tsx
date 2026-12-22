// The follow-ups on a pipeline's steps (stage 103 step 5, ADR 1370): what each step does after a
// card reaches it (a text, or a task for staff, each after a wait), whether a reply stops what is
// left, and after how many days without contact a card there is marked quiet.
//
// The host keeps a step's follow-ups and decides, when each is due, whether it may go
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
  type PipelinesHooks,
  type PipelinesWords,
  QUIET_DAYS,
  refusalOf,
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

type Hooks = Pick<PipelinesHooks, "useFollowUpPlan" | "useSaveFollowUpPlan" | "useFollowUpPreview">;

interface Step {
  id?: string;
  name: string;
  quietDays: number;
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

/** Who a text goes to: by whether the step's texts are offers, and whether it is the first. */
const whoGetsIt = (
  item: Pick<FollowUpItem, "kind" | "after">,
  offers: boolean,
  words: PipelinesWords,
) =>
  !offers
    ? "It goes without a yes to offers by text"
    : item.kind === "text" && item.after === 0
      ? words.firstText
      : "Only to people who said yes to offers by text";

function FollowUpSheet({
  pipelines,
  texts,
  step,
  staff,
  saving,
  offers,
  words: packWords,
  onClose,
  onAdd,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  /** The step's texts are offers, which need a yes. */
  offers: boolean;
  words: PipelinesWords;
  step: string;
  staff: StaffUser[];
  saving: boolean;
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
          <Button type="submit" form={formId} disabled={tooLong || saving}>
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
                details={saved?.data?.details ?? [{ key: "first name" }]}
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
              {whoGetsIt({ kind, after: minutes }, offers, packWords)}.
            </p>
            {preview.data && (
              <section className="grid gap-2">
                <h2 className="text-sm font-medium">As a person gets it</h2>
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

export function StepFollowUps({
  pipelines,
  texts,
  steps,
  ends,
  staff,
  words,
  onQuietDays,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  words: PipelinesWords;
  steps: Step[];
  ends: string[];
  staff: StaffUser[];
  /** Saves a step's days before a card is quiet (the pipeline is saved whole). */
  onQuietDays: (stepId: string, days: number) => Promise<void>;
}) {
  const [chosen, setChosen] = useState(steps[0]?.id ?? "");
  const step = steps.find((s) => s.id === chosen) ?? steps[0];
  const key = step?.id ? stepPlanKey(step.id) : null;
  const plan = pipelines.useFollowUpPlan(key);
  const save = pipelines.useSaveFollowUpPlan();
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  if (!step?.id || !key) return null;
  const stepId = step.id;
  const items = [...(plan.data?.items ?? [])].sort((a, b) => a.after - b.after);
  const names = new Map(staff.map((u) => [u.id, u.name ?? ""]));

  async function write(next: FollowUpItem[], stopOnReply: boolean, marketing?: boolean) {
    if (!key) return false;
    setRefused(null);
    try {
      // What the texts are is left as the step has it unless the person just changed it.
      await save.mutateAsync({
        key,
        items: next,
        stopOnReply,
        ...(marketing === undefined ? {} : { marketing }),
      });
      await plan.refetch?.();
      return true;
    } catch (error) {
      const refusal = refusalOf(error);
      setRefused(
        refusal?.code === "forbidden"
          ? "Only an admin can change follow-ups."
          : refusal?.code === "invalid_input" && refusal.message
            ? refusal.message
            : "That could not be saved. Try again soon.",
      );
      return false;
    }
  }
  const stopOnReply = plan.data?.stopOnReply ?? true;
  const offers = plan.data?.marketing ?? true;

  return (
    <div className="grid gap-6 p-4 sm:p-6 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Steps" className="grid content-start gap-1">
        {steps.map((s) => (
          <ItemButton
            key={s.id}
            variant={s.id === stepId ? "muted" : "default"}
            aria-current={s.id === stepId ? "true" : undefined}
            onClick={() => {
              setChosen(s.id ?? "");
              setRefused(null);
            }}
          >
            <ItemContent>
              <ItemTitle>{s.name}</ItemTitle>
            </ItemContent>
          </ItemButton>
        ))}
        {ends.map((name) => (
          <span key={name} className="px-3 py-2 text-sm text-muted-foreground">
            {name}
          </span>
        ))}
      </nav>
      <div className="grid content-start gap-6">
        <section className="grid gap-3">
          <h2 className="text-sm font-medium">When a card reaches {step.name}</h2>
          {plan.isPending && <p aria-busy="true">Loading…</p>}
          {!plan.isPending && !items.length && (
            <EmptyState title={`No follow-ups on ${step.name}`} />
          )}
          {items.length > 0 && (
            <ul className="grid gap-2" data-cos="list:pipelines.followUps">
              {items.map((item, i) => (
                <li key={item.id} className="flex items-start gap-3 rounded-md border px-3 py-2">
                  <span className="w-28 shrink-0 text-sm">{waitWords(item.after)}</span>
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <span className="text-sm break-words">{item.words}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.kind === "task"
                        ? `Task for ${
                            item.assigneeId
                              ? names.get(item.assigneeId) || "a staff member"
                              : "whoever looks after the card"
                          }`
                        : `Text. ${whoGetsIt(item, offers, words)}`}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove follow-up ${i + 1}`}
                    disabled={save.isPending}
                    onClick={() =>
                      void write(
                        items.filter((x) => x.id !== item.id),
                        stopOnReply,
                      )
                    }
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
          {refused && <FieldError>{refused}</FieldError>}
        </section>
        <section className="grid gap-1" data-cos="part:pipelines.textsAre">
          <h2 className="text-sm font-medium">These texts</h2>
          <SettingSentence
            control="switch"
            before={
              offers
                ? "Texts after the first are offers. They go only to people who said yes."
                : "These texts are about the person's own enquiry, quote or job. They need no yes."
            }
            switchProps={{
              checked: offers,
              disabled: save.isPending || plan.isPending,
              "aria-label": "These texts are offers",
              onCheckedChange: (on: boolean) =>
                on ? void write(plan.data?.items ?? [], stopOnReply, true) : setAsking(true),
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
            before="The person replies"
            switchProps={{
              checked: stopOnReply,
              disabled: save.isPending || plan.isPending,
              "aria-label": "Stop when the person replies",
              onCheckedChange: (on: boolean) => void write(plan.data?.items ?? [], on),
            }}
          />
          <p className="flex items-center justify-between gap-3 py-1 text-sm">
            <span>The person asks for no more messages</span>
            <span className="text-[0.8125rem] text-muted-foreground">Always</span>
          </p>
        </section>
        <section className="grid gap-1">
          <h2 className="text-sm font-medium">Quiet cards</h2>
          <SettingSentence
            before={`A card on ${step.name} is marked quiet${step.quietDays > 0 ? " after" : ""}`}
            value={quietWords(step.quietDays)}
            hasAfter={step.quietDays > 0}
            after="with no contact by staff and no reply"
            hasSays
            says="Nothing is sent and the card stays where it is."
            selectTriggerProps={{
              value: String(step.quietDays),
              onValueChange: (days: string) =>
                void onQuietDays(stepId, Number(days)).catch(() =>
                  setRefused("That could not be saved. Try again soon."),
                ),
            }}
            selectTriggerChildren={QUIET_DAYS.map((days) => (
              <SelectItem key={days} value={String(days)}>
                {quietWords(days)}
              </SelectItem>
            ))}
          />
        </section>
      </div>
      {adding && (
        <FollowUpSheet
          pipelines={pipelines}
          texts={texts}
          step={step.name}
          staff={staff}
          offers={offers}
          words={words}
          saving={save.isPending}
          onClose={() => setAdding(false)}
          onAdd={async (item) => {
            const taken = new Set(items.map((x) => x.id));
            let n = items.length + 1;
            while (taken.has(`f${n}`)) n += 1;
            if (await write([...items, { ...item, id: `f${n}` }], stopOnReply)) setAdding(false);
          }}
        />
      )}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>These texts are not offers?</AlertDialogTitle>
            <AlertDialogDescription>
              Every text on {step.name} will go without a yes to offers by text. Say so only if none
              of them sells anything: a text that does, sent to someone who has not said yes, can
              break spam law.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep as offers</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAsking(false);
                void write(plan.data?.items ?? [], stopOnReply, false);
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
