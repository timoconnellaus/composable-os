// Give someone a warning (stage 180, ADRs 2400 to 2402): which house rule, what happened, then what
// happens next, picked by the business's steps; and before a suspension or the end of a membership,
// everything it does. A page of its own (a decision with several parts, not a dialog), narrow, for
// someone with people:hold. Built from .kim/mockups/gym/running/index.html, screens warning-4 and
// warning-5.
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { named } from "@composable-os/ui/lib/cos-name";
import { keepPreviousData } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { useBusinessZone, useHoldAccess } from "#/components/people/hold-access";
import { BookingsRow, MessageRow, Row } from "#/components/people/hold-rows";
import { UntilSentence } from "#/components/people/hold-until";
import { PhotoPick } from "#/components/warnings/photo-pick";
import { BOOKINGS, type BookingsChoice, whichTime } from "#/components/warnings/words";
import { formatDate, holdDay, nextDay } from "#/lib/format";
import { formatMoney, fromMajorInput } from "#/lib/money";
import { callOp } from "#/lib/operations";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/people/$id_/warning")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      read("person.get", { id: page.params.id }),
      read("settings.get", {}),
      ...(page.context.navPermissions.includes("people:hold")
        ? [read("warning.rules", {}), read("warning.preview", { personId: page.params.id })]
        : []),
    ]),
  component: WarningPage,
});

type Preview = CoreOutput<"warning.preview">;
type Does = "warn" | "suspend" | "end";

function WarningPage() {
  const { id } = Route.useParams();
  const { holds } = useHoldAccess();
  const person = useOp("person.get", { id });
  const zone = useBusinessZone();
  const back = {
    to: "/people/$id",
    params: { id },
    label: person.data?.displayName ?? "Back",
  } as const;
  if (!holds) {
    return (
      <PageLayout title="Give a warning" back={back}>
        <EmptyState
          title="You can't give a warning"
          description="An admin can let you, in Settings, Users."
        />
      </PageLayout>
    );
  }
  if (person.isError) {
    return (
      <PageLayout title="Give a warning" back={{ to: "/people", label: "People" }}>
        <ErrorState
          title="Could not load this person"
          error={person.error}
          onRetry={() => void person.refetch()}
        />
      </PageLayout>
    );
  }
  if (!person.data || !zone) {
    return (
      <PageLayout title="Give a warning" back={back}>
        <Skeleton className="h-64" aria-busy="true" />
      </PageLayout>
    );
  }
  return (
    <WarningForm
      personId={id}
      name={person.data.givenName || person.data.displayName}
      zone={zone}
      back={back}
    />
  );
}

const OTHER = "other";

