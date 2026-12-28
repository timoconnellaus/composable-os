// Booking somebody's guest in for them, at the desk (stage 181, ADR 2410): who brings them, who they
// are, and what to. What a rule stops, staff may let past with a reason, which is kept. It had no
// drawing: it is made of the parts of "Book someone in" (.kim/mockups/gym/ages/gym.html).
import { guestDays, guestWhen } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { LetPast } from "@composable-os/ui/components/let-past";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useId, useState } from "react";
import { RecordSearch } from "#/components/record-picker";
import { formatMoney } from "#/lib/money";
import { OperationCallError } from "#/lib/operations";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

type Bring = CoreInput<"guest.bring">;
type Brought = CoreOutput<"guest.bring">;
type Rule = NonNullable<Bring["anyway"]>["rules"][number];
type Cost = CoreOutput<"guest.check">["cost"];

const PAST: ReadonlySet<string> = new Set<Rule>([
  "guest_plan",
  "guest_thing",
  "guest_age",
  "guest_needs",
  "guest_times",
  "guest_at_once",
  "guest_cost",
]);
const SOMEONE_NEW = "new";

/** The rule staff may let them past; null for what nobody can. */
export function ruleToPass(error: unknown): Rule | null {
  if (!(error instanceof OperationCallError)) return null;
  const details = error.details as { rule?: unknown; anyway?: unknown } | undefined;
  const rule = details?.rule;
  return details?.anyway !== false && typeof rule === "string" && PAST.has(rule)
    ? (rule as Rule)
    : null;
}

export function costWords(cost: Cost, member: string): string {
  if (cost.pay === "price" && cost.amount !== null && cost.currency) {
    return `${formatMoney(cost.amount, cost.currency)}, charged to ${member} after the visit.`;
  }
  if (cost.pay === "free" && cost.free) {
    return `Free, ${cost.free.left} of ${cost.free.of} left this ${cost.free.per} after it.`;
  }
  if (cost.pay === "pass") return `Uses a visit from ${member}'s ${cost.pass?.title ?? "pass"}.`;
  if (cost.pay === "room") return "Nothing more to pay. The room is for everyone it's booked for.";
  return "Free.";
}

