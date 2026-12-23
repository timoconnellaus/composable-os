// A new enquiry added by staff (stage 103 step 4): a first name, one way to reach the person,
// where they came from and a note. The host decides whether this is someone already on file
// (`x.pipelines.cardAdd`); when it may be, the people it may be are shown and staff choose.
import {
  capital,
  type NewEnquiry,
  offersRecord,
  type PipelinesHooks,
  type PipelinesWords,
  possibleDuplicates,
  refusalOf,
} from "@composable-os/pack-pipelines/client";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

type Hooks = Pick<PipelinesHooks, "useSources" | "useAddCard" | "useRecordOffers">;

function Asked({
  label,
  missing,
  empty,
  children,
}: {
  label: string;
  /** What a required field says when it is missed; without it the field is optional. */
  missing?: string;
  /** For a field the form reads itself: whether it is empty. */
  empty?: boolean;
  children: ReactNode;
}) {
  const body = (
    <>
      <FieldLabel>{label}</FieldLabel>
      {children}
    </>
  );
  return missing ? (
    <Field need="required" missing={missing} empty={empty}>
      {body}
    </Field>
  ) : (
    <Field need="optional">{body}</Field>
  );
}

export function EnquirySheet({
  words,
  pipelines,
  pipelineId,
  firstStep,
  onClose,
  onAdded,
}: {
  words: PipelinesWords;
  pipelines: Hooks;
  pipelineId: string;
  /** The step a new enquiry starts on, for the button. */
  firstStep: string;
  onClose: () => void;
  onAdded: (words: string) => void;
}) {
  const sources = pipelines.useSources();
  const add = pipelines.useAddCard();
  const record = pipelines.useRecordOffers();
  const [offers, setOffers] = useState<"yes" | "no" | "">("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [instagram, setInstagram] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [note, setNote] = useState("");
  const [maybe, setMaybe] = useState<{ id: string; name: string }[]>([]);
  const [refused, setRefused] = useState<string | null>(null);
  const formId = useId();

  const byStaff = (sources.data?.items ?? []).filter((s) => s.how === "staff");
  const reachable = [mobile, email, instagram].some((v) => v.trim());
  const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");

  async function save(as: { personId: string } | { confirmNew: boolean }) {
    setRefused(null);
    const input: NewEnquiry = {
      pipelineId,
      sourceId,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...("personId" in as
        ? { personId: as.personId }
        : {
            confirmNew: as.confirmNew,
            person: {
              firstName: firstName.trim(),
              ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
              ...(mobile.trim() ? { mobile: mobile.trim() } : {}),
              ...(email.trim() ? { email: email.trim() } : {}),
              ...(instagram.trim() ? { instagram: instagram.trim() } : {}),
            },
          }),
    };
    try {
      const done = await add.mutateAsync(input);
      // The card is added either way; an answer that could not be kept is asked again on the card.
      if (offers)
        await record
          .mutateAsync(offersRecord(done.personId, offers, words.offersQuestion))
          .catch(() => null);
      const who = "personId" in as ? (maybe.find((p) => p.id === as.personId)?.name ?? name) : name;
      onAdded(
        done.cardCreated
          ? `${who} added to ${done.step ?? firstStep}`
          : `${who} is already on this board, now on ${done.step ?? firstStep}`,
      );
    } catch (error) {
      const people = possibleDuplicates(error);
      if (people.length) {
        setMaybe(people);
        return;
      }
      const refusal = refusalOf(error);
      setRefused(
        refusal?.code === "invalid_input" && refusal.message
          ? refusal.message
          : words.newCardFailed,
      );
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={words.newCard}
      footer={
        maybe.length ? undefined : (
          <Button type="submit" form={formId} disabled={add.isPending}>
            Add to {firstStep}
          </Button>
        )
      }
    >
      {maybe.length > 0 ? (
        <div className="grid gap-3" data-cos="part:pipelines.enquiry.duplicates">
          <p className="text-sm">{name} may already be on file.</p>
          <ul className="grid gap-2">
            {maybe.map((person) => (
              <li key={person.id} className="flex items-center gap-3 text-sm">
                <span className="min-w-0 flex-1 break-words">{person.name || "No name"}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={add.isPending}
                  onClick={() => void save({ personId: person.id })}
                >
                  Use this person
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button disabled={add.isPending} onClick={() => void save({ confirmNew: true })}>
              Add {firstName.trim()} as someone new
            </Button>
            <Button variant="outline" onClick={() => setMaybe([])}>
              Back
            </Button>
          </div>
          {refused && <FieldError>{refused}</FieldError>}
        </div>
      ) : (
        <Form
          id={formId}
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save({ confirmNew: false });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Asked label="First name" missing="Add a first name">
              <Input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoComplete="off"
              />
            </Asked>
            <Asked label="Last name">
              <Input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="off"
              />
            </Asked>
          </div>
          <Asked
            label="Mobile"
            missing="Add one way to reach them: a mobile, an email or Instagram"
            empty={!reachable}
          >
            <Input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              autoComplete="off"
            />
          </Asked>
          <Asked label="Email">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
            />
          </Asked>
          <Asked label="Instagram">
            <Input
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              autoComplete="off"
            />
          </Asked>
          <Asked label={`Ask: “${words.offersQuestion}”`}>
            <ToggleGroup
              type="single"
              variant="outline"
              aria-label={capital(words.offers)}
              value={offers || "none"}
              onValueChange={(next) => setOffers(next === "yes" || next === "no" ? next : "")}
            >
              <ToggleGroupItem value="yes">{words.yes}</ToggleGroupItem>
              <ToggleGroupItem value="no">{words.no}</ToggleGroupItem>
              <ToggleGroupItem value="none">Not asked</ToggleGroupItem>
            </ToggleGroup>
          </Asked>
          <Asked label="Source" missing="Choose where they came from" empty={!sourceId}>
            <Select value={sourceId} onValueChange={setSourceId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                {byStaff.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Asked>
          <Asked label="Note">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Asked>
          {refused && <FieldError>{refused}</FieldError>}
        </Form>
      )}
    </ItemSheet>
  );
}
