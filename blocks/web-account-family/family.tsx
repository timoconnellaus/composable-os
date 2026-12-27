// Family (stage 48; stage 163, ADRs 2230 to 2234), for the web: the children on the signed-in
// customer's account, each with their age, what they hold and what is next, and what waits for an
// answer about them: a signature, a birthday too old for a plan. A child is added here, given a
// sign-in of their own, or taken off the account. A child, or someone just grown, sees the parents
// who act for them. Drawn from the mock-ups .kim/mockups/gym/parents/.
//
// Who is linked, who may be added, who signs and what a birthday does are the host's answers
// (me.family.view and its calls). What is typed about a child is in this component's memory only.
import {
  type AccountHooks,
  childAge,
  childNextWords,
  childPlanWords,
  type FamilyChild,
  type FamilyHooks,
  type FamilyView,
  familyErrorWords,
  forgetAfter,
  formatDay,
  signingHooksOf,
  type TooOld,
  tooOldOptionPrice,
} from "@composable-os/client";
import { type ReactNode, useId, useState } from "react";
import { BirthDate } from "../ui-birth-date/birth-date.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { SignStep } from "../web-family/sign-step.tsx";

/** An app built before stage 163 has only the names (`useFamily`). */
type Hooks = Pick<AccountHooks, "useFamily"> & Partial<FamilyHooks>;

type Doing =
  | { what: "add" | "askToSign" }
  | { what: "sign" | "signIn" | "remove"; child: string }
  | { what: "next"; birthday: string };

export function YourFamily({ account }: { account: Hooks }) {
  return account.useFamilyView ? (
    <Family account={{ ...account, useFamilyView: account.useFamilyView }} />
  ) : (
    <NamesOnly account={account} />
  );
}

function Family({ account }: { account: Hooks & Pick<FamilyHooks, "useFamilyView"> }) {
  const family = account.useFamilyView();
  const [doing, setDoing] = useState<Doing | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const signing = signingHooksOf(account);
  if (!family.data) {
    return family.error ? (
      <FieldError>We could not load your family.</FieldError>
    ) : (
      <PageSkeleton inPage shape="list" label="your family" />
    );
  }
  const data = family.data;
  const { self } = data;
  const start = (next: Doing) => {
    setSaid(null);
    setDoing(next);
  };
  const stop = () => setDoing(null);
  /** It went through: what to say, with the family as it is now. */
  const done = async (words: string | null) => {
    await family.refetch?.();
    setSaid(words);
    setDoing(null);
  };
  const childOf = (id: string) => data.children.find((c) => c.personId === id);

  if (doing?.what === "add") return <AddChild account={account} onDone={done} onCancel={stop} />;
  if (doing?.what === "askToSign" && signing) {
    return (
      <SignStep
        asked={{
          personId: "",
          self: true,
          name: "",
          state: self.signing.state === "waiting" ? "waiting" : "needed",
          by: self.signing.by,
        }}
        hooks={signing}
        onSigned={() => done(null)}
        onCancel={() => void done(null)}
      />
    );
  }
  if (doing?.what === "next") {
    const birthday = data.tooOld.find((x) => x.id === doing.birthday);
    if (birthday) {
      return <ChooseNext account={account} birthday={birthday} onDone={done} onCancel={stop} />;
    }
  }
  const child = doing && "child" in doing ? childOf(doing.child) : undefined;
  if (child && doing?.what === "sign" && signing) {
    return (
      <SignStep
        asked={{
          personId: child.personId,
          self: false,
          name: child.firstName,
          state: "needed",
          by: null,
        }}
        hooks={signing}
        onSigned={() => done(`Signed. ${child.firstName} can join and book.`)}
        onCancel={stop}
      />
    );
  }
  if (child && doing?.what === "signIn") {
    return <OwnSignIn account={account} child={child} onDone={done} onCancel={stop} />;
  }
  if (child && doing?.what === "remove") {
    return <TakeOff account={account} child={child} onDone={done} onCancel={stop} />;
  }

  const unsigned = self.signing.state === "needed" || self.signing.state === "waiting";
  const empty = !data.children.length && !data.checking.length && !self.parents.length && !unsigned;
  return (
    <div className="grid gap-4">
      {said ? <p role="status">{said}</p> : null}
      {unsigned ? (
        <Waiting
          title={
            self.signing.state === "waiting" && self.signing.by
              ? `Waiting for ${self.signing.by} to sign`
              : "A parent or guardian signs before you can join or book"
          }
        >
          {signing ? (
            <Button className="max-md:h-11" onClick={() => start({ what: "askToSign" })}>
              {self.signing.state === "waiting" ? "Send another link" : "Send them a link"}
            </Button>
          ) : null}
        </Waiting>
      ) : null}
      {data.children.length || data.checking.length ? (
        <ul className="grid gap-3" aria-label="Your children">
          {data.children.map((c) => (
            <ChildCard
              key={c.personId}
              account={account}
              child={c}
              tooOld={data.tooOld.filter((x) => x.personId === c.personId)}
              canSign={signing !== null}
              start={start}
            />
          ))}
          {data.checking.map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-card p-4">
              <p className="font-medium">{c.firstName}</p>
              <p className="text-sm text-muted-foreground">We'll check and link them.</p>
            </li>
          ))}
        </ul>
      ) : null}
      <YourParents account={account} family={data} onDone={done} />
      {data.mayAdd ? (
        <Button
          variant="outline"
          className="justify-self-start max-md:h-11"
          onClick={() => start({ what: "add" })}
        >
          Add a child
        </Button>
      ) : empty ? (
        <p className="text-sm text-muted-foreground">
          To book for a child, ask us to link them to your account.
        </p>
      ) : null}
    </div>
  );
}

