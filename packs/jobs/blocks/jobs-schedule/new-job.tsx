// New job (stage 104 step 3): what the office types after a call. A customer (first name, a
// mobile), where the work is, what it is, whether it is urgent, the type of work and the way it
// is priced. x.jobs.enquire makes the customer, the site and the job; when the host says the
// customer may already be on file, the form shows who and the office chooses.
//
// The form follows the one rule for a form's fields (ADR 1317): only "(optional)" is marked, the
// button is always active, and a missed field says what it needs.

import {
  EMPTY_NEW_JOB,
  type JobsHooks,
  type NewJobForm,
  newJobInput,
  type PersonOnFile,
  PRICING,
  PRICING_LABELS,
  type Pricing,
  peopleOnFile,
  visitTypeOf,
} from "@composable-os/pack-jobs/client";
import { type FormEvent, useId, useState } from "react";
import {
  AddressField,
  type AddressLookup,
  type AddressRules,
  openAddressRules,
} from "../ui-address-field/address-field.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { countryOfZone } from "../ui-places/places.ts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

type Jobs = Pick<JobsHooks, "useEnquire" | "useVisitTypes">;

/** The host's rules and lookup for an address, as the app hands them to a screen. */
export interface Addresses {
  rules?: AddressRules | undefined;
  lookup?: AddressLookup | undefined;
}

/** The host's words for a refusal, else the error's own. */
function refusalOf(error: unknown): string {
  const e = error as { message?: unknown } | null;
  return typeof e?.message === "string" && e.message ? e.message : "That did not work. Try again.";
}