export function BringGuestDialog({
  member: given,
  location,
  onClose,
}: {
  /** Who brings them, where the page is about one person. */
  member?: { id: string; name: string };
  location?: string | undefined;
  onClose: () => void;
}) {
  const [member, setMember] = useState(given ?? null);
  const [done, setDone] = useState<Brought | null>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{done ? `${done.name} is booked in` : "Bring a guest"}</DialogTitle>
        </DialogHeader>
        {done ? (
          <Booked done={done} onClose={onClose} />
        ) : member ? (
          <WhoAndWhat
            key={member.id}
            member={member}
            location={location}
            onDone={setDone}
            onOther={given ? undefined : () => setMember(null)}
          />
        ) : (
          <RecordSearch
            object="person"
            label="Who is bringing them?"
            autoFocus
            onSelect={(person) => setMember({ id: person.id, name: person.title })}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function WhoAndWhat({
  member,
  location,
  onDone,
  onOther,
}: {
  member: { id: string; name: string };
  location: string | undefined;
  onDone: (done: Brought) => void;
  onOther: (() => void) | undefined;
}) {
  const id = useId();
  const options = useOp("guest.options", { memberId: member.id });
  const bring = useOpMutation("guest.bring", { invalidates: ["guest.", "record.", "visit."] });
  const [picked, setPicked] = useState<string | null>(null);
  const [before, setBefore] = useState(SOMEONE_NEW);
  const [typed, setTyped] = useState({ firstName: "", lastName: "", mobile: "", email: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const [stopped, setStopped] = useState<{ rules: Rule[]; words: string } | null>(null);
  const days = guestDays();
  const choices = options.data
    ? [
        ...(options.data.visits ? days : []).map(({ day, label }, i) => ({
          key: day,
          words: `A visit, ${i < 2 ? label.toLowerCase() : label}`,
          to: { day, ...(location ? { location } : {}) },
        })),
        ...options.data.to.map((one) => ({
          key: one.to.id,
          words: `${one.title}, ${guestWhen(one)}`,
          to: one.to,
        })),
      ]
    : [];
  const what = choices.find((one) => one.key === picked) ?? choices[0];
  const check = useOp(
    "guest.check",
    {
      memberId: member.id,
      to: what?.to ?? { day: days[0]?.day ?? "" },
      ...(before === SOMEONE_NEW ? {} : { guest: { visitId: before } }),
    },
    { enabled: Boolean(what), retry: false },
  );
  if (options.isError) return <FieldError>{errorMessage(options.error)}</FieldError>;
  if (!options.data) return <Skeleton className="h-40" />;
  if (!options.data.on) {
    return <p className="text-sm">Bringing guests is off. An admin turns it on in Settings.</p>;
  }
  const changed = () => {
    setProblem(null);
    setStopped(null);
  };

  async function book(anyway?: Bring["anyway"]) {
    if (!what) return;
    changed();
    const { firstName, lastName, mobile, email } = typed;
    if (before === SOMEONE_NEW && !mobile.trim() && !email.trim()) {
      return setProblem("Add their mobile or their email, so they get their link");
    }
    try {
      onDone(
        await bring.mutateAsync({
          memberId: member.id,
          to: what.to,
          guest:
            before === SOMEONE_NEW
              ? {
                  firstName: firstName.trim(),
                  lastName: lastName.trim() || null,
                  mobile: mobile.trim() || null,
                  email: email.trim() || null,
                }
              : { visitId: before },
          ...(anyway ? { anyway } : {}),
        }),
      );
    } catch (error) {
      const rule = ruleToPass(error);
      if (!rule) return setProblem(errorMessage(error));
      setStopped({
        rules: [...new Set([...(anyway?.rules ?? []), rule])],
        words: errorMessage(error),
      });
    }
  }
  const box = (
    name: keyof typeof typed,
    label: string,
    more: { missing?: string; type?: string } = {},
  ) => {
    const inside = (
      <>
        <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
        <Input
          id={`${id}-${name}`}
          type={more.type ?? "text"}
          autoComplete="off"
          className="max-md:h-11"
          maxLength={name === "email" ? 200 : 60}
          value={typed[name]}
          onChange={(event) => {
            changed();
            setTyped((was) => ({ ...was, [name]: event.target.value }));
          }}
        />
      </>
    );
    return more.missing ? (
      <Field need="required" missing={more.missing} className="gap-1.5">
        {inside}
      </Field>
    ) : (
      <Field className="gap-1.5">{inside}</Field>
    );
  };

  return (
    <Form
      className="grid gap-4"
      aria-label="Bring a guest"
      onSubmit={(event) => {
        event.preventDefault();
        void book();
      }}
    >
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          Guest of <strong className="font-medium">{member.name}</strong>
        </span>
        {onOther ? (
          <Button type="button" variant="ghost" size="sm" className="max-md:h-11" onClick={onOther}>
            Someone else
          </Button>
        ) : null}
      </p>
      {options.data.before.length ? (
        <Pick
          id={`${id}-before`}
          label="Who is coming?"
          value={before}
          onPick={(value) => {
            changed();
            setBefore(value);
          }}
          choices={[
            { key: SOMEONE_NEW, words: "Someone new" },
            ...options.data.before.map((one) => ({ key: one.visitId, words: one.name })),
          ]}
        />
      ) : null}
      {before === SOMEONE_NEW ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {box("firstName", "First name", { missing: "Add their first name" })}
          {box("lastName", "Last name")}
          {box("mobile", "Mobile", { type: "tel" })}
          {box("email", "Email", { type: "email" })}
        </div>
      ) : null}
      {what ? (
        <Pick
          id={`${id}-what`}
          label="What for?"
          value={what.key}
          onPick={(value) => {
            changed();
            setPicked(value);
          }}
          choices={choices}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {member.name} has nothing booked to bring them to. Book {member.name} in first.
        </p>
      )}
      {check.data ? <p className="text-sm">{costWords(check.data.cost, member.name)}</p> : null}
      {check.isError && !stopped && !problem ? (
        <p className="text-sm text-warning-foreground">{errorMessage(check.error)}</p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {stopped ? (
        <LetPast
          key={stopped.rules.length}
          message={stopped.words}
          reasonNeeded
          busy={bring.isPending}
          onLetPast={(reason) => void book({ rules: stopped.rules, reason })}
        />
      ) : (
        <DialogFooter>
          <Button type="submit" className="max-md:h-11" disabled={!what || bring.isPending}>
            Book them in
          </Button>
        </DialogFooter>
      )}
    </Form>
  );
}

function Pick({
  id,
  label,
  value,
  onPick,
  choices,
}: {
  id: string;
  label: string;
  value: string;
  onPick: (value: string) => void;
  choices: readonly { key: string; words: string }[];
}) {
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onPick}>
        <SelectTrigger id={id} className="w-full max-md:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map((one) => (
            <SelectItem key={one.key} value={one.key}>
              {one.words}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function Booked({ done, onClose }: { done: Brought; onClose: () => void }) {
  const id = useId();
  const { url, sent } = done.link;
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-4">
      <p className="text-sm">
        {sent === "email"
          ? `We've emailed ${done.name} a link to sign before they come.`
          : url
            ? `Send ${done.name} this link, so they can sign before they come. It's shown once.`
            : `${done.name} gives their details here when they come.`}
      </p>
      {url ? (
        <div className="grid gap-1.5">
          <label htmlFor={id} className="text-sm font-medium">
            Their link
          </label>
          <div className="flex gap-2">
            <Input id={id} readOnly value={url} onFocus={(event) => event.target.select()} />
            <Button
              type="button"
              variant="outline"
              className="max-md:h-11"
              onClick={() =>
                void navigator.clipboard?.writeText(url).then(
                  () => setCopied(true),
                  () => undefined,
                )
              }
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      ) : null}
      <DialogFooter>
        <Button type="button" className="max-md:h-11" onClick={onClose}>
          Done
        </Button>
      </DialogFooter>
    </div>
  );
}