/** Something that waits for an answer, with its button. */
function Waiting({
  title,
  line,
  children,
}: {
  title: string;
  line?: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid justify-items-start gap-2 rounded-lg border border-border bg-muted/40 p-3">
      <p className="font-medium">{title}</p>
      {line ? <p className="text-sm">{line}</p> : null}
      {children}
    </div>
  );
}

function ChildCard({
  account,
  child,
  tooOld,
  canSign,
  start,
}: {
  account: Hooks;
  child: FamilyChild;
  tooOld: readonly TooOld[];
  canSign: boolean;
  start: (doing: Doing) => void;
}) {
  const name = child.firstName;
  const next = childNextWords(child);
  const unsigned = child.signing.state === "needed" || child.signing.state === "waiting";
  const removing = child.waiting.includes("remove");
  return (
    <li className="grid gap-3 rounded-xl border border-border bg-card p-4">
      <div className="grid gap-0.5">
        <h3 className="font-medium">{name}</h3>
        {childAge(child) ? (
          <p className="text-sm text-muted-foreground">{childAge(child)}</p>
        ) : null}
        {child.plans.length ? (
          child.plans.map((plan) => (
            <p key={plan.subscriptionId ?? plan.title} className="text-sm">
              {childPlanWords(plan)}
              {plan.price?.nextAt && plan.state !== "paused"
                ? `, next payment ${formatDay(plan.price.nextAt)}`
                : ""}
            </p>
          ))
        ) : (
          <p className="text-sm">No plan yet</p>
        )}
        {next ? <p className="text-sm">{`Next: ${next}`}</p> : null}
      </div>
      {unsigned ? (
        <Waiting
          title={
            child.signing.state === "waiting" && child.signing.by
              ? `Waiting for ${child.signing.by} to sign`
              : "A parent or guardian signs"
          }
          line={`${name} can join and book once it's done.`}
        >
          {canSign ? (
            <Button
              className="max-md:h-11"
              onClick={() => start({ what: "sign", child: child.personId })}
            >
              {`Sign for ${name}`}
            </Button>
          ) : null}
        </Waiting>
      ) : null}
      {tooOld.map((x) => (
        <Waiting key={x.id} title={x.says}>
          {x.yours && account.useTooOldAnswer ? (
            <Button
              variant={x.what === "ask" ? "default" : "outline"}
              className="max-md:h-11"
              onClick={() => start({ what: "next", birthday: x.id })}
            >
              {x.what === "ask" ? "Choose what's next" : "Change this"}
            </Button>
          ) : null}
        </Waiting>
      ))}
      {child.turns18On ? (
        <Waiting
          title={`${name} turns 18 on ${formatDay(child.turns18On)}`}
          line={`You stop seeing and booking for them that day, unless ${name} says you can. Payments carry on.`}
        />
      ) : null}
      {removing ? (
        <Waiting title="We'll take them off your account" line="We're checking their plan first." />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {account.useGiveSignIn && (child.signIn.may || child.signIn.email) ? (
          <Button
            variant="outline"
            size="sm"
            className="max-md:h-11"
            onClick={() => start({ what: "signIn", child: child.personId })}
          >
            {`${name}'s own sign-in`}
          </Button>
        ) : null}
        {account.useRemoveChild && !removing ? (
          <Button
            variant="ghost"
            size="sm"
            className="max-md:h-11"
            onClick={() => start({ what: "remove", child: child.personId })}
          >
            {`Take ${name} off my account`}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/** Runs one call at a time: busy while it goes, and the host's words when it is refused. */
function useCall() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function run(call: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await call();
    } catch (error) {
      setProblem(familyErrorWords(error));
    } finally {
      setBusy(false);
    }
  }
  return { busy, problem, setProblem, run };
}

interface StepProps {
  account: Hooks;
  onDone: (words: string | null) => Promise<void>;
  onCancel: () => void;
}

/** A step's button and its way back, with what went wrong over them. */
function Foot({
  label,
  busy,
  problem,
  destructive,
  onCancel,
}: {
  label: string;
  busy: boolean;
  problem: string | null;
  destructive?: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          className="max-md:h-11"
          variant={destructive ? "destructive" : "default"}
          disabled={busy}
        >
          {label}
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
      </div>
    </>
  );
}

function AddChild({ account, onDone, onCancel }: StepProps) {
  const id = useId();
  const add = account.useAddChild?.();
  const [form, setForm] = useState({ givenName: "", familyName: "", note: "" });
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const { busy, problem, setProblem, run } = useCall();
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label="Add a child"
      onSubmit={(event) => {
        event.preventDefault();
        if (!birthDate) {
          setProblem("Choose their date of birth");
          return;
        }
        if (!add) return;
        void run(async () => {
          const note = form.note.trim();
          const answer = await forgetAfter(add, {
            givenName: form.givenName.trim(),
            familyName: form.familyName.trim(),
            birthDate,
            ...(note ? { note } : {}),
          });
          await onDone(answer.says);
        });
      }}
    >
      <h3 className="text-base font-semibold">Add a child</h3>
      <Field need="required" missing="Add their first name" className="gap-2">
        <FieldLabel htmlFor={`${id}-first`}>First name</FieldLabel>
        <Input
          id={`${id}-first`}
          maxLength={80}
          autoComplete="off"
          value={form.givenName}
          onChange={(e) => setForm({ ...form, givenName: e.target.value })}
        />
      </Field>
      <Field need="required" missing="Add their last name" className="gap-2">
        <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
        <Input
          id={`${id}-last`}
          maxLength={80}
          autoComplete="off"
          value={form.familyName}
          onChange={(e) => setForm({ ...form, familyName: e.target.value })}
        />
      </Field>
      <BirthDate
        label="Date of birth"
        onChange={(next) => {
          setBirthDate(next);
          setProblem(null);
        }}
      />
      <Field need="optional" className="gap-2">
        <FieldLabel htmlFor={`${id}-note`}>Anything we should know</FieldLabel>
        <Textarea
          id={`${id}-note`}
          rows={3}
          maxLength={1000}
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
        <p className="text-sm text-muted-foreground">
          Only staff read this. It isn't on the class list.
        </p>
      </Field>
      <Foot label="Add them" busy={busy} problem={problem} onCancel={onCancel} />
    </Form>
  );
}

function OwnSignIn({ account, child, onDone, onCancel }: StepProps & { child: FamilyChild }) {
  const id = useId();
  const give = account.useGiveSignIn?.();
  const [email, setEmail] = useState(child.signIn.email ?? "");
  const { busy, problem, run } = useCall();
  const name = child.firstName;
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label={`${name}'s own sign-in`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!give) return;
        void run(async () => {
          const { state } = await forgetAfter(give, {
            personId: child.personId,
            email: email.trim(),
          });
          await onDone(
            state === "added"
              ? `${name} can sign in with ${email.trim()}.`
              : "We'll check that address and let you know.",
          );
        });
      }}
    >
      <div className="grid gap-1">
        <h3 className="text-base font-semibold">{`${name}'s own sign-in`}</h3>
        <p>{`${name} sees their own bookings and plans, and nothing of yours.`}</p>
      </div>
      <Field need="required" missing="Add their email" className="gap-2">
        <FieldLabel htmlFor={id}>{`${name}'s email`}</FieldLabel>
        <Input
          id={id}
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Foot label="Save" busy={busy} problem={problem} onCancel={onCancel} />
    </Form>
  );
}

