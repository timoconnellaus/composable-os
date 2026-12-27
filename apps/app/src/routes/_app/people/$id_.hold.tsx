// Put someone on hold (stage 146, ADRs 2060 to 2062): what stops, until when, why, and before it
// starts, what it does: the bookings it cancels, their payments, and the message they get, which
// may be changed. A page of its own (a decision with several parts, not a dialog), for someone
// with people:hold. Drawn from .kim/mockups/gym/on-hold/put-on-hold.html (warning 5 of the gym's
// drawings).
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { named } from "@composable-os/ui/lib/cos-name";
import { keepPreviousData } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { useBusinessZone, useHoldAccess } from "#/components/people/hold-access";
import { UntilSentence } from "#/components/people/hold-until";
import { formatDateTime, holdDay, nextDay } from "#/lib/format";
import { callOp } from "#/lib/operations";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/people/$id_/hold")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      read("person.get", { id: page.params.id }),
      read("settings.get", {}),
      page.context.navPermissions.includes("people:hold") &&
        read("person.hold.preview", { personId: page.params.id, covers: "both", cancel: true }),
    ]),
  component: HoldPage,
});

function HoldPage() {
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
      <PageLayout title="Put on hold" back={back}>
        <EmptyState
          title="You can't put someone on hold"
          description="An admin can let you, in Settings, Users."
        />
      </PageLayout>
    );
  }
  if (person.isError) {
    return (
      <PageLayout title="Put on hold" back={{ to: "/people", label: "People" }}>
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
      <PageLayout title="Put on hold" back={back}>
        <Skeleton className="h-64" aria-busy="true" />
      </PageLayout>
    );
  }
  const name = person.data.givenName || person.data.displayName;
  return (
    <PageLayout title={`Put ${name} on hold`} back={back}>
      <HoldForm personId={id} name={name} zone={zone} />
    </PageLayout>
  );
}

type Covers = NonNullable<CoreInput<"person.hold.start">["covers"]>;
type Preview = CoreOutput<"person.hold.preview">;

const COVERS: Record<Covers, string> = {
  both: "book or get in",
  bookings: "book",
  door: "get in",
};