function WarningForm({
  personId,
  name,
  zone,
  back,
}: {
  personId: string;
  name: string;
  zone: string;
  back: { to: "/people/$id"; params: { id: string }; label: string };
}) {
  const navigate = useNavigate();
  const rules = useOp("warning.rules", {});
  const [rule, setRule] = useState("");
  const [note, setNote] = useState("");
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [does, setDoes] = useState<Does | null>(null);
  // The button that sent the form, so a rule is asked for whichever it was.
  const pressed = useRef<Does | "note" | null>(null);
  const picked = rules.data?.items.find((r) => `${r.object} ${r.id}` === rule);
  const about = {
    personId,
    ...(picked ? { rule: { object: picked.object, id: picked.id } } : {}),
  };
  const first = useOp("warning.preview", about, { placeholderData: keepPreviousData });
  const give = useOpMutation("warning.give", {
    invalidates: ["person.", "record.", "extension.", "subscription.", "owing."],
  });
  const kept = {
    ...about,
    ...(note.trim() ? { note: note.trim() } : {}),
    ...(photoId ? { photoId } : {}),
  };
  // Back to the tab their warnings are on.
  const leave = () =>
    navigate({ to: "/people/$id", params: { id: personId }, search: { tab: "overview" } });

  function choose(next: Does | "note") {
    if (next === "note") void writeDown();
    else setDoes(next);
  }

  async function writeDown() {
    if (!note.trim()) {
      toast.error("Say what happened first");
      return;
    }
    try {
      await give.mutateAsync({ ...kept, does: "note" });
      toast.success(`Written down. ${name} isn't told.`);
      await leave();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  if (does && first.data) {
    return (
      <Decide
        does={does}
        about={about}
        kept={kept}
        first={first.data}
        name={name}
        zone={zone}
        back={back}
        give={(input) => give.mutateAsync(input)}
        onBack={() => setDoes(null)}
        onDone={leave}
      />
    );
  }

  const step = first.data?.step;
  const may = first.data?.mayDecide ?? false;
  // The business's step first, then the rest.
  const usual: Does =
    may && (step?.does === "suspend" || step?.does === "end") ? step.does : "warn";
  const choices: [Does, string][] = [
    ["warn", usual === "warn" ? `Warn ${name}` : "Just warn"],
    ...(may
      ? ([
          ["suspend", `Suspend ${name}`],
          ["end", "End the membership"],
        ] as [Does, string][])
      : []),
  ];
  choices.sort(([a], [b]) => Number(b === usual) - Number(a === usual));
  return (
    <PageLayout title="What happened?" back={back}>
      <Form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          choose(pressed.current ?? usual);
          pressed.current = null;
        }}
      >
        <Field need="required" missing="Pick a rule, or Something else" className="grid gap-2">
          <FieldLabel htmlFor="warning-rule">Which house rule</FieldLabel>
          {rules.isError ? (
            <FieldError>{errorMessage(rules.error)}</FieldError>
          ) : (
            <Select value={rule} disabled={!rules.data} onValueChange={setRule}>
              <SelectTrigger id="warning-rule" className="w-full max-md:h-11">
                <SelectValue placeholder="Pick a rule" />
              </SelectTrigger>
              <SelectContent>
                {(rules.data?.items ?? []).map((r) => (
                  <SelectItem key={r.id} value={`${r.object} ${r.id}`}>
                    {r.title}
                  </SelectItem>
                ))}
                <SelectItem value={OTHER}>Something else</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field need="optional" className="grid gap-2">
          <FieldLabel htmlFor="warning-note">
            Details, only for staff who can give warnings
          </FieldLabel>
          <Textarea
            id="warning-note"
            maxLength={4000}
            rows={4}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <PhotoPick
          personId={personId}
          photoId={photoId}
          onChange={setPhotoId}
          onSendingChange={setSending}
        />
        {first.isError ? (
          <FieldError>{errorMessage(first.error)}</FieldError>
        ) : first.data ? (
          <Alert variant="warning" role="status" {...named("part", "warning-step")}>
            <TriangleAlertIcon aria-hidden />
            <AlertDescription className="text-warning-foreground">
              {whichTime(first.data.nth, first.data.months, first.data.step)}
              {!may && first.data.step.does !== "warn"
                ? " Only an owner can suspend someone or end a membership, so ask one."
                : ""}
            </AlertDescription>
          </Alert>
        ) : (
          <Skeleton className="h-12" aria-busy="true" />
        )}
        <div className="flex flex-wrap gap-2">
          {choices.map(([key, label]) => (
            <Button
              key={key}
              type="submit"
              variant={key === usual ? "default" : "outline"}
              className="max-md:h-11"
              disabled={!first.data || sending || give.isPending}
              onClick={() => {
                pressed.current = key;
              }}
            >
              {label}
            </Button>
          ))}
          <Button
            type="submit"
            variant="ghost"
            className="max-md:h-11"
            disabled={!first.data || sending || give.isPending}
            onClick={() => {
              pressed.current = "note";
            }}
          >
            Only write it down
          </Button>
        </div>
      </Form>
    </PageLayout>
  );
}

const NOTHING = "nothing";
const ALL = "all";
const PART = "part";

/** What a warning, a suspension or the end of a membership does, before it does it. */
function Decide({
  does,
  about,
  kept,
  first,
  name,
  zone,
  back,
  give,
  onBack,
  onDone,
}: {
  does: Does;
  about: Pick<CoreInput<"warning.preview">, "personId" | "rule">;
  kept: Pick<CoreInput<"warning.give">, "personId" | "rule" | "note" | "photoId">;
  first: Preview;
  name: string;
  zone: string;
  back: { to: "/people/$id"; params: { id: string }; label: string };
  give: (input: CoreInput<"warning.give">) => Promise<CoreOutput<"warning.give">>;
  onBack: () => void;
  onDone: () => Promise<void>;
}) {
  const suspending = does === "suspend";
  const ending = does === "end";
  const [until, setUntil] = useState<string | null>(suspending ? first.step.until : null);
  // Today is asked for by leaving the day out.
  const [from, setFrom] = useState<string | null>(null);
  const [bookings, setBookings] = useState<BookingsChoice>(first.step.bookings);
  const [payments, setPayments] = useState<"stop" | "go">("stop");
  const [barred, setBarred] = useState(false);
  const [refund, setRefund] = useState(NOTHING);
  const [part, setPart] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // The page was swapped for this one: a screen reader starts at what it says.
  useEffect(() => top.current?.focus(), []);
  const what = {
    ...about,
    does,
    ...(suspending ? { bookings, payments, ...(until ? { until } : {}) } : {}),
    ...(ending ? { barred, ...(from ? { from } : {}) } : {}),
  };
  const preview = useOp("warning.preview", what, { placeholderData: keepPreviousData });
  const { refunds } = useHoldAccess();
  const shown = preview.data;
  const ours = shown?.message ?? "";
  const day = shown?.until ? holdDay(shown.until, zone) : null;
  const fromDay = shown?.from ? holdDay(shown.from, zone) : null;
  const last = shown?.lastPaid ?? null;
  const title = suspending
    ? `Suspend ${name}${day ? ` until ${day}` : ""}?`
    : ending
      ? `End ${name}'s membership${fromDay ? ` on ${fromDay}` : ""}?`
      : `Warn ${name}?`;

  async function payBack(): Promise<void> {
    if (!last || refund === NOTHING) return;
    const amount = refund === ALL ? last.left : fromMajorInput(part.trim(), last.currency);
    if (!amount) return;
    try {
      const asked = await callOp("order.refund", {
        id: last.orderId,
        amount,
        reason: "Membership ended",
      });
      const sum = formatMoney(amount, last.currency);
      toast.success(
        asked.pending.length
          ? `Paying back ${sum} is waiting for approval`
          : `${sum} is being paid back`,
      );
    } catch (error) {
      toast.error(`Nothing was paid back. ${errorMessage(error)}`);
    }
  }

  async function onGive() {
    if (!shown || preview.isPlaceholderData) return;
    if (until === "" || from === "") {
      setProblem("Choose the day");
      return;
    }
    if (last && refund === PART) {
      const amount = fromMajorInput(part.trim(), last.currency);
      if (!amount || amount > last.left) {
        setProblem(`Write how much to pay back, up to ${formatMoney(last.left, last.currency)}`);
        return;
      }
    }
    const text = (message ?? ours).trim();
    if (!text) {
      setProblem("Write what they are told");
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const given = await give({
        ...what,
        ...kept,
        message: text,
        bookingIds: shown.bookings.map((b) => b.id),
      });
      const told = shown.tells.length ? " and is being told" : "";
      toast.success(
        suspending
          ? `${name} is suspended${told}`
          : ending
            ? `The membership ${fromDay ? `ends on ${fromDay}` : given.payments.every((p) => p.ok) ? "has ended" : "is being ended"}`
            : shown.tells.length
              ? `${name} is being told`
              : "The warning is on their page",
      );
      for (const step of given.payments) {
        if (step.ok) continue;
        const not = ending ? `${step.title} hasn't ended yet` : `Payments for ${step.title} go on`;
        toast.error(`${not}: ${step.why ?? "ask the payment company"}`);
      }
      await payBack();
      await onDone();
    } catch (error) {
      setProblem(errorMessage(error));
      void preview.refetch();
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageLayout title={title} back={back}>
      <Form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void onGive();
        }}
      >
        <div ref={top} tabIndex={-1} className="grid gap-1 outline-none empty:hidden">
          {suspending ? (
            <UntilSentence
              before={`${name} is suspended until`}
              day={until}
              onDayChange={setUntil}
              first={nextDay(zone)}
              label="The day it ends"
            />
          ) : null}
          {ending ? (
            <div className="flex flex-wrap items-center gap-x-2">
              <SettingSentence
                before="It ends"
                hasAfter={false}
                value={from === null ? "today" : "on a later day"}
                selectTriggerProps={{
                  value: from === null ? "today" : "later",
                  onValueChange: (next) => setFrom(next === "today" ? null : nextDay(zone)),
                }}
                selectTriggerChildren={
                  <>
                    <SelectItem value="today">today</SelectItem>
                    <SelectItem value="later">on a later day</SelectItem>
                  </>
                }
              />
              {from === null ? null : (
                <Input
                  type="date"
                  className="w-40 max-md:h-11"
                  aria-label="The day the membership ends"
                  min={nextDay(zone)}
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              )}
            </div>
          ) : null}
        </div>
        {preview.isError ? (
          <FieldError>{errorMessage(preview.error)}</FieldError>
        ) : !shown ? (
          <Skeleton className="h-40" aria-busy="true" />
        ) : (
          <div className="divide-y rounded-lg border" {...named("part", "warning-does")}>
            {suspending ? (
              <Row title={`${name} can't book or get in`}>
                {day
                  ? `From now until ${day}, then it ends by itself`
                  : "From now until you end it"}
              </Row>
            ) : null}
            {ending ? (
              <Row title={`${name} can't book or get in`}>
                {fromDay ? `From ${fromDay}. Until then they can.` : "From now"}
              </Row>
            ) : null}
            {suspending ? (
              // Kept: the host lists none, so the ones seen first are still shown to choose from.
              <SuspendedBookings
                shown={shown}
                about={about}
                until={until}
                choice={bookings}
                onChoiceChange={setBookings}
              />
            ) : null}
            {ending && shown.bookings.length ? (
              <BookingsRow
                bookings={shown.bookings}
                choice="end"
                choices={{ end: "cancelled and given back" }}
              />
            ) : null}
            {suspending && shown.payments.length ? (
              <PaymentsRow
                shown={shown}
                day={day}
                payments={payments}
                onPaymentsChange={setPayments}
              />
            ) : null}
            {ending && shown.payments.length ? (
              <Row title={fromDay ? `Payments stop on ${fromDay}` : "Payments stop now"}>
                {shown.payments.map((p) => p.title).join(", ")}
              </Row>
            ) : null}
            {ending && last && refunds ? (
              <div className="grid gap-1 px-4 py-2">
                <SettingSentence
                  before={`Of their last payment, ${formatMoney(last.left, last.currency)} on ${formatDate(last.paidAt)}, pay back`}
                  hasAfter={false}
                  value={refund === ALL ? "all of it" : refund === PART ? "some of it" : "nothing"}
                  selectTriggerProps={{ value: refund, onValueChange: setRefund }}
                  selectTriggerChildren={
                    <>
                      <SelectItem value={NOTHING}>nothing</SelectItem>
                      <SelectItem value={ALL}>all of it</SelectItem>
                      <SelectItem value={PART}>some of it</SelectItem>
                    </>
                  }
                />
                {refund === PART ? (
                  <Input
                    className="w-36 max-md:h-11"
                    inputMode="decimal"
                    aria-label={`How much to pay back (${last.currency})`}
                    value={part}
                    onChange={(event) => setPart(event.target.value)}
                  />
                ) : null}
              </div>
            ) : null}
            {ending ? (
              <div className="px-4 py-2">
                <SettingSentence
                  control="switch"
                  before={`${name} can't join again until you let them`}
                  hasAfter={false}
                  checked={barred}
                  switchProps={{ checked: barred, onCheckedChange: setBarred }}
                />
              </div>
            ) : null}
            <MessageRow
              name={name}
              preview={shown}
              ours={ours}
              ready={!preview.isPlaceholderData}
              message={message}
              onMessageChange={setMessage}
            />
          </div>
        )}
        <div className="grid gap-2">
          {problem ? <FieldError>{problem}</FieldError> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="max-md:h-11" onClick={onBack}>
              Not now
            </Button>
            <Button
              type="submit"
              variant={does === "warn" ? "default" : "destructive"}
              className="max-md:h-11"
              disabled={busy || !shown || preview.isPlaceholderData}
            >
              {suspending ? `Suspend ${name}` : ending ? "End the membership" : `Warn ${name}`}
            </Button>
          </div>
        </div>
      </Form>
    </PageLayout>
  );
}

/** The bookings a suspension takes, which staff may keep instead: kept ones are still listed. */
function SuspendedBookings({
  shown,
  about,
  until,
  choice,
  onChoiceChange,
}: {
  shown: Preview;
  about: Pick<CoreInput<"warning.preview">, "personId" | "rule">;
  until: string | null;
  choice: BookingsChoice;
  onChoiceChange: (choice: BookingsChoice) => void;
}) {
  const all = useOp(
    "warning.preview",
    { ...about, does: "suspend", bookings: "give_back", ...(until ? { until } : {}) },
    { enabled: choice === "keep", placeholderData: keepPreviousData },
  );
  const bookings = choice === "keep" ? (all.data?.bookings ?? []) : shown.bookings;
  if (choice === "keep" && !all.data) return <Row title="Bookings are kept" />;
  return (
    <BookingsRow
      bookings={bookings}
      choice={choice}
      choices={BOOKINGS}
      onChoiceChange={onChoiceChange}
    />
  );
}

function PaymentsRow({
  shown,
  day,
  payments,
  onPaymentsChange,
}: {
  shown: Preview;
  day: string | null;
  payments: "stop" | "go";
  onPaymentsChange: (payments: "stop" | "go") => void;
}) {
  const stop = day ? `stop until ${day}` : "stop until you end it";
  const stuck = shown.payments.filter((p) => !p.ok);
  const plans = shown.payments.map((p) => p.title).join(", ");
  return (
    <div className="grid gap-1 px-4 py-2">
      {shown.paymentsMayGo ? (
        <SettingSentence
          before="Payments"
          hasAfter={false}
          value={payments === "go" ? "keep going" : stop}
          selectTriggerProps={{
            value: payments,
            onValueChange: (next) => onPaymentsChange(next === "go" ? "go" : "stop"),
          }}
          selectTriggerChildren={
            <>
              <SelectItem value="stop">{stop}</SelectItem>
              <SelectItem value="go">keep going</SelectItem>
            </>
          }
        />
      ) : (
        <p className="py-1 text-sm font-medium">{`Payments ${stop}`}</p>
      )}
      <p className="pb-1 text-sm text-muted-foreground">{plans}</p>
      {payments === "stop"
        ? stuck.map((p) => (
            <p key={p.title} className="pb-1 text-sm text-warning-foreground">
              {`${p.title} can't be stopped: ${p.why ?? "ask the payment company"}`}
            </p>
          ))
        : null}
    </div>
  );
}