function TakeOff({ account, child, onDone, onCancel }: StepProps & { child: FamilyChild }) {
  const remove = account.useRemoveChild?.();
  const { busy, problem, run } = useCall();
  const name = child.firstName;
  const holds = child.plans.length > 0;
  return (
    <Form
      className="grid max-w-md gap-4"
      aria-label={`Take ${name} off your account`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!remove) return;
        void run(async () => {
          const { state } = await remove.mutateAsync({ personId: child.personId });
          await onDone(state === "removed" ? `${name} is off your account.` : null);
        });
      }}
    >
      <div className="grid gap-1">
        <h3 className="text-base font-semibold">{`Take ${name} off your account?`}</h3>
        <p>
          {holds
            ? `${name} has a plan, so we'll check with you first. Nothing changes until then.`
            : `You stop seeing and booking for ${name}. Bookings already made stay.`}
        </p>
      </div>
      <Foot
        label={holds ? "Ask to take them off" : "Take them off"}
        destructive
        busy={busy}
        problem={problem}
        onCancel={onCancel}
      />
    </Form>
  );
}

const END = "end";
const NO_OPTIONS: FamilyHooks["useTooOldOptions"] = () => ({
  data: undefined,
  isPending: false,
  error: null,
});

/** What happens on the birthday that makes them too old for the plan: whoever pays chooses. */
function ChooseNext({ account, birthday, onDone, onCancel }: StepProps & { birthday: TooOld }) {
  const id = useId();
  const options = (account.useTooOldOptions ?? NO_OPTIONS)(birthday.id);
  const answer = account.useTooOldAnswer?.();
  const [picked, setPicked] = useState("");
  const { busy, problem, setProblem, run } = useCall();
  if (options.error) return <FieldError>We could not load the plans. Try again soon.</FieldError>;
  if (!options.data) return <PageSkeleton inPage shape="form" label="the plans" />;
  const { currency } = options.data;
  const choices = [
    ...options.data.options.map((o) => ({
      value: `${o.planId} ${o.priceId ?? ""}`,
      title: `Move to ${o.planTitle}`,
      line: tooOldOptionPrice(o, currency),
    })),
    { value: END, title: `End ${birthday.planTitle}`, line: "No more payments" },
  ];
  return (
    <Form
      className="grid max-w-sm gap-4"
      aria-label="Choose what's next"
      onSubmit={(event) => {
        event.preventDefault();
        if (!picked) {
          setProblem("Choose a plan, or end this one");
          return;
        }
        if (!answer) return;
        const [planId, priceId] = picked.split(" ");
        void run(async () => {
          await answer.mutateAsync(
            picked === END
              ? { id: birthday.id, what: "end" }
              : {
                  id: birthday.id,
                  what: "move",
                  planId: planId ?? "",
                  ...(priceId ? { priceId } : {}),
                },
          );
          await onDone("Saved.");
        });
      }}
    >
      <div className="grid gap-1">
        <h3 id={id} className="text-base font-semibold">
          {`From ${formatDay(birthday.happensOn)}`}
        </h3>
        <p>{`${birthday.firstName} turns ${birthday.age} on ${formatDay(birthday.birthday)}.`}</p>
      </div>
      <RadioGroup
        aria-labelledby={id}
        value={picked}
        onValueChange={(next) => {
          setPicked(next);
          setProblem(null);
        }}
      >
        {choices.map((c) => (
          <FieldLabel
            key={c.value}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
          >
            <RadioGroupItem value={c.value} />
            <span className="flex flex-col">
              <span className="font-medium">{c.title}</span>
              <span className="text-sm text-muted-foreground">{c.line}</span>
            </span>
          </FieldLabel>
        ))}
      </RadioGroup>
      <p className="text-sm text-muted-foreground">
        Nothing is charged today. You can change this until then.
      </p>
      <Foot label="Save" busy={busy} problem={problem} onCancel={onCancel} />
    </Form>
  );
}

