// What opens a price that is not for everyone (stage 170, ADRs 2300 and 2301), asked for in place by
// a web block that sells something: which card they have, which staff then check, or their postcode.
// The price is theirs once staff say yes, so a card asked for is never bought here and now; a
// postcode is, and the caller tries again. Who it is for, and what counts, is the host's.
import { forgetAfter, type WhoAsk, type WhoHooks, whoErrorWords } from "@composable-os/client";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

export function WhoCanStep({
  asked,
  hooks,
  onGiven,
  onSent,
  onCancel,
}: {
  asked: WhoAsk;
  hooks: WhoHooks;
  /** Their postcode is kept: the caller tries again. */
  onGiven: () => void;
  /** Staff have been asked to check their card: the caller reads its list again. */
  onSent?: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const send = hooks.useSendProof();
  const give = hooks.useGivePostcode();
  const [kind, setKind] = useState(asked.proofs[0]?.id ?? "");
  const [postcode, setPostcode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(asked.needs === "proof_waiting");
  const whose = asked.self || !asked.name ? "your" : `${asked.name}'s`;
  const person = asked.self ? {} : { personId: asked.personId };

  async function keep() {
    if (asked.needs === "postcode" && !postcode.trim()) {
      setProblem("Add a postcode");
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      if (asked.needs === "postcode") {
        await forgetAfter(give, { postcode: postcode.trim(), ...person });
        onGiven();
      } else {
        await send.mutateAsync({ kindId: kind, ...person });
        setSent(true);
        onSent?.();
      }
    } catch (error) {
      setProblem(whoErrorWords(error));
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Button
      type="button"
      variant="outline"
      className="max-md:h-11"
      disabled={busy}
      onClick={onCancel}
    >
      Back
    </Button>
  );

  if (sent) {
    return (
      <section className="grid max-w-sm gap-4" aria-label={asked.title}>
        <div className="grid gap-1.5" role="status">
          <p className="font-medium">We'll check it today</p>
          <p className="text-sm text-muted-foreground">
            Show {whose} card at the desk next time you're in. {asked.title} is{" "}
            {asked.self ? "yours" : "theirs"} once we've seen it, and we'll email you.
          </p>
        </div>
        <div>{back}</div>
      </section>
    );
  }
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label={asked.title}
      onSubmit={(event) => {
        event.preventDefault();
        void keep();
      }}
    >
      {asked.needs === "postcode" ? (
        <Field className="gap-1.5">
          <FieldLabel htmlFor={`${id}-postcode`}>
            {asked.self || !asked.name ? "Your postcode" : `${asked.name}'s postcode`}
          </FieldLabel>
          <Input
            id={`${id}-postcode`}
            autoComplete="postal-code"
            maxLength={12}
            className="max-md:h-11"
            aria-invalid={problem ? true : undefined}
            value={postcode}
            onChange={(event) => {
              setPostcode(event.target.value);
              setProblem(null);
            }}
          />
          <p className="text-sm text-muted-foreground">
            {asked.title} is for locals, so we need to know where{" "}
            {asked.self ? "you live" : "they live"}.
          </p>
        </Field>
      ) : (
        <div className="grid gap-2">
          <p>
            {asked.title} is for people with proof.{" "}
            {asked.proofs.length > 1 ? "Which card is it?" : `Show us ${whose} card.`}
          </p>
          {asked.proofs.length > 1 ? (
            <RadioGroup
              className="gap-1"
              aria-label="Which card"
              value={kind}
              onValueChange={setKind}
            >
              {asked.proofs.map((proof) => (
                <Field key={proof.id} orientation="horizontal" className="min-h-11">
                  <RadioGroupItem id={`${id}-${proof.id}`} value={proof.id} />
                  <FieldLabel htmlFor={`${id}-${proof.id}`} className="font-normal">
                    {proof.name}
                  </FieldLabel>
                </Field>
              ))}
            </RadioGroup>
          ) : (
            <p className="font-medium">{asked.proofs[0]?.name}</p>
          )}
        </div>
      )}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          {asked.needs === "postcode" ? "Continue" : "Ask us to check it"}
        </Button>
        {back}
      </div>
    </Form>
  );
}
