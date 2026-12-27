// One health form or doctor's letter to read, and what comes of it (stage 177, ADRs 2371 and
// 2372): what they sent and answered on the left, "Can Sam train?" on the right. Agreed drawing:
// .kim/mockups/gym/health-holds/index.html, #letter-4. Only for staff who read health answers: the
// host refuses anyone else, and keeps every opening.
import { say } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ExternalLinkIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { firstNameOf, useReadsHealth } from "#/components/health/health-access";
import { PageLayout } from "#/components/layout/page-layout";
import { useBusinessZone } from "#/components/people/hold-access";
import { UntilSentence } from "#/components/people/hold-until";
import { formatDate, formatDateTime, holdDay, nextDay } from "#/lib/format";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/health/$id")({
  staticData: { pageWidth: "standard", skeleton: "record" },
  loader: (page) =>
    opensWith(page, [
      page.context.navPermissions.includes("agreements:health") &&
        read("health.check.get", { id: page.params.id }),
      read("settings.get", {}),
    ]),
  component: HealthCheckPage,
});

type Check = CoreOutput<"health.check.get">;
type Decide = CoreInput<"health.decide">;

const BACK = { to: "/" as const, label: "Today" };

function HealthCheckPage() {
  const { id } = Route.useParams();
  const reads = useReadsHealth();
  const check = useOp("health.check.get", { id }, { enabled: reads, refetchOnWindowFocus: false });
  const zone = useBusinessZone();
  if (!reads) {
    return (
      <PageLayout title="Health" back={BACK}>
        <EmptyState
          title="You can't read health answers"
          description="An admin can let you, in Settings, Health and waivers."
        />
      </PageLayout>
    );
  }
  if (!check.data || !zone) {
    return (
      <PageLayout title="Health" back={BACK}>
        {check.isError ? (
          <ErrorState
            title="This could not be loaded"
            error={check.error}
            onRetry={() => void check.refetch()}
          />
        ) : (
          <Skeleton className="h-64" aria-busy="true" />
        )}
      </PageLayout>
    );
  }
  const name = firstNameOf(check.data.name);
  return (
    <PageLayout title={titleOf(check.data, name)} back={BACK} description={whereWords(check.data)}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-4">
          <Sent check={check.data} name={name} />
          <Answers check={check.data} name={name} />
          <Before check={check.data} />
          <p className="text-sm">
            <Link
              to="/people/$id"
              params={{ id: check.data.personId }}
              className="font-medium underline"
            >
              {`Open ${name}'s page`}
            </Link>
          </p>
        </div>
        <DecisionForm
          // Written again from what the host says when it has moved.
          key={check.data.rev}
          check={check.data}
          name={name}
          zone={zone}
          onMoved={() => void check.refetch()}
        />
      </div>
    </PageLayout>
  );
}

export function titleOf(check: Pick<Check, "sent" | "form" | "source">, name: string): string {
  const last = check.sent[0];
  if (last) return last.fileId ? `${name}'s letter` : `How ${name} is now`;
  return check.form ? `${name}'s health form` : `${name} was hurt here`;
}

/** What it stops now, in one line. */
export function whereWords(
  check: Pick<Check, "held" | "everything" | "only" | "paymentWaits">,
): string {
  const waits = check.paymentWaits ? " Their first payment starts when they can train." : "";
  if (!check.held) return `Nothing here is stopping them.${waits}`;
  const what = check.everything
    ? "book or come in"
    : `book ${check.only.map((thing) => thing.title).join(", ") || "some things"}`;
  return `They can't ${what} yet.${waits}`;
}

