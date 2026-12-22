// Saved messages for texts (stage 98 step 4, ADR 1320 decision 15), for the web: the business's
// own starting texts and the ones its product ships, on one page. A message has a name
// (required), the message (required) and the moment a screen starts the box with it (optional,
// from the moments the page names). A starter is marked; it can be reworded and its original put
// back, and it cannot be removed.
//
// The host holds every rule: two texts at most, who may save, what a starter is.
import {
  fillTextDetails,
  measureText,
  type SavedText,
  TEXTS_MOST,
  type TextsHooks,
  withoutOddCharacters,
} from "@composable-os/client";
import { type FormEvent, useId, useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Conversation } from "../ui-conversation/conversation.tsx";
import { Field, FieldError, FieldLabel, FieldNeed } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton } from "../ui-item/item.tsx";
import { MessageWriter, type WriterDetail } from "../ui-message-writer/message-writer.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { cn } from "../ui-utils/utils.ts";

type Hooks = Pick<
  TextsHooks,
  "useSavedTexts" | "useSaveText" | "useRemoveSavedText" | "useRestoreSavedText"
>;

/** A moment a screen starts the box with a saved message. */
export interface SavedTextMoment {
  key: string;
  label: string;
}

const NEW = "new";
const NO_MOMENT = "none";

const messageOf = (error: unknown) =>
  error !== null && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : "";

export function SavedTexts({
  texts,
  details: more = [],
  moments = [],
  sample,
  className,
}: {
  texts: Hooks;
  /** More details the page's product adds, each with a sample value. The host lists its own. */
  details?: WriterDetail[];
  /** The moments a screen starts the box with a message. None: the field is not shown. */
  moments?: SavedTextMoment[];
  /** The sample person's first name, for "As Aroha gets it". */
  sample: string;
  className?: string;
}) {
  const list = texts.useSavedTexts();
  const [chosen, setChosen] = useState<string | null>(null);

  if (list.isPending) return <p aria-busy="true">Loading…</p>;
  if (list.error || !list.data) {
    return <FieldError>The saved messages could not be loaded. Try again soon.</FieldError>;
  }
  const items = list.data.items;
  // The host's details, the sample person's first name put in for theirs.
  const details: WriterDetail[] = [
    ...list.data.details.map((d) => ({
      key: d.key,
      value: d.key === "first name" ? sample : d.value,
    })),
    ...more,
  ];
  const current = chosen === NEW ? null : (items.find((s) => s.id === chosen) ?? null);
  const open = chosen === NEW || current !== null;

  return (
    <div className={cn("grid gap-6 md:grid-cols-2", className)} data-cos="block:texts.saved">
      <div className="grid content-start gap-2">
        <div>
          <Button type="button" size="sm" onClick={() => setChosen(NEW)}>
            New saved message
          </Button>
        </div>
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No saved messages yet</p>
        ) : (
          <ul className="grid gap-1" aria-label="Saved messages">
            {items.map((s) => (
              <li key={s.id}>
                <ItemButton
                  className="w-full flex-col items-start gap-0.5 text-left"
                  aria-current={s.id === chosen ? "true" : undefined}
                  onClick={() => setChosen(s.id)}
                >
                  <span className="flex items-center gap-2 font-medium text-sm">
                    {s.name}
                    {s.starter && <Badge variant="secondary">Starter</Badge>}
                  </span>
                  <span className="line-clamp-2 text-muted-foreground text-sm">{s.words}</span>
                </ItemButton>
              </li>
            ))}
          </ul>
        )}
      </div>
      {open && (
        <SavedTextForm
          key={current?.id ?? NEW}
          texts={texts}
          saved={current}
          details={details}
          moments={moments}
          sample={sample}
          onDone={async (id) => {
            await list.refetch?.();
            setChosen(id);
          }}
        />
      )}
    </div>
  );
}

function SavedTextForm({
  texts,
  saved,
  details,
  moments,
  sample,
  onDone,
}: {
  texts: Hooks;
  saved: SavedText | null;
  details: WriterDetail[];
  moments: SavedTextMoment[];
  sample: string;
  onDone: (id: string | null) => Promise<void>;
}) {
  const save = texts.useSaveText();
  const remove = texts.useRemoveSavedText();
  const restore = texts.useRestoreSavedText();
  const nameId = useId();
  const wordsId = useId();
  const [name, setName] = useState(saved?.name ?? "");
  const [words, setWords] = useState(saved?.words ?? "");
  const [moment, setMoment] = useState(saved?.readyWhen ?? NO_MOMENT);
  const [problem, setProblem] = useState("");

  const filled = fillTextDetails(words, details).trim();
  const count = measureText(filled);
  const missing = [!name.trim() && "a name", !words.trim() && "the message"].filter(Boolean);
  const busy = save.isPending || remove.isPending || restore.isPending;

  async function run(what: () => Promise<string | null>) {
    setProblem("");
    try {
      await onDone(await what());
    } catch (error) {
      setProblem(messageOf(error) || "That was not saved. Try again.");
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (missing.length || count.texts > TEXTS_MOST) return;
    void run(async () => {
      const made = await save.mutateAsync({
        ...(saved ? { id: saved.id, version: saved.version } : {}),
        name: name.trim(),
        words: words.trim(),
        readyWhen: moment === NO_MOMENT ? null : moment,
      });
      return made.id;
    });
  }

  return (
    <form className="grid content-start gap-4" onSubmit={onSubmit}>
      <Field>
        <FieldLabel htmlFor={nameId}>
          Name <FieldNeed need="required" />
        </FieldLabel>
        <Input
          id={nameId}
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={wordsId}>
          Message <FieldNeed need="required" />
        </FieldLabel>
        <MessageWriter
          alone
          fieldId={wordsId}
          value={words}
          onValueChange={setWords}
          label="Message"
          placeholder="Write the message"
          count={count}
          most={TEXTS_MOST}
          onTakeOut={() => setWords(withoutOddCharacters(words))}
          details={details}
        />
      </Field>
      {moments.length > 0 && (
        <Field>
          <FieldLabel>
            Written ready when <FieldNeed need="optional" />
          </FieldLabel>
          <Select value={moment} onValueChange={setMoment}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_MOMENT}>Never</SelectItem>
              {moments.map((m) => (
                <SelectItem key={m.key} value={m.key}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {filled && (
        <div className="grid gap-2">
          <h2 className="font-medium text-sm">As {sample} gets it</h2>
          <Conversation
            className="max-h-64 rounded-md border"
            texts={[]}
            empty=""
            draft={filled}
            label={`As ${sample} gets it`}
          />
        </div>
      )}
      {problem && <FieldError>{problem}</FieldError>}
      <div className="flex flex-wrap items-center gap-2">
        {saved?.starter && saved.reworded && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void run(async () => (await restore.mutateAsync({ id: saved.id })).id)}
          >
            Put back the original
          </Button>
        )}
        {saved && !saved.starter && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await remove.mutateAsync({ id: saved.id });
                return null;
              })
            }
          >
            Remove
          </Button>
        )}
        <span className="ml-auto text-muted-foreground text-xs">
          {missing.length > 0 && `Add ${missing.join(" and ")} to save.`}
        </span>
        <Button
          type="submit"
          size="sm"
          disabled={busy || missing.length > 0 || count.texts > TEXTS_MOST}
        >
          Save
        </Button>
      </div>
    </form>
  );
}
