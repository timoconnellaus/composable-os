// Warnings (stage 180), for the web: each warning, suspension and set fee the signed-in customer or
// their child was given, what they were told, what was said since, and "Tell us your side". What
// staff wrote down for themselves is never here (`me.warnings`). Shown in My account when the host
// lists the section (`me.portal`). It has no drawing of its own: laid out as the credit section.
import {
  accountTime,
  type MyWarning,
  type WarningsHooks,
  warningAuthor,
  warningErrorWords,
  warningNotes,
  warningTitle,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export function YourWarnings({ warnings }: { warnings: WarningsHooks }) {
  const mine = warnings.useWarnings();
  if (mine.isPending) return <PageSkeleton inPage shape="list" label="your warnings" />;
  if (mine.error || !mine.data) {
    return (
      <div className="grid gap-2">
        <FieldError>We could not load your warnings.</FieldError>
        <div>
          <Button type="button" variant="outline" onClick={() => mine.refetch?.()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  const { items } = mine.data;
  if (!items.length) return <p className="text-muted-foreground text-sm">You have no warnings.</p>;
  return (
    <ul className="divide-y rounded-md border">
      {items.map((warning) => (
        <OneWarning
          key={warning.id}
          warning={warning}
          warnings={warnings}
          onAnswered={mine.refetch}
        />
      ))}
    </ul>
  );
}

function OneWarning({
  warning,
  warnings,
  onAnswered,
}: {
  warning: MyWarning;
  warnings: WarningsHooks;
  onAnswered: (() => unknown) | undefined;
}) {
  return (
    <li className="grid gap-3 p-3" data-warning={warning.id}>
      <div className="grid gap-0.5">
        <h3 className="break-words font-medium">{warningTitle(warning)}</h3>
        {warningNotes(warning).map((note) => (
          <p key={note} className="text-muted-foreground text-sm break-words">
            {note}
          </p>
        ))}
      </div>
      {warning.told ? (
        <p className="text-sm break-words whitespace-pre-line">{warning.told}</p>
      ) : null}
      {warning.messages.length ? (
        <ul className="grid gap-2" aria-label="What was said">
          {warning.messages.map((m) => (
            <li key={`${m.at} ${m.words}`} className="grid gap-0.5 rounded-md bg-muted p-3 text-sm">
              <span className="font-medium">{warningAuthor(m)}</span>
              <span className="break-words whitespace-pre-line">{m.words}</span>
              <span className="text-muted-foreground">{accountTime(m.at)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {warning.mayAnswer ? (
        <TellYourSide warning={warning} warnings={warnings} onAnswered={onAnswered} />
      ) : null}
    </li>
  );
}

function TellYourSide({
  warning,
  warnings,
  onAnswered,
}: {
  warning: MyWarning;
  warnings: WarningsHooks;
  onAnswered: (() => unknown) | undefined;
}) {
  const answer = warnings.useAnswerWarning();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const label = warning.messages.length ? "Write again" : "Tell us your side";
  if (!open) {
    return (
      <div className="grid gap-2">
        {sent ? (
          <p role="status" className="text-sm">
            Sent. We'll read it and answer here.
          </p>
        ) : null}
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSent(false);
              setOpen(true);
            }}
          >
            {label}
          </Button>
        </div>
      </div>
    );
  }
  const id = `warning-${warning.id}`;
  return (
    <Form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setProblem(null);
        try {
          await answer.mutateAsync({ id: warning.id, words: words.trim() });
          setWords("");
          setOpen(false);
          setSent(true);
          onAnswered?.();
        } catch (error) {
          setProblem(warningErrorWords(error));
        }
      }}
    >
      <Field need="required" missing="Write something first" className="gap-1">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Textarea
          id={id}
          rows={4}
          maxLength={2000}
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={answer.isPending}>
          Send
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}