/** What they sent, the newest first. */
function Sent({ check, name }: { check: Check; name: string }) {
  const files = check.sent.flatMap((s) => (s.fileId ? [s.fileId] : []));
  const open = useOp(
    "photo.open",
    { ids: files },
    // An address lapses after five minutes: asked for again before it does.
    { enabled: files.length > 0, refetchInterval: 4 * 60_000, refetchOnWindowFocus: false },
  );
  if (!check.sent.length) return null;
  const shown = new Map(open.data?.items.map((file) => [file.id, file]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{`What ${name} sent`}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {open.isError ? <FieldError>{errorMessage(open.error)}</FieldError> : null}
        {check.sent.map((sent) => {
          const file = sent.fileId ? shown.get(sent.fileId) : undefined;
          return (
            <div key={sent.id} className="grid gap-2">
              <p className="text-sm text-muted-foreground">{formatDateTime(sent.sentAt)}</p>
              {sent.words ? <p className="whitespace-pre-line text-sm">{sent.words}</p> : null}
              {!sent.fileId ? null : !file ? (
                open.isPending ? (
                  <Skeleton className="h-40" aria-busy="true" />
                ) : (
                  <p className="text-sm text-muted-foreground">This letter is no longer kept.</p>
                )
              ) : file.type === "image/jpeg" ? (
                <a href={file.url} target="_blank" rel="noreferrer">
                  <img
                    src={file.url}
                    alt={`${name}'s letter. Open it full size`}
                    className="max-h-160 w-full rounded-md border bg-muted object-contain"
                  />
                </a>
              ) : (
                <Button asChild variant="outline" className="w-fit max-md:h-11">
                  <a href={file.url} target="_blank" rel="noreferrer">
                    Open the letter
                    <ExternalLinkIcon aria-hidden />
                  </a>
                </Button>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

/** The form they said yes on: the yeses first, then the rest. */
function Answers({ check, name }: { check: Check; name: string }) {
  if (check.note) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>What happened</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1">
          <p className="whitespace-pre-line text-sm">{check.note}</p>
          <p className="text-sm text-muted-foreground">
            {[check.openedBy ?? "Staff", formatDateTime(check.openedAt)].join(", ")}
          </p>
        </CardContent>
      </Card>
    );
  }
  if (!check.form) return null;
  const answers = [...check.form.answers].sort((a, b) => Number(b.yes) - Number(a.yes));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{`What ${name} answered`}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          {`${check.child ? "A parent or guardian answered for them, " : ""}${formatDateTime(check.form.acceptedAt)}`}
        </p>
        <ul className="divide-y">
          {answers.map((answer) => (
            <li key={answer.key} className="flex items-start gap-3 py-2">
              <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
                <p className={answer.yes ? "font-medium" : undefined}>{answer.text}</p>
                {answer.note ? (
                  <p className="whitespace-pre-line text-muted-foreground">{answer.note}</p>
                ) : null}
              </div>
              <Badge variant={answer.yes ? "warning" : "outline"}>
                {answer.yes ? "Yes" : "No"}
              </Badge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const SAID = { ok: "OK to train", limits: "OK with limits", more: "Asked for more" } as const;

function Before({ check }: { check: Check }) {
  if (!check.decisions.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>What was said before</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {check.decisions.map((d) => (
            <li key={d.at} className="grid gap-0.5 py-2 text-sm">
              <p className="font-medium">
                {d.goodUntil ? `${SAID[d.what]} until ${formatDate(d.goodUntil)}` : SAID[d.what]}
              </p>
              {(d.coachLine ?? d.asked) ? <p>{d.coachLine ?? d.asked}</p> : null}
              <p className="text-muted-foreground">
                {[d.by ?? "Staff", formatDateTime(d.at)].join(", ")}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

interface Draft {
  can: "yes" | "no" | "";
  /** Null: no end. Empty: a day, not chosen yet. */
  until: string | null;
  coachLine: string;
  ask: string;
  wants: "letter" | "words";
}

/** What the form says to the host, or what is missing in words. */
export function decisionOf(
  check: Pick<Check, "id" | "rev">,
  draft: Draft,
): { input: Decide } | { problem: "can" | "until" | "ask" } {
  const base = { id: check.id, rev: check.rev };
  if (!draft.can) return { problem: "can" };
  if (draft.can === "no") {
    const ask = draft.ask.trim();
    return ask ? { input: { ...base, what: "more", ask, wants: draft.wants } } : { problem: "ask" };
  }
  if (draft.until === "") return { problem: "until" };
  const coachLine = draft.coachLine.trim();
  return {
    input: {
      ...base,
      goodUntil: draft.until,
      ...(coachLine ? { what: "limits", coachLine } : { what: "ok" }),
    },
  };
}

function DecisionForm({
  check,
  name,
  zone,
  onMoved,
}: {
  check: Check;
  name: string;
  zone: string;
  onMoved: () => void;
}) {
  const navigate = useNavigate();
  const decide = useOpMutation("health.decide", {
    invalidates: ["health.", "person.", "agreement.", "subscription.", "extension."],
  });
  const [draft, setDraft] = useState<Draft>({
    can: "",
    until: check.need === "letter" ? check.suggestedUntil : null,
    coachLine: "",
    ask: "",
    wants: check.need === "form" ? "words" : "letter",
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const askBox = useRef<HTMLTextAreaElement>(null);
  const dateBox = useRef<HTMLInputElement>(null);
  const change = (next: Partial<Draft>) => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...next }));
  };

  async function onSave() {
    const said = decisionOf(check, draft);
    if ("problem" in said) {
      setProblem(said.problem);
      if (said.problem === "ask") askBox.current?.focus();
      if (said.problem === "until") dateBox.current?.focus();
      return;
    }
    setRefusal(null);
    try {
      const done = await decide.mutateAsync(said.input);
      const told = done.told.length ? " They're being told." : "";
      toast.success(
        said.input.what === "more"
          ? `Saved.${told}`
          : done.canBook
            ? `${name} can book now.${told}`
            : `Saved. Something else still stops ${name} booking.`,
      );
      await navigate({ to: "/" });
    } catch (error) {
      setRefusal(errorMessage(error));
      onMoved();
    }
  }

  return (
    <Form
      className="grid gap-4 rounded-lg border bg-card p-4"
      aria-label={`Can ${name} train?`}
      onSubmit={(event) => {
        event.preventDefault();
        void onSave();
      }}
    >
      <h2 className="font-semibold text-lg">{`Can ${name} train?`}</h2>
      {check.until && check.held ? (
        <p className="text-sm text-muted-foreground">
          {`Their time off ends by itself on ${holdDay(check.until, zone)}.`}
        </p>
      ) : null}
      <RadioGroup
        value={draft.can}
        onValueChange={(can) => change({ can: can as "yes" | "no" })}
        aria-label={`Can ${name} train?`}
        className="grid gap-2"
      >
        <OptionCard
          value="yes"
          kind={draft.can === "yes" ? "chosen" : "open"}
          title="Yes"
          line={`${name} can book as soon as you save`}
        />
        <OptionCard
          value="no"
          kind={draft.can === "no" ? "chosen" : "open"}
          title="Not yet"
          line={`Tell ${name} what you need`}
        />
      </RadioGroup>
      {problem === "can" ? <FieldError>Choose yes or not yet</FieldError> : null}
      {draft.can === "yes" ? (
        <>
          <div className="grid gap-1">
            <UntilSentence
              before="OK to train until"
              day={draft.until}
              onDayChange={(until) => change({ until })}
              first={nextDay(zone)}
              label="The day we ask again"
              inputRef={dateBox}
              invalid={problem === "until"}
            />
            {draft.until === null ? null : (
              <p className="text-[13px] text-muted-foreground">
                {`We remind ${name} two weeks before. Booking stops that day until you read a new one.`}
              </p>
            )}
            {problem === "until" ? <FieldError>Choose the day</FieldError> : null}
          </div>
          <Field need="optional" className="gap-2">
            <FieldLabel htmlFor="health-coaches">{say("For the {term:staffmembers}")}</FieldLabel>
            <Textarea
              id="health-coaches"
              maxLength={140}
              rows={3}
              value={draft.coachLine}
              onChange={(event) => change({ coachLine: event.target.value })}
              aria-describedby="health-coaches-help"
            />
            <p id="health-coaches-help" className="text-[13px] text-muted-foreground">
              {`${name} sees it too. Say what to avoid, not why.`}
            </p>
          </Field>
        </>
      ) : null}
      {draft.can === "no" ? (
        <>
          <SettingSentence
            before="We need"
            value={WANTS[draft.wants]}
            hasAfter={false}
            selectTriggerProps={{
              value: draft.wants,
              onValueChange: (wants) => change({ wants: wants as Draft["wants"] }),
            }}
            selectTriggerChildren={
              <>
                <SelectItem value="letter">{WANTS.letter}</SelectItem>
                <SelectItem value="words">{WANTS.words}</SelectItem>
              </>
            }
          />
          <Field className="gap-2">
            <FieldLabel htmlFor="health-ask">{`What you need, as ${name} reads it`}</FieldLabel>
            <Textarea
              id="health-ask"
              ref={askBox}
              maxLength={500}
              rows={4}
              value={draft.ask}
              aria-invalid={problem === "ask"}
              onChange={(event) => change({ ask: event.target.value })}
            />
            {problem === "ask" ? <FieldError>Say what you need from them</FieldError> : null}
          </Field>
        </>
      ) : null}
      {refusal ? <FieldError>{refusal}</FieldError> : null}
      <Button type="submit" className="max-md:h-11" disabled={decide.isPending}>
        {decide.isPending ? "Saving…" : "Save"}
      </Button>
      <p className="text-[13px] text-muted-foreground">
        {`The email to ${name} says only that you've read their form.`}
      </p>
    </Form>
  );
}

const WANTS = { letter: "a letter from their doctor", words: "an answer in their own words" };
