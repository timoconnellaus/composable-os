// A parent or guardian signs that a child may join (stage 163, ADR 2232), for the web: shown in
// place when the host refused a booking or a plan until it is done (`guardian_signs`), or from
// Family. A parent reads the sentence, says what they are to the child and types their name.
// Someone who joins alone gives a parent's name and email instead, and that parent is sent a link.
// Who has to sign, the sentence and the link are the host's; what is typed is in this component's
// memory only.
import {
  familyErrorWords,
  forgetAfter,
  RELATIONSHIPS,
  type SigningHooks,
  type SigningRefusal,
} from "@composable-os/client";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";

type Asked = Pick<SigningRefusal, "personId" | "self" | "name" | "state" | "by">;

interface StepProps {
  /** The host's refusal, or the child's own state from Family. */
  asked: Asked;
  hooks: SigningHooks;
  /** Signed: the caller tries again. */
  onSigned: () => Promise<void> | void;
  onCancel: () => void;
}

export function SignStep(props: StepProps) {
  return props.asked.self ? <AskParent {...props} /> : <ParentSigns {...props} />;
}

function Buttons({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

function ParentSigns({ asked, hooks, onSigned, onCancel }: StepProps) {
  const id = useId();
  const statement = hooks.useSignStatement(asked.personId);
  const sign = hooks.useSignForChild();
  const [relationship, setRelationship] = useState<string | null>(null);
  const [typedName, setTypedName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!relationship) {
      setProblem(`Choose what you are to ${asked.name}`);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await forgetAfter(sign, {
        personId: asked.personId,
        typedName: typedName.trim(),
        relationship,
      });
      await onSigned();
    } catch (error) {
      setProblem(familyErrorWords(error));
    } finally {
      setBusy(false);
    }
  }

  if (statement.error) return <FieldError>We could not load this. Try again soon.</FieldError>;
  if (!statement.data) return <PageSkeleton inPage shape="form" label="what to sign" />;
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label={`Sign for ${asked.name}`}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h3 className="text-base font-semibold">{`Sign for ${asked.name}`}</h3>
      <p>{statement.data.statement}</p>
      <div className="grid gap-1">
        <span id={`${id}-who`} className="text-sm font-medium">{`I am ${asked.name}'s`}</span>
        <RadioGroup
          className="gap-0"
          aria-labelledby={`${id}-who`}
          value={relationship ?? ""}
          onValueChange={setRelationship}
        >
          {RELATIONSHIPS.map((r) => (
            <FieldLabel
              key={r}
              className="flex min-h-11 cursor-pointer items-center gap-3 border-0 p-0 font-normal"
            >
              <RadioGroupItem value={r} />
              {r}
            </FieldLabel>
          ))}
        </RadioGroup>
      </div>
      <Field need="required" missing="Type your name to sign" className="gap-2">
        <FieldLabel htmlFor={`${id}-name`}>Your full name</FieldLabel>
        <Input
          id={`${id}-name`}
          autoComplete="name"
          maxLength={200}
          value={typedName}
          onChange={(e) => setTypedName(e.target.value)}
        />
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Buttons>
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          {`Sign for ${asked.name}`}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={busy}
          onClick={onCancel}
        >
          Back
        </Button>
      </Buttons>
    </Form>
  );
}

function AskParent({ asked, hooks, onCancel }: StepProps) {
  const id = useId();
  const ask = hooks.useAskToSign();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [waitingFor, setWaitingFor] = useState(asked.state === "waiting" ? asked.by : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setProblem(null);
    setBusy(true);
    try {
      await forgetAfter(ask, { name: name.trim(), email: email.trim() });
      setWaitingFor(name.trim());
    } catch (error) {
      setProblem(familyErrorWords(error));
    } finally {
      setBusy(false);
    }
  }

  if (waitingFor) {
    return (
      <div className="grid max-w-sm gap-4">
        <div className="grid gap-1" role="status">
          <h3 className="text-base font-semibold">{`Waiting for ${waitingFor} to sign`}</h3>
          <p>
            They have an email from us with a link. We'll email you when it's done, and then you can
            join.
          </p>
        </div>
        <Buttons>
          <Button type="button" className="max-md:h-11" onClick={onCancel}>
            Back
          </Button>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11"
            onClick={() => setWaitingFor(null)}
          >
            Send another link
          </Button>
        </Buttons>
      </div>
    );
  }
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label="A parent or guardian signs"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <div className="grid gap-1">
        <h3 className="text-base font-semibold">A parent or guardian signs</h3>
        <p>We'll email them a link to read and sign. You can join once they have.</p>
      </div>
      <Field need="required" missing="Add their name" className="gap-2">
        <FieldLabel htmlFor={`${id}-name`}>Their name</FieldLabel>
        <Input
          id={`${id}-name`}
          maxLength={120}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field need="required" missing="Add their email" className="gap-2">
        <FieldLabel htmlFor={`${id}-email`}>Their email</FieldLabel>
        <Input
          id={`${id}-email`}
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <Buttons>
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          Send them the link
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          disabled={busy}
          onClick={onCancel}
        >
          Back
        </Button>
      </Buttons>
    </Form>
  );
}
