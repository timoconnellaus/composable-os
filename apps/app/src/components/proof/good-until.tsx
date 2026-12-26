// "Good until" with its day, and yes or no: how staff answer someone's card (stage 170, ADR 2301),
// on Cards to check and on their page. The day suggested is the host's, by the kind of proof.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { useId, useState } from "react";

export function GoodUntil({
  suggested,
  yes = "Yes",
  about,
  busy,
  onYes,
  onNo,
}: {
  /** The last day of a yes given today. */
  suggested: string;
  /** What the yes button says. */
  yes?: string;
  /** Whose and what, for a screen reader: "Priya Nair, Student". */
  about: string;
  busy: boolean;
  onYes: (goodUntil: string) => void;
  /** Left out: there is nothing to refuse (a card shown at the desk). */
  onNo?: ((words: string) => void) | undefined;
}) {
  const id = useId();
  const [until, setUntil] = useState(suggested);
  const [refusing, setRefusing] = useState(false);
  const [words, setWords] = useState("");
  if (refusing && onNo) {
    return (
      <Form
        className="grid w-full max-w-md gap-3"
        aria-label={`Say no to ${about}`}
        onSubmit={(event) => {
          event.preventDefault();
          onNo(words.trim());
        }}
      >
        <Field need="optional" className="gap-1.5">
          <FieldLabel htmlFor={`${id}-why`}>What to tell them</FieldLabel>
          <Input
            id={`${id}-why`}
            className="max-md:h-11"
            maxLength={300}
            autoComplete="off"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="max-md:h-11" disabled={busy}>
            Say no
          </Button>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11"
            onClick={() => setRefusing(false)}
          >
            Back
          </Button>
        </div>
      </Form>
    );
  }
  return (
    <Form
      className="flex flex-wrap items-center gap-2"
      aria-label={about}
      onSubmit={(event) => {
        event.preventDefault();
        if (until) onYes(until);
      }}
    >
      <FieldLabel htmlFor={`${id}-until`} className="font-normal">
        Good until
      </FieldLabel>
      <Input
        id={`${id}-until`}
        type="date"
        className="w-auto max-md:h-11"
        value={until}
        onChange={(event) => setUntil(event.target.value)}
      />
      <Button type="submit" className="max-md:h-11" disabled={busy || !until}>
        {yes}
      </Button>
      {onNo ? (
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={busy}
          onClick={() => setRefusing(true)}
        >
          No
        </Button>
      ) : null}
    </Form>
  );
}
