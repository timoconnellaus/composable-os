// Photos and emergencies (stage 178, ADRs 2382 and 2383), for the web's My account: whether photos
// of the customer may be used, in the app and in ads, each its own yes or no and never part of a
// waiver; whom to call in an emergency; and, for a child, what a coach needs to know. The same for
// each child they act for, by name. An answer is saved as it is pressed and can be changed any time.
//
// Which of these the business asks, and who may answer for whom, is the host's (me.care.view,
// me.care.update). What is typed is in this component's memory only.
// Mock-up: .kim/mockups/gym/running/ (Say yes or no to photos).
import {
  type AccountHooks,
  accountErrorWords,
  CARE_DETAILS,
  CARE_GUARDIAN_WORDS,
  type CareHooks,
  type CarePerson,
  type CareView,
  contactLine,
  EMERGENCY_WORDS,
  forgetAfter,
  PHOTO_QUESTIONS,
  PHOTOS_CHANGE_WORDS,
  PHOTOS_ELSEWHERE_WORDS,
} from "@composable-os/client";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/** The answer given is filled, so it is told from the other at a glance. */
const ANSWER =
  "min-h-11 min-w-16 md:min-h-9 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";

export type YourCareHooks = Pick<AccountHooks, keyof CareHooks>;

export function YourCare({ account }: { account: YourCareHooks }) {
  const care = account.useCare();
  if (care.isPending) return <PageSkeleton inPage shape="form" label="what you told us" />;
  if (!care.data) {
    return <FieldError>We could not load what you told us. Try again soon.</FieldError>;
  }
  const { asks, people } = care.data;
  return (
    <div className="grid gap-6">
      {asks.photos && people.some((p) => p.mayChange) ? (
        <p className="text-muted-foreground text-sm">
          {`${PHOTOS_CHANGE_WORDS} ${PHOTOS_ELSEWHERE_WORDS}`}
        </p>
      ) : null}
      {people.map((person) => (
        <PersonCare
          key={person.personId}
          person={person}
          asks={asks}
          named={people.length > 1}
          account={account}
          onSaved={() => void care.refetch?.()}
        />
      ))}
    </div>
  );
}