function HoldForm({ personId, name, zone }: { personId: string; name: string; zone: string }) {
  const navigate = useNavigate();
  const { pauses } = useHoldAccess();
  const [covers, setCovers] = useState<Covers>("both");
  const [until, setUntil] = useState<string | null>(null);
  const [cancel, setCancel] = useState(true);
  const [words, setWords] = useState("");
  // What the preview reads: the words once they are finished, not at every letter.
  const [said, setSaid] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [pay, setPay] = useState<"go" | "pause">("go");
  // Null: the host's own message. Written over once "Change" is pressed.
  const [message, setMessage] = useState<string | null>(null);
  const [tell, setTell] = useState(true);
  const [missing, setMissing] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const start = useOpMutation("person.hold.start", {
    invalidates: ["record.", "extension."],
  });
  const pause = useOpMutation("subscription.pause");
  const what = {
    personId,
    covers,
    ...(until ? { until } : {}),
    cancel: cancel && covers !== "door",
  };
  const preview = useOp("person.hold.preview", what, { placeholderData: keepPreviousData });
  // The words change the message and nothing else, so they are read apart: leaving their box never
  // turns the button off under a click.
  const worded = useOp(
    "person.hold.preview",
    { ...what, words: said },
    { enabled: said !== "", placeholderData: keepPreviousData },
  );
  const payments = useOp(
    "subscription.list",
    { filter: { field: "holderPersonId", op: "eq", value: personId }, limit: 20 },
    { enabled: pauses },
  );
  // What a pause can be asked of; the plan's shortest and longest pause are the host's to say.
  const running = (payments.data?.items ?? []).filter(
    (s) => s.state === "active" && !s.cancelAtPeriodEnd && !s.change,
  );
  const shown = preview.data;
  const ours = said ? worded.data?.message : shown?.message;
  const oursReady = said ? !!worded.data && !worded.isPlaceholderData : !preview.isPlaceholderData;
  const day = shown?.until ? holdDay(shown.until, zone) : null;

  /** The words are finished. A message nobody has changed follows them. */
  function onSaid() {
    const next = words.trim();
    if (next === said) return;
    setSaid(next);
    if (message === ours) setMessage(null);
  }

  /** The host's message with the words as they are now, whether or not their box was left. */
  async function currentMessage(typed: string): Promise<string> {
    if (typed === said && oursReady && ours !== undefined) return ours;
    const fresh = await callOp("person.hold.preview", {
      ...what,
      ...(typed ? { words: typed } : {}),
    });
    return fresh.message;
  }

  async function onStart() {
    if (until === "") {
      setMissing(true);
      dateInput.current?.focus();
      return;
    }
    if (!shown || preview.isPlaceholderData) return;
    setRefusal(null);
    setStarting(true);
    try {
      // Enter starts it from the box itself, so what is typed is read here, not when it was left.
      const typed = words.trim();
      const tells = tell && shown.tells.length > 0;
      const changed = message !== null && message !== ours ? message : null;
      const text = tells ? (changed ?? (await currentMessage(typed))) : "";
      const held = await start.mutateAsync({
        personId,
        covers,
        ...(until ? { until } : {}),
        ...(typed ? { words: typed } : {}),
        ...(note?.trim() ? { note: note.trim() } : {}),
        ...(what.cancel && shown.bookings.length
          ? { cancelBookings: shown.bookings.map((b) => b.id) }
          : {}),
        ...(text.trim() ? { message: text.trim() } : {}),
      });
      toast.success(text.trim() ? `${name} is on hold and is being told` : `${name} is on hold`);
      if (pay === "pause" && held.until) await pauseAll(held.until);
      await navigate({ to: "/people/$id", params: { id: personId } });
    } catch (error) {
      setRefusal(errorMessage(error));
      void preview.refetch();
    } finally {
      setStarting(false);
    }
  }

  /** The hold has started: a pause the provider or the plan refuses is said, and undoes nothing. */
  async function pauseAll(end: string) {
    for (const s of running) {
      try {
        await pause.mutateAsync({ id: s.id, until: end, reason: "On hold" });
      } catch (error) {
        toast.error(`${s.planTitle} was not paused. ${errorMessage(error)}`);
      }
    }
  }

  return (
    <Form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void onStart();
      }}
    >
      <div className="grid gap-1">
        <SettingSentence
          before={`${name} can't`}
          value={COVERS[covers]}
          hasAfter={false}
          selectTriggerProps={{
            value: covers,
            onValueChange: (next) => setCovers(next as Covers),
          }}
          selectTriggerChildren={(Object.keys(COVERS) as Covers[]).map((key) => (
            <SelectItem key={key} value={key}>
              {COVERS[key]}
            </SelectItem>
          ))}
        />
        <UntilSentence
          before="until"
          day={until}
          onDayChange={(next) => {
            setUntil(next);
            setMissing(false);
          }}
          first={nextDay(zone)}
          label="The day it ends"
          inputRef={dateInput}
          invalid={missing}
        />
        {missing ? <FieldError>Choose the day it ends</FieldError> : null}
      </div>
      <Field need="optional" className="gap-2">
        <FieldLabel htmlFor="hold-words">{`Why, as ${name} reads it`}</FieldLabel>
        <Input
          id="hold-words"
          maxLength={300}
          value={words}
          onChange={(event) => setWords(event.target.value)}
          onBlur={onSaid}
        />
      </Field>
      {note === null ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start max-md:h-11"
          onClick={() => setNote("")}
        >
          <PlusIcon />
          Private note
        </Button>
      ) : (
        <Field need="optional" className="gap-2">
          <FieldLabel htmlFor="hold-note">
            Private note, for staff who can put people on hold
          </FieldLabel>
          <Textarea
            id="hold-note"
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      )}

      <section aria-labelledby="hold-does" className="grid gap-2">
        <h2 id="hold-does" className="text-sm font-medium">
          What this does
        </h2>
        {preview.isError ? (
          <FieldError>{errorMessage(preview.error)}</FieldError>
        ) : !shown ? (
          <Skeleton className="h-40" aria-busy="true" />
        ) : (
          <div className="divide-y rounded-lg border" {...named("part", "hold-does")}>
            <Row title={`${name} can't ${COVERS[covers]}`}>
              {day ? `From now until ${day}, then it ends by itself` : "From now until you end it"}
            </Row>
            {covers === "door" ? null : (
              <BookingsRow bookings={shown.bookings} cancel={cancel} onCancelChange={setCancel} />
            )}
            {day && running.length ? (
              <div className="px-4 py-2">
                <SettingSentence
                  before="Payments"
                  value={pay === "go" ? "keep going" : `pause until ${day}`}
                  hasAfter={false}
                  selectTriggerProps={{
                    value: pay,
                    onValueChange: (next) => setPay(next === "pause" ? "pause" : "go"),
                  }}
                  selectTriggerChildren={
                    <>
                      <SelectItem value="go">keep going</SelectItem>
                      <SelectItem value="pause">{`pause until ${day}`}</SelectItem>
                    </>
                  }
                />
              </div>
            ) : null}
            <MessageRow
              name={name}
              preview={shown}
              ours={ours ?? shown.message}
              ready={oursReady}
              tell={tell}
              onTellChange={setTell}
              message={message}
              onMessageChange={setMessage}
            />
          </div>
        )}
      </section>

      <div className="grid gap-2">
        {refusal ? <FieldError>{refusal}</FieldError> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline" className="max-md:h-11">
            <Link to="/people/$id" params={{ id: personId }}>
              Not now
            </Link>
          </Button>
          <Button
            type="submit"
            variant="destructive"
            className="max-md:h-11"
            disabled={starting || !shown || preview.isPlaceholderData}
          >
            {`Put ${name} on hold`}
          </Button>
        </div>
      </div>
    </Form>
  );
}

