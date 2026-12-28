// The note composer (stage 56 step 2), for the web: a staff screen writes a note about a Person
// (and, beside them, a class, a session, a job): it picks a kind, fills the kind's template (or
// writes the note, for a kind with none) and picks who reads it from the levels the host lists
// for that kind. Bookings' class list (stage 56 step 4) opens it with the Session note kind.
//
// Everything it offers is the host's (note.kinds.list), and the host checks the note again in
// full when it is written (activity.log): a level below the kind's lowest, a required section left
// empty, a note kept tighter than staff about anything but one Person are refused there, and the
// refusal is shown here. What a person writes stays in this block's memory until that one call.
import {
  blankDraft,
  draftForKind,
  forgetAfter,
  levelWords,
  missingFromDraft,
  missingWords,
  type NoteAbout,
  type NoteDraft,
  type NoteKind,
  type NoteLevel,
  type NotesHooks,
  noteInput,
  noteRefusalWords,
} from "@composable-os/client";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { cn } from "../ui-utils/utils.ts";

type Hooks = Pick<NotesHooks, "useNoteKinds" | "useWriteNote">;

export function NoteComposer({
  notes,
  about,
  kindKey,
  startsWith = "",
  onWritten,
  className,
}: {
  notes: Hooks;
  /** What the note is about: one Person for a note kept tighter than staff, and what it was on. */
  about: NoteAbout[];
  /** The kind it starts on, by its key (`session` for a class list). Default: the first listed. */
  kindKey?: string;
  /** What the note starts with, to be changed (an accident's place and time): its first part. */
  startsWith?: string;
  /** Told the new note's id once the host has written it. */
  onWritten?: (id: string) => void;
  className?: string;
}) {
  const kinds = notes.useNoteKinds();
  if (kinds.isPending) return <PageSkeleton inPage shape="form" />;
  if (kinds.error || !kinds.data?.items.length) {
    return <FieldError>The kinds of note could not be loaded. Try again soon.</FieldError>;
  }
  const items = kinds.data.items;
  const first = items.find((k) => k.key === kindKey) ?? items[0];
  if (!first) return null;
  return (
    <Composer
      kinds={items}
      first={first}
      notes={notes}
      about={about}
      startsWith={startsWith}
      onWritten={onWritten}
      className={className}
    />
  );
}

function Composer({
  kinds,
  first,
  notes,
  about,
  startsWith,
  onWritten,
  className,
}: {
  kinds: NoteKind[];
  first: NoteKind;
  notes: Hooks;
  about: NoteAbout[];
  startsWith: string;
  onWritten: ((id: string) => void) | undefined;
  className: string | undefined;
}) {
  const id = useId();
  const write = notes.useWriteNote();
  const [draft, setDraft] = useState<NoteDraft>(() => {
    const blank = blankDraft(first);
    const part = first.sections[0]?.key;
    return part
      ? { ...blank, sections: startsWith ? { [part]: startsWith } : {} }
      : { ...blank, body: startsWith };
  });
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const kind = kinds.find((k) => k.id === draft.kindId) ?? first;
  const missing = missingFromDraft(kind, draft);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaid(null);
    // Every required section is written by now (the form's check); what is left is a kind whose
    // sections are all optional, with none of them written.
    if (missing.length) {
      setError("Write something in the note first.");
      return;
    }
    try {
      const written = await forgetAfter(write, noteInput(kind, draft, about));
      setDraft(blankDraft(kind));
      setSaid("Note saved.");
      onWritten?.(written.id);
    } catch (refused) {
      setError(noteRefusalWords(refused));
    }
  }

  return (
    <Form className={cn("grid gap-4", className)} onSubmit={submit} aria-label="Write a note">
      <Field className="gap-2">
        <FieldLabel htmlFor={`${id}-kind`}>Kind</FieldLabel>
        <Select
          value={kind.id}
          onValueChange={(value) => {
            const next = kinds.find((k) => k.id === value);
            if (next) setDraft(draftForKind(draft, next));
          }}
        >
          <SelectTrigger id={`${id}-kind`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {kinds.map((k) => (
              <SelectItem key={k.id} value={k.id}>
                {k.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {kind.sections.length ? (
        kind.sections.map((section) => (
          <Field
            key={section.key}
            className="grid gap-2"
            // Each section's need is the note kind's own setting (screen standard E2).
            need={section.required ? "required" : "optional"}
            missing={missingWords(section.label)}
          >
            <FieldLabel htmlFor={`${id}-${section.key}`}>{section.label}</FieldLabel>
            {section.hint ? (
              <p id={`${id}-${section.key}-hint`} className="text-muted-foreground text-sm">
                {section.hint}
              </p>
            ) : null}
            <Textarea
              id={`${id}-${section.key}`}
              className="min-h-20"
              aria-describedby={section.hint ? `${id}-${section.key}-hint` : undefined}
              value={draft.sections[section.key] ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  sections: { ...draft.sections, [section.key]: e.target.value },
                })
              }
            />
          </Field>
        ))
      ) : (
        <Field need="required" missing="Write the note" className="gap-2">
          <FieldLabel htmlFor={`${id}-body`}>Note</FieldLabel>
          <Textarea
            id={`${id}-body`}
            className="min-h-28"
            value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          />
        </Field>
      )}

      <FieldSet className="gap-2">
        <FieldLegend variant="label" className="mb-1">
          Who can read it
        </FieldLegend>
        <RadioGroup
          className="gap-2"
          aria-label="Who can read it"
          value={draft.level}
          onValueChange={(level) => setDraft({ ...draft, level: level as NoteLevel })}
        >
          {kind.levels.map((level: NoteLevel) => (
            <Field key={level} orientation="horizontal" className="items-start">
              <RadioGroupItem id={`${id}-level-${level}`} value={level} className="mt-0.5" />
              <FieldLabel htmlFor={`${id}-level-${level}`} className="block font-normal">
                <span className="font-medium">{levelWords(level).label}</span>
                <span className="text-muted-foreground block">{levelWords(level).hint}</span>
              </FieldLabel>
            </Field>
          ))}
        </RadioGroup>
      </FieldSet>

      {error ? <FieldError>{error}</FieldError> : null}
      {said ? <p role="status">{said}</p> : null}
      <div>
        <Button type="submit" disabled={write.isPending}>
          {write.isPending ? "Saving…" : "Save note"}
        </Button>
      </div>
    </Form>
  );
}
