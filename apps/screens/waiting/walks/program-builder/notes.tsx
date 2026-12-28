// The two notes on an exercise: one for the member, one only coaches see.
import { Button } from "@composable-os/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@composable-os/ui/components/popover";
import { toast } from "@composable-os/ui/components/sonner";
import { Textarea } from "@composable-os/ui/components/textarea";
import { cn } from "@composable-os/ui/lib/utils";
import { EyeIcon, PencilIcon, PlusIcon, StethoscopeIcon } from "lucide-react";
import { type ReactElement, useLayoutEffect, useRef, useState } from "react";
import type { ProgramExercise } from "./model.ts";
import { onPhone } from "./phone.ts";

type NoteKind = "note" | "coachNote";

const NOTES = {
  note: {
    name: "Note",
    add: "Add note",
    removed: "Note removed",
    seen: "The member sees this.",
    example: "Keep your heels down",
    Icon: PencilIcon,
  },
  coachNote: {
    name: "Coach note",
    add: "Add coach note",
    removed: "Coach note removed",
    seen: "Only coaches see this.",
    example: "Show it from the side first",
    Icon: EyeIcon,
  },
};

/** Before an Undo moves focus: a toast that still holds it takes the next press's focus away. */
export const leaveToast = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

/** What the notes are on: an exercise, a level or a block. */
type Noted = Pick<ProgramExercise, NoteKind>;

interface NoteProps {
  kind: NoteKind;
  exercise: Noted;
  /** Given what changes, so an Undo pressed later leaves the rest as it is by then. */
  onChange: (change: Noted) => void;
}

/** The note in full, to read or change. Escape leaves it as it was; any other way out keeps it. */
function NotePopup({ kind, exercise, onChange, children }: NoteProps & { children: ReactElement }) {
  const { name, seen, example, removed } = NOTES[kind];
  const kept = exercise[kind] ?? "";
  const [draft, setDraft] = useState<string>();
  const dropped = useRef(false);
  const keep = (text: string) => onChange({ [kind]: text.trim() });
  // The button that was pressed goes when a note is added, so focus moves to what took its place.
  const card = useRef<HTMLElement>(null);
  const focusNote = () =>
    requestAnimationFrame(() =>
      card.current?.querySelector<HTMLElement>(`[data-note="${kind}"]`)?.focus(),
    );
  const close = () => {
    if (!dropped.current && draft !== undefined && draft.trim() !== kept) keep(draft);
    dropped.current = false;
    setDraft(undefined);
  };
  return (
    <Popover
      modal={onPhone()}
      open={draft !== undefined}
      onOpenChange={(open) => (open ? setDraft(kept) : close())}
    >
      <PopoverTrigger
        asChild
        data-note={kind}
        ref={(el) => {
          if (el) card.current = el.closest("article, [data-notes]");
        }}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        data-sheet=""
        align="start"
        aria-label={name}
        className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3"
        onEscapeKeyDown={() => {
          dropped.current = true;
        }}
      >
        <PopoverHeader>
          <PopoverTitle>{name}</PopoverTitle>
          <PopoverDescription>{seen}</PopoverDescription>
        </PopoverHeader>
        <Textarea
          aria-label={name}
          className="max-h-60 phone:min-h-32"
          placeholder={example}
          value={draft ?? ""}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              close();
              focusNote();
            }
          }}
        />
        <div className="flex justify-end gap-2">
          {kept ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(undefined);
                keep("");
                focusNote();
                toast(removed, {
                  action: {
                    label: "Undo",
                    onClick: () => {
                      leaveToast();
                      keep(kept);
                      focusNote();
                    },
                  },
                });
              }}
            >
              Remove
            </Button>
          ) : null}
          <Button
            size="sm"
            onClick={() => {
              close();
              focusNote();
            }}
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Beside the name, always: a press writes the note or opens it. It stands out once there is one. */
export function NoteIcon(props: NoteProps) {
  const { name, add, Icon } = NOTES[props.kind];
  const written = Boolean(props.exercise[props.kind]);
  return (
    <NotePopup {...props}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={written ? name : add}
        title={written ? name : add}
        className={cn(
          "relative z-10",
          written ? "bg-foreground/10 text-foreground" : "text-muted-foreground",
        )}
      >
        <Icon aria-hidden />
      </Button>
    </NotePopup>
  );
}

/** Beside the name only when a clinician has written one. Only for reading: it is written elsewhere. */
export function ClinicianNotes({ exercise }: { exercise: ProgramExercise }) {
  const notes = exercise.clinicianNotes ?? [];
  if (notes.length === 0) return null;
  const name = notes.length === 1 ? "Clinician note" : "Clinician notes";
  return (
    <Popover modal={onPhone()}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={name}
          title={name}
          className="relative z-10 bg-kind-amber/25 text-foreground hover:bg-kind-amber/40"
        >
          <StethoscopeIcon aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-sheet=""
        align="start"
        aria-label={name}
        className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 text-sm"
      >
        <PopoverTitle>{name}</PopoverTitle>
        {notes.map((note) => (
          <div key={note.text} className="flex flex-col gap-0.5">
            <p>{note.text}</p>
            <p className="text-muted-foreground">{note.by}</p>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function AddNote(props: NoteProps) {
  if (props.exercise[props.kind]) return null;
  return (
    <NotePopup {...props}>
      <Button variant="ghost" size="sm" className="font-normal text-muted-foreground">
        <PlusIcon aria-hidden />
        {NOTES[props.kind].add}
      </Button>
    </NotePopup>
  );
}

/** The coach note on an open card, cut to two lines. A press on the words changes them. */
export function CoachNote(props: Omit<NoteProps, "kind">) {
  const text = props.exercise.coachNote;
  const [all, setAll] = useState(false);
  const [cut, setCut] = useState(false);
  const words = useRef<HTMLSpanElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: other words can be cut where these were not
  useLayoutEffect(() => {
    const el = words.current;
    if (!el || all) return;
    const look = () => setCut(el.scrollHeight > el.clientHeight + 1);
    look();
    const seen = new ResizeObserver(look);
    seen.observe(el);
    return () => seen.disconnect();
  }, [text, all]);
  if (!text) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
      <EyeIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col items-start">
        <NotePopup kind="coachNote" {...props}>
          <button
            type="button"
            className="cursor-pointer rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="sr-only">Coach note: </span>
            <span ref={words} className={cn("whitespace-pre-line", !all && "line-clamp-2")}>
              {text}
            </span>
          </button>
        </NotePopup>
        {cut ? (
          <Button
            variant="link"
            size="sm"
            aria-expanded={all}
            className="h-7 px-0"
            onClick={() => setAll(!all)}
          >
            {all ? "Show less" : "Show more"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Beside an exercise that is only listed: a clinician has written about it. */
export function ClinicianMark({ notes }: { notes: { text: string; by: string }[] }) {
  return (
    <span
      title={notes.map((n) => `${n.text} ${n.by}`).join("\n")}
      className="grid size-6 shrink-0 place-items-center rounded-full bg-kind-amber/25 text-foreground"
    >
      <StethoscopeIcon aria-hidden className="size-3.5" />
      <span className="sr-only">Clinician note</span>
    </span>
  );
}