function Row({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid gap-0.5 px-4 py-3">
      <p className="text-sm font-medium">{title}</p>
      {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}

function BookingsRow({
  bookings,
  cancel,
  onCancelChange,
}: {
  bookings: Preview["bookings"];
  cancel: boolean;
  onCancelChange: (cancel: boolean) => void;
}) {
  if (!bookings.length) return <Row title="Nothing they have booked is in that time" />;
  const count = bookings.length === 1 ? "1 booking is" : `${bookings.length} bookings are`;
  return (
    <div className="grid gap-1 px-4 py-2">
      <SettingSentence
        before={count}
        value={cancel ? "cancelled" : "kept"}
        hasAfter={false}
        selectTriggerProps={{
          value: cancel ? "cancel" : "keep",
          onValueChange: (next) => onCancelChange(next === "cancel"),
        }}
        selectTriggerChildren={
          <>
            <SelectItem value="cancel">cancelled</SelectItem>
            <SelectItem value="keep">kept</SelectItem>
          </>
        }
      />
      <ul className="grid gap-0.5 pb-1 text-sm text-muted-foreground">
        {bookings.map((b) => (
          <li key={b.id}>{`${b.title}, ${formatDateTime(b.startsAt, b.zone)}`}</li>
        ))}
      </ul>
    </div>
  );
}

function MessageRow({
  name,
  preview,
  ours,
  ready,
  tell,
  onTellChange,
  message,
  onMessageChange,
}: {
  name: string;
  preview: Preview;
  /** The host's own message, with the words as they were last read. */
  ours: string;
  /** False while a newer one is on its way. */
  ready: boolean;
  tell: boolean;
  onTellChange: (tell: boolean) => void;
  message: string | null;
  onMessageChange: (message: string | null) => void;
}) {
  if (!preview.tells.length) {
    return (
      <Row title="Nobody is told">
        {preview.child
          ? `There is no email address for a parent or guardian of ${name}.`
          : `There is no email address for ${name}.`}
      </Row>
    );
  }
  const who = preview.tells.join(" and ");
  if (!tell) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <p className="text-sm font-medium">{`${who} ${preview.tells.length > 1 ? "are" : "is"} not told`}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-md:h-11"
          onClick={() => onTellChange(true)}
        >
          Tell them
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-2 px-4 py-3">
      <p className="text-sm font-medium" id="hold-message-label">
        {`${who} ${preview.tells.length > 1 ? "get" : "gets"} this email`}
      </p>
      {message === null ? (
        <p className="whitespace-pre-line rounded-md bg-muted px-3 py-2 text-sm">{ours}</p>
      ) : (
        <Textarea
          aria-labelledby="hold-message-label"
          maxLength={2000}
          rows={5}
          value={message}
          onChange={(event) => onMessageChange(event.target.value)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:h-11"
          disabled={message === null && !ready}
          onClick={() => onMessageChange(message === null ? ours : null)}
        >
          {message === null ? "Change" : "Use ours"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-md:h-11"
          onClick={() => onTellChange(false)}
        >
          Don't send it
        </Button>
      </div>
    </div>
  );
}