/** A new job typed in, beside the page. */
export function NewJob({
  jobs,
  addresses,
  zone,
  onClose,
  onAdded,
}: {
  jobs: Jobs;
  addresses?: Addresses | undefined;
  /** The business's time zone: the address starts in its country. */
  zone: string;
  onClose: () => void;
  /** The job was made: the page says so and offers to book it. */
  onAdded: (job: { jobId: string; title: string; customer: string; site: string }) => void;
}) {
  const id = useId();
  const types = jobs.useVisitTypes();
  const enquire = jobs.useEnquire();
  const country = countryOfZone(zone);
  const [form, setForm] = useState<NewJobForm>(() => ({
    ...EMPTY_NEW_JOB,
    address: { ...EMPTY_NEW_JOB.address, country: country ?? "" },
  }));
  // One id for the whole form: sent again after a refusal, it never makes a second job.
  const [requestId] = useState(() => `new-${crypto.randomUUID()}`);
  const [maybe, setMaybe] = useState<PersonOnFile[]>([]);
  const [refusal, setRefusal] = useState<string | null>(null);
  const set = (next: Partial<NewJobForm>) => setForm((now) => ({ ...now, ...next }));

  const kinds = (types.data?.items ?? []).map(visitTypeOf);
  const kind = kinds.find((k) => k.id === form.workTypeId) ?? null;
  // The type of work says how it is priced; the office can say otherwise for this job.
  const pricing: Pricing | "" = form.pricing || kind?.pricing || "";
  const name = [form.firstName.trim(), form.lastName.trim()].filter(Boolean).join(" ");

  async function send(as?: { customerId: string } | { confirmNew: true }) {
    setRefusal(null);
    try {
      const made = await enquire.mutateAsync(newJobInput({ ...form, pricing }, requestId, as));
      const who = as && "customerId" in as ? maybe.find((p) => p.id === as.customerId)?.name : "";
      onAdded({
        jobId: made.jobId,
        title: form.work.trim(),
        customer: who || name,
        site: form.address.line1.trim(),
      });
    } catch (error) {
      const people = peopleOnFile(error);
      if (people.length) setMaybe(people);
      else setRefusal(refusalOf(error));
    }
  }

  if (maybe.length) {
    return (
      <DockPanel
        title="New job"
        line={`${name} may already be on file`}
        onClose={onClose}
        footer={
          <div className="flex flex-wrap gap-2">
            {/* Someone who holds the email typed is never added again: the host refuses it. */}
            {!maybe.some((person) => person.holds) && (
              <Button disabled={enquire.isPending} onClick={() => void send({ confirmNew: true })}>
                Add {form.firstName.trim()} as someone new
              </Button>
            )}
            <Button variant="outline" onClick={() => setMaybe([])}>
              Back
            </Button>
          </div>
        }
      >
        <ul className="grid gap-2" data-cos="list:jobs.newJob.onFile">
          {maybe.map((person) => (
            <li key={person.id} className="flex items-center gap-3 text-sm">
              <span className="grid min-w-0 flex-1 break-words">
                {person.name || "No name"}
                {person.reasons.length > 0 && (
                  <span className="text-muted-foreground">{person.reasons.join(" · ")}</span>
                )}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={enquire.isPending}
                onClick={() => void send({ customerId: person.id })}
              >
                Use this person
              </Button>
            </li>
          ))}
        </ul>
        {refusal && <FieldError>{refusal}</FieldError>}
      </DockPanel>
    );
  }

  return (
    <DockPanel
      title="New job"
      size="wide"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button type="submit" form={`${id}-form`} disabled={enquire.isPending}>
            Add job
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <Form
        id={`${id}-form`}
        className="grid gap-4"
        noValidate
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void send();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field need="required" missing="Add a first name" className="gap-1">
            <FieldLabel htmlFor={`${id}-first`}>First name</FieldLabel>
            <Input
              id={`${id}-first`}
              value={form.firstName}
              onChange={(e) => set({ firstName: e.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field need="optional" className="gap-1">
            <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
            <Input
              id={`${id}-last`}
              value={form.lastName}
              onChange={(e) => set({ lastName: e.target.value })}
              autoComplete="off"
            />
          </Field>
        </div>
        <Field need="required" missing="Add a mobile number" className="gap-1">
          <FieldLabel htmlFor={`${id}-mobile`}>Mobile</FieldLabel>
          <Input
            id={`${id}-mobile`}
            type="tel"
            value={form.mobile}
            onChange={(e) => set({ mobile: e.target.value })}
            autoComplete="off"
          />
        </Field>
        <AddressField
          need="required"
          value={form.address}
          onValueChange={(address) => set({ address })}
          rules={addresses?.rules ?? openAddressRules()}
          lookup={addresses?.lookup}
          businessCountry={country}
        />
        <Field need="optional" extra="Add email" className="gap-1">
          <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
          <Input
            id={`${id}-email`}
            type="email"
            value={form.email}
            onChange={(e) => set({ email: e.target.value })}
            autoComplete="off"
          />
        </Field>
        <Field need="required" missing="Say what the work is" className="gap-1">
          <FieldLabel htmlFor={`${id}-work`}>The work</FieldLabel>
          <Textarea
            id={`${id}-work`}
            rows={2}
            maxLength={200}
            value={form.work}
            onChange={(e) => set({ work: e.target.value })}
          />
        </Field>
        <Field orientation="horizontal">
          <Switch
            id={`${id}-urgent`}
            checked={form.urgent}
            onCheckedChange={(urgent) => set({ urgent })}
          />
          <FieldLabel htmlFor={`${id}-urgent`}>Urgent</FieldLabel>
        </Field>
        {kinds.length > 0 && (
          <Field need="optional" className="gap-1">
            <FieldLabel htmlFor={`${id}-type`}>Type of work</FieldLabel>
            <Select
              value={form.workTypeId}
              // Another type of work brings its own way to price.
              onValueChange={(workTypeId) => set({ workTypeId, pricing: "" })}
            >
              <SelectTrigger id={`${id}-type`} className="w-full">
                <SelectValue placeholder="Choose" />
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
        )}
        <Field need="optional" className="gap-1">
          <FieldLabel htmlFor={`${id}-price`}>Price</FieldLabel>
          <Select value={pricing} onValueChange={(next) => set({ pricing: next as Pricing })}>
            <SelectTrigger id={`${id}-price`} className="w-full">
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {PRICING.map((way) => (
                <SelectItem key={way} value={way}>
                  {PRICING_LABELS[way]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {refusal && <FieldError>{refusal}</FieldError>}
      </Form>
    </DockPanel>
  );
}
