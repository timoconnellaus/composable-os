// Your details (stage 48), for the web: the signed-in customer's name and phone, to change, and
// the address they sign in with. What is saved, and what the business sees, is the host's
// (me.get, me.update): only what changed is sent, and the host checks it again. Their birthday,
// day and month only (stage 53: me.birthday.get, me.birthday.set), where the client holds them.
// Changing the address they sign in with is `web-account-email`'s, under the address (ADR 0712).
import {
  type AccountHooks,
  type AccountSignIn,
  accountErrorWords,
  type BirthdayForm,
  birthdayDays,
  birthdayForm,
  birthdayInput,
  birthdayMonths,
  birthdayProblem,
  type DetailsForm,
  detailsForm,
  detailsInput,
  detailsProblems,
} from "@composable-os/client";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldTitle,
  Form,
  WithoutFieldId,
} from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ChangeSignInAddress } from "../web-account-email/email.tsx";

type Hooks = Pick<AccountHooks, "useMe" | "useUpdateMe"> &
  Partial<
    Pick<AccountHooks, "useBirthday" | "useSetBirthday" | "useChangeEmail" | "useConfirmEmail">
  >;

// Each field's need (screen standard E2): a first name is all an account must have.
const FIELDS: (
  | {
      key: keyof DetailsForm;
      label: string;
      autoComplete: string;
      need: "required";
      missing: string;
    }
  | { key: keyof DetailsForm; label: string; autoComplete: string; need: "optional" }
)[] = [
  {
    key: "givenName",
    label: "First name",
    autoComplete: "given-name",
    need: "required",
    missing: "Add your first name",
  },
  { key: "familyName", label: "Last name", autoComplete: "family-name", need: "optional" },
  { key: "primaryPhone", label: "Phone", autoComplete: "tel", need: "optional" },
];

export function YourDetails({
  account,
  signIn,
}: {
  account: Hooks;
  /**
   * The app's sign-in, for changing the sign-in address (`web-account-email`): with it and the
   * hooks for it, "Change sign-in address" shows under the address.
   */
  signIn?: AccountSignIn;
}) {
  const me = account.useMe();
  const update = account.useUpdateMe();
  const [form, setForm] = useState<DetailsForm | null>(null);
  const [problems, setProblems] = useState<Partial<Record<keyof DetailsForm, string>>>({});
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (me.isPending) return <PageSkeleton inPage shape="form" label="your details" />;
  if (me.error || !me.data) return <FieldError>We could not load your details.</FieldError>;
  const person = me.data;
  const shown = form ?? detailsForm(person);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaid(null);
    setError(null);
    const found = detailsProblems(person, shown);
    setProblems(Object.fromEntries(found.map((p) => [p.field, p.message])));
    if (found.length) return;
    const input = detailsInput(person, shown);
    if (!input) {
      setSaid("Nothing to save.");
      return;
    }
    try {
      await update.mutateAsync(input);
      me.refetch?.();
      setForm(null);
      setSaid("Saved.");
    } catch (e) {
      setError(accountErrorWords(e));
    }
  }

  const birthday =
    account.useBirthday && account.useSetBirthday ? (
      <YourBirthday
        account={{ useBirthday: account.useBirthday, useSetBirthday: account.useSetBirthday }}
      />
    ) : null;

  const changeEmail =
    signIn && account.useChangeEmail && account.useConfirmEmail ? (
      <ChangeSignInAddress
        account={{
          useMe: account.useMe,
          useChangeEmail: account.useChangeEmail,
          useConfirmEmail: account.useConfirmEmail,
        }}
        signIn={signIn}
      />
    ) : null;

  return (
    <div className="grid gap-8">
      <Form className="grid gap-4" onSubmit={submit} noValidate aria-label="Your details">
        {FIELDS.map((field) => (
          <Field
            key={field.key}
            className="gap-1"
            {...(field.need === "required"
              ? { need: field.need, missing: field.missing }
              : { need: field.need })}
          >
            <FieldLabel htmlFor={`account-${field.key}`}>{field.label}</FieldLabel>
            <Input
              id={`account-${field.key}`}
              autoComplete={field.autoComplete}
              value={shown[field.key]}
              aria-invalid={problems[field.key] ? true : undefined}
              onChange={(e) => setForm({ ...shown, [field.key]: e.target.value })}
            />
            {problems[field.key] ? <FieldError>{problems[field.key]}</FieldError> : null}
          </Field>
        ))}
        <div className="grid gap-1">
          <span className="text-sm font-medium">You sign in with</span>
          <span data-testid="sign-in-email">{person.signInEmail}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={update.isPending}>
            Save
          </Button>
          {said ? <span role="status">{said}</span> : null}
          {error ? <FieldError>{error}</FieldError> : null}
        </div>
      </Form>
      {changeEmail}
      {birthday}
    </div>
  );
}

/** Their birthday: a day and a month, never a year. Choosing neither removes it. */
function YourBirthday({
  account,
}: {
  account: Pick<AccountHooks, "useBirthday" | "useSetBirthday">;
}) {
  const titleId = useId();
  const current = account.useBirthday();
  const set = account.useSetBirthday();
  const [form, setForm] = useState<BirthdayForm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  if (current.isPending) return <PageSkeleton inPage shape="form" label="your birthday" />;
  if (current.error || !current.data)
    return <FieldError>We could not load your birthday.</FieldError>;
  const saved = current.data.birthday;
  const shown = form ?? birthdayForm(saved);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaid(null);
    const found = birthdayProblem(shown);
    setProblem(found);
    if (found) return;
    const input = birthdayInput(saved, shown);
    if (!input) {
      setSaid("Nothing to save.");
      return;
    }
    try {
      await set.mutateAsync(input);
      current.refetch?.();
      setForm(null);
      setSaid("Saved.");
    } catch (e) {
      setSaid(accountErrorWords(e));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate aria-label="Your birthday">
      <Field need="optional" className="gap-1" aria-labelledby={titleId}>
        <FieldTitle id={titleId}>Birthday</FieldTitle>
        <WithoutFieldId>
          <div className="flex flex-wrap gap-2">
            <Select
              value={shown.day}
              onValueChange={(day) => setForm({ ...shown, day })}
              none="No day"
            >
              <SelectTrigger aria-label="Day" aria-invalid={problem ? true : undefined}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {birthdayDays(shown.month).map((day) => (
                  <SelectItem key={day} value={String(day)}>
                    {day}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={shown.month}
              onValueChange={(month) => setForm({ ...shown, month })}
              none="No month"
            >
              <SelectTrigger aria-label="Month" aria-invalid={problem ? true : undefined}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {birthdayMonths().map((month) => (
                  <SelectItem key={month.value} value={month.value}>
                    {month.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="text-muted-foreground text-sm">
            Day and month only. The business may send you a message on the day.
          </span>
        </WithoutFieldId>
        {problem ? <FieldError>{problem}</FieldError> : null}
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={set.isPending}>
          Save birthday
        </Button>
        {said ? <span role="status">{said}</span> : null}
      </div>
    </form>
  );
}