function PersonCare({
  person,
  asks,
  named,
  account,
  onSaved,
}: {
  person: CarePerson;
  asks: CareView["asks"];
  /** More than one person is on the page, so each says whose it is. */
  named: boolean;
  account: YourCareHooks;
  onSaved: () => void;
}) {
  const update = account.useUpdateCare();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const whose = person.self ? {} : { personId: person.personId };
  type Change = Omit<Parameters<typeof update.mutateAsync>[0], "personId">;
  async function save(change: Change): Promise<boolean> {
    setError(null);
    try {
      await forgetAfter(update, { ...whose, ...change });
      onSaved();
      return true;
    } catch (e) {
      setError(accountErrorWords(e));
      return false;
    }
  }
  const told = CARE_DETAILS.filter((d) => person.details?.[d.key]);
  const name = person.self ? "You" : person.firstName;
  return (
    <section className="grid gap-4" aria-label={name}>
      {named ? <h3 className="font-semibold">{name}</h3> : null}
      {person.mayChange ? null : (
        <p className="text-muted-foreground text-sm">{CARE_GUARDIAN_WORDS}</p>
      )}
      {asks.photos ? (
        <div className="grid gap-2">
          <ul className="divide-y rounded-md border">
            {PHOTO_QUESTIONS.map(({ use, label }) => (
              <li
                key={use}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3"
              >
                <span className="font-medium">{label}</span>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  aria-label={named ? `${label}, ${name}` : label}
                  disabled={!person.mayChange || update.isPending}
                  value={person.photos[use] === null ? "" : person.photos[use] ? "yes" : "no"}
                  // Pressing the answer already given changes nothing: it is never taken back to unasked.
                  onValueChange={(value) => {
                    if (value) void save({ photos: { [use]: value === "yes" } });
                  }}
                >
                  <ToggleGroupItem value="yes" className={ANSWER}>
                    Yes
                  </ToggleGroupItem>
                  <ToggleGroupItem value="no" className={ANSWER}>
                    No
                  </ToggleGroupItem>
                </ToggleGroup>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {asks.emergency === "off" ? null : editing ? (
        <Edit
          person={person}
          busy={update.isPending}
          onCancel={() => setEditing(false)}
          onSave={async (change) => {
            if (await save(change)) setEditing(false);
          }}
        />
      ) : (
        <div className="grid gap-3">
          <dl className="grid gap-3">
            <div>
              <dt className="text-muted-foreground text-sm">{EMERGENCY_WORDS}</dt>
              <dd>
                {person.contact
                  ? `${contactLine(person.contact)} · ${person.contact.phone}`
                  : "Nobody yet"}
              </dd>
            </div>
            {told.map((d) => (
              <div key={d.key}>
                <dt className="text-muted-foreground text-sm">{d.label}</dt>
                <dd className="whitespace-pre-line">{person.details?.[d.key]}</dd>
              </div>
            ))}
          </dl>
          {person.mayChange ? (
            <Button
              type="button"
              variant="outline"
              className="justify-self-start max-md:h-11"
              onClick={() => setEditing(true)}
            >
              {person.contact || told.length ? "Change" : "Add who to call"}
            </Button>
          ) : null}
        </div>
      )}
      {error ? <FieldError>{error}</FieldError> : null}
    </section>
  );
}

/** Whom to call, and for a child what a coach needs to know. */
function Edit({
  person,
  busy,
  onSave,
  onCancel,
}: {
  person: CarePerson;
  busy: boolean;
  onSave: (change: {
    contact: { firstName: string; lastName: string; relation: string; phone: string };
    details?: { allergies: string; medicine: string; collect: string };
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [contact, setContact] = useState(
    person.contact ?? { firstName: "", lastName: "", relation: "", phone: "" },
  );
  const [details, setDetails] = useState({
    allergies: person.details?.allergies ?? "",
    medicine: person.details?.medicine ?? "",
    collect: person.details?.collect ?? "",
  });
  return (
    <Form
      className="grid gap-3"
      aria-label={EMERGENCY_WORDS}
      onSubmit={(event) => {
        event.preventDefault();
        void onSave({
          contact: {
            firstName: contact.firstName.trim(),
            lastName: contact.lastName.trim(),
            relation: contact.relation.trim(),
            phone: contact.phone.trim(),
          },
          ...(person.child ? { details } : {}),
        });
      }}
    >
      <p className="font-medium">{EMERGENCY_WORDS}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field need="required" missing="Add their first name" className="grid gap-1">
          <FieldLabel htmlFor={`${id}-first`}>First name</FieldLabel>
          <Input
            id={`${id}-first`}
            maxLength={100}
            value={contact.firstName}
            onChange={(e) => setContact({ ...contact, firstName: e.target.value })}
          />
        </Field>
        <Field need="optional" className="grid gap-1">
          <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
          <Input
            id={`${id}-last`}
            maxLength={100}
            value={contact.lastName}
            onChange={(e) => setContact({ ...contact, lastName: e.target.value })}
          />
        </Field>
      </div>
      <Field need="required" missing="Add who they are" className="grid gap-1">
        <FieldLabel htmlFor={`${id}-relation`}>
          {person.self ? "Who they are to you" : `Who they are to ${person.firstName}`}
        </FieldLabel>
        <Input
          id={`${id}-relation`}
          maxLength={80}
          placeholder="Mother, partner, friend"
          value={contact.relation}
          onChange={(e) => setContact({ ...contact, relation: e.target.value })}
        />
      </Field>
      <Field need="required" missing="Add their phone number" className="grid gap-1">
        <FieldLabel htmlFor={`${id}-phone`}>Phone</FieldLabel>
        <Input
          id={`${id}-phone`}
          type="tel"
          maxLength={40}
          value={contact.phone}
          onChange={(e) => setContact({ ...contact, phone: e.target.value })}
        />
      </Field>
      {person.child ? (
        <>
          {CARE_DETAILS.map((d) => (
            <Field key={d.key} need="optional" className="grid gap-1">
              <FieldLabel htmlFor={`${id}-${d.key}`}>{d.label}</FieldLabel>
              <Textarea
                id={`${id}-${d.key}`}
                maxLength={1000}
                value={details[d.key]}
                onChange={(e) => setDetails({ ...details, [d.key]: e.target.value })}
              />
            </Field>
          ))}
          <p className="text-muted-foreground text-sm">
            Only staff who look after them can open this.
          </p>
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          Save
        </Button>
        <Button type="button" variant="outline" className="max-md:h-11" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}
