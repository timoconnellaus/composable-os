// Settings → Warnings and fees (stage 180, ADR 2400): what follows the 1st time someone breaks a
// house rule, the 2nd and so on, how long a warning counts, payments while someone is suspended,
// who may suspend, and the set fees. A set-up page (S1 to S4), narrow; each choice is saved as it
// is made. Built from .kim/mockups/gym/running/index.html, screen warning-2.
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { named } from "@composable-os/ui/lib/cos-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PlusIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import {
  BOOKINGS,
  type BookingsChoice,
  feeWords,
  howLong,
  months,
  nth,
  type SetFee,
  type WarningStep,
} from "#/components/warnings/words";
import { fromMajorInput } from "#/lib/money";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/warnings")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => opensWith(page, [read("warning.settings.get", {})]),
  component: WarningsPage,
});

type Settings = CoreOutput<"warning.settings.get">;
type Change = CoreInput<"warning.settings.update">;
/** Saves it and says so; `undo` puts back what was removed. */
type Save = (change: Change, undo?: Change) => Promise<boolean>;

const NEVER = "never";
const DOES: Record<WarningStep["does"], string> = {
  warn: "give a warning",
  suspend: "suspend",
  end: "end the membership",
  ask: "ask an owner",
};
const DAYS = [1, 3, 7, 14, 28, 56, 84];
const MONTHS = [3, 6, 12, 24, 36];
const MOST_STEPS = 10;
const MOST_FEES = 30;
/** The usual choices, with the one held now where it is another. */
const withHeld = (offered: readonly number[], held: number) =>
  [...new Set([...offered, held])].sort((a, b) => a - b);

function WarningsPage() {
  const { isAdmin } = Route.useRouteContext();
  const settings = useOp("warning.settings.get", {});
  const update = useOpMutation("warning.settings.update", { invalidates: ["warning."] });
  const back = { to: "/settings" as const, label: "Settings" };
  const save: Save = async (change, undo) => {
    try {
      await update.mutateAsync(change);
      toast.success(
        undo ? "Removed" : "Saved",
        undo ? { action: { label: "Undo", onClick: () => void save(undo) } } : undefined,
      );
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };
  if (!settings.data) {
    return (
      <PageLayout title="Warnings and fees" back={back}>
        {settings.isError ? (
          <ErrorState
            title="Warnings and fees could not be loaded"
            error={settings.error}
            onRetry={() => void settings.refetch()}
          />
        ) : (
          <Skeleton className="h-64" aria-busy="true" />
        )}
      </PageLayout>
    );
  }
  const now = settings.data;
  const locked = !isAdmin || update.isPending;
  return (
    <PageLayout title="Warnings and fees" back={back}>
      <div className="grid gap-8">
        <RecordSection
          label="When someone breaks a rule"
          {...named("part", "warning-steps")}
          content={<Steps steps={now.steps} locked={locked} mayChange={isAdmin} save={save} />}
        />
        <RecordSection
          label="How it works"
          content={
            <>
              <SettingSentence
                before="Warnings stop counting after"
                hasAfter={false}
                value={now.months === null ? NEVER : months(now.months)}
                selectTriggerProps={{
                  value: now.months === null ? NEVER : String(now.months),
                  disabled: locked,
                  onValueChange: (v) => void save({ months: v === NEVER ? null : Number(v) }),
                }}
                selectTriggerChildren={
                  <>
                    {(now.months === null ? MONTHS : withHeld(MONTHS, now.months)).map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {months(n)}
                      </SelectItem>
                    ))}
                    <SelectItem value={NEVER}>never</SelectItem>
                  </>
                }
              />
              <SettingSentence
                before="Who can suspend someone or end a membership:"
                hasAfter={false}
                value={now.who === "owner" ? "an owner" : "an owner or a manager"}
                selectTriggerProps={{
                  value: now.who,
                  disabled: locked,
                  onValueChange: (v) => void save({ who: v as Settings["who"] }),
                }}
                selectTriggerChildren={
                  <>
                    <SelectItem value="owner">an owner</SelectItem>
                    <SelectItem value="managers">an owner or a manager</SelectItem>
                  </>
                }
                hasSays
                says="They can take it back too. You choose who is a manager in Settings, Users."
              />
              <SettingSentence
                before="While someone is suspended, payments"
                hasAfter={false}
                value={now.payments === "stop" ? "stop" : "stop, or staff can keep them going"}
                selectTriggerProps={{
                  value: now.payments,
                  disabled: locked,
                  onValueChange: (v) => void save({ payments: v as Settings["payments"] }),
                }}
                selectTriggerChildren={
                  <>
                    <SelectItem value="stop">stop</SelectItem>
                    <SelectItem value="go">stop, or staff can keep them going</SelectItem>
                  </>
                }
                hasSays
                says="Ask a lawyer before you charge someone who can't come in."
              />
            </>
          }
        />
        <RecordSection
          label="Set fees"
          {...named("part", "set-fees")}
          content={<Fees settings={now} locked={locked} mayChange={isAdmin} save={save} />}
        />
      </div>
    </PageLayout>
  );
}