/** For a child, or someone just grown: their parents here, and who still sees and books for them. */
function YourParents({
  account,
  family,
  onDone,
}: {
  account: Hooks;
  family: FamilyView;
  onDone: (words: string | null) => Promise<void>;
}) {
  const keep = account.useKeepParent?.();
  const { busy, problem, run } = useCall();
  const { self } = family;
  if (!self.parents.length) return null;
  return (
    <div className="grid gap-2">
      <h3 className="font-medium">Your parents and guardians</h3>
      {self.turns18On ? (
        <p className="text-sm">
          {`You turn 18 on ${formatDay(self.turns18On)}. From then only people you say yes to can see and book for you.`}
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <ul className="grid gap-2" aria-label="Your parents and guardians">
        {self.parents.map((p) => (
          <li
            key={p.personId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-4"
          >
            <span className="grid gap-0.5">
              <span>{p.name}</span>
              <span className="text-sm text-muted-foreground">
                {!self.mayChoose || p.kept
                  ? "Can see and book for you"
                  : p.access === "ended"
                    ? "Can't see or book for you"
                    : "Can't see or book for you once you're 18"}
              </span>
            </span>
            {self.mayChoose && keep ? (
              <Button
                variant="outline"
                size="sm"
                className="max-md:h-11"
                disabled={busy}
                aria-label={p.kept ? `Stop ${p.name}` : `Say yes to ${p.name}`}
                onClick={() =>
                  void run(async () => {
                    await keep.mutateAsync({ guardianId: p.personId, keep: !p.kept });
                    await onDone(null);
                  })
                }
              >
                {p.kept ? "Stop this" : "Say yes"}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The names alone, for an app whose client was made before stage 163. */
function NamesOnly({ account }: { account: Pick<AccountHooks, "useFamily"> }) {
  const family = account.useFamily();
  if (family.isPending) return <PageSkeleton inPage shape="list" label="your family" />;
  if (family.error || !family.data) return <FieldError>We could not load your family.</FieldError>;
  const { dependants, guardians } = family.data;
  const group = (label: string, people: readonly { personId: string; name: string }[]) =>
    people.length ? (
      <div className="grid gap-1">
        <h3 className="font-medium">{label}</h3>
        <ul className="grid gap-1" aria-label={label}>
          {people.map((p) => (
            <li key={p.personId}>{p.name}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="grid gap-3">
      {group("You act for", dependants)}
      {group("A parent or guardian who acts for you", guardians)}
      {!dependants.length && !guardians.length ? (
        <p className="text-sm text-muted-foreground">Nobody is linked to your account.</p>
      ) : null}
      <p className="text-sm">
        To book for a child or agree for them, ask us to link them to your account.
      </p>
    </div>
  );
}