function Steps({
  steps,
  locked,
  mayChange,
  save,
}: {
  steps: WarningStep[];
  locked: boolean;
  mayChange: boolean;
  save: Save;
}) {
  const change = (at: number, next: Partial<WarningStep>) =>
    void save({ steps: steps.map((step, i) => (i === at ? { ...step, ...next } : step)) });
  return (
    <div className="grid w-full gap-1">
      <ol className="divide-y rounded-lg border">
        {steps.map((step, at) => {
          const last = at === steps.length - 1;
          const time = `${nth(at + 1)} time${last ? " and after" : ""}`;
          return (
            // The place in the list is what a step is.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            <li key={at} className="flex items-start gap-2 px-4 py-2">
              <SettingLine className="flex-1">
                <span className="min-w-28 font-medium">{time}</span>
                <SettingChoice
                  aria-label={`${time}, what happens`}
                  value={step.does}
                  disabled={locked}
                  shown={DOES[step.does]}
                  onValueChange={(v) => {
                    const does = v as WarningStep["does"];
                    change(at, { does, days: does === "suspend" ? (step.days ?? 14) : null });
                  }}
                >
                  {(Object.keys(DOES) as WarningStep["does"][]).map((does) => (
                    <SelectItem key={does} value={does}>
                      {DOES[does]}
                    </SelectItem>
                  ))}
                </SettingChoice>
                {step.does === "suspend" && step.days ? (
                  <>
                    <span>for</span>
                    <SettingChoice
                      aria-label={`${time}, for how long`}
                      value={String(step.days)}
                      disabled={locked}
                      shown={howLong(step.days)}
                      onValueChange={(v) => change(at, { days: Number(v) })}
                    >
                      {withHeld(DAYS, step.days).map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {howLong(n)}
                        </SelectItem>
                      ))}
                    </SettingChoice>
                    <span>and bookings are</span>
                    <SettingChoice
                      aria-label={`${time}, what happens to bookings`}
                      value={step.bookings}
                      disabled={locked}
                      shown={BOOKINGS[step.bookings]}
                      onValueChange={(v) => change(at, { bookings: v as BookingsChoice })}
                    >
                      {(Object.keys(BOOKINGS) as BookingsChoice[]).map((key) => (
                        <SelectItem key={key} value={key}>
                          {BOOKINGS[key]}
                        </SelectItem>
                      ))}
                    </SettingChoice>
                  </>
                ) : null}
              </SettingLine>
              {last && at > 0 && mayChange ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="max-md:size-11"
                  disabled={locked}
                  aria-label={`Remove the ${nth(at + 1)} time`}
                  onClick={() => void save({ steps: steps.slice(0, -1) }, { steps })}
                >
                  <XIcon />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ol>
      {mayChange && steps.length < MOST_STEPS ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start max-md:h-11"
          disabled={locked}
          onClick={() =>
            void save({ steps: [...steps, { does: "ask", days: null, bookings: "give_back" }] })
          }
        >
          <PlusIcon />
          Add a step
        </Button>
      ) : null}
    </div>
  );
}

function Fees({
  settings,
  locked,
  mayChange,
  save,
}: {
  settings: Settings;
  locked: boolean;
  mayChange: boolean;
  save: Save;
}) {
  const [adding, setAdding] = useState(false);
  const { fees, currency } = settings;
  if (!currency) {
    return (
      <p className="text-sm text-muted-foreground">
        Pick a currency in{" "}
        <Link to="/settings/orders" className="underline underline-offset-4">
          Order settings
        </Link>{" "}
        first.
      </p>
    );
  }
  return (
    <div className="grid w-full gap-3">
      <Alert variant="warning">
        <TriangleAlertIcon aria-hidden />
        <AlertDescription className="text-warning-foreground">
          Ask a lawyer before you charge any of these. A fee has to be fair, and people have to know
          about it before they join.
        </AlertDescription>
      </Alert>
      {fees.length ? (
        <ul className="divide-y rounded-lg border">
          {fees.map((fee) => (
            <li key={fee.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1 break-words font-medium">{fee.name}</span>
              <span className="tabular-nums">{feeWords(fee, currency)}</span>
              {mayChange ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="max-md:size-11"
                  disabled={locked}
                  aria-label={`Remove ${fee.name}`}
                  onClick={() => void save({ fees: fees.filter((f) => f.id !== fee.id) }, { fees })}
                >
                  <XIcon />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : adding ? null : (
        <p className="text-sm text-muted-foreground">
          No set fees. Staff add one to someone from their page, and it goes on their next payment.
        </p>
      )}
      {adding ? (
        <AddFee
          currency={currency}
          taken={fees}
          busy={locked}
          onCancel={() => setAdding(false)}
          onAdd={async (fee) => {
            if (await save({ fees: [...fees, fee] })) setAdding(false);
          }}
        />
      ) : mayChange && fees.length < MOST_FEES ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start max-md:h-11"
          disabled={locked}
          onClick={() => setAdding(true)}
        >
          <PlusIcon />
          Add a fee
        </Button>
      ) : null}
    </div>
  );
}

/** An id for a new fee from its name, none of those taken. */
export function feeId(name: string, taken: readonly Pick<SetFee, "id">[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 34) || "fee";
  let id = base;
  for (let n = 2; taken.some((fee) => fee.id === id); n += 1) id = `${base}-${n}`;
  return id;
}

const ONCE = "once";
const EACH = [10, 15, 30, 60];

function AddFee({
  currency,
  taken,
  busy,
  onAdd,
  onCancel,
}: {
  currency: string;
  taken: SetFee[];
  busy: boolean;
  onAdd: (fee: SetFee) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [each, setEach] = useState(ONCE);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Form
      className="grid gap-4 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const minor = fromMajorInput(amount.trim(), currency);
        if (!minor) {
          setProblem("Write an amount, like 25");
          return;
        }
        void onAdd({
          id: feeId(name, taken),
          name: name.trim(),
          amount: minor,
          minutes: each === ONCE ? null : Number(each),
        });
      }}
    >
      <Field need="required" missing="Say what it is for" className="grid gap-2">
        <FieldLabel htmlFor="set-fee-name">What it is for</FieldLabel>
        <Input
          id="set-fee-name"
          maxLength={60}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field need="required" missing="Write an amount" className="grid gap-2">
        <FieldLabel htmlFor="set-fee-amount">{`Amount (${currency})`}</FieldLabel>
        <Input
          id="set-fee-amount"
          inputMode="decimal"
          autoComplete="off"
          className="sm:w-36"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setProblem(null);
          }}
        />
        {problem ? <FieldError>{problem}</FieldError> : null}
      </Field>
      <SettingSentence
        before="Charge it"
        hasAfter={false}
        value={each === ONCE ? "once" : `for each ${each} minutes`}
        selectTriggerProps={{ value: each, onValueChange: setEach }}
        selectTriggerChildren={
          <>
            <SelectItem value={ONCE}>once</SelectItem>
            {EACH.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {`for each ${n} minutes`}
              </SelectItem>
            ))}
          </>
        }
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="max-md:h-11" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="max-md:h-11" disabled={busy}>
          Add
        </Button>
      </div>
    </Form>
  );
}
