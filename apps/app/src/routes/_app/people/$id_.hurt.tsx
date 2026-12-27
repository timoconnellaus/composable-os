// Somebody was hurt or fell ill here (stage 177): stop their bookings and the door, or only some
// things, until a doctor's letter or their own words are read, or for a number of days. A page of
// its own, as putting someone on hold is, for someone with people:hold. No drawing exists for it:
// it is made of the parts of .kim/mockups/gym/on-hold/put-on-hold.html.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { firstNameOf } from "#/components/health/health-access";
import { HealthThings, type Thing, type ThingChoice } from "#/components/health/health-things";
import { PageLayout } from "#/components/layout/page-layout";
import { useHoldAccess } from "#/components/people/hold-access";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/people/$id_/hurt")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      read("person.get", { id: page.params.id }),
      page.context.navPermissions.includes("people:hold") && read("health.hurt.choices", {}),
    ]),
  component: HurtPage,
});

type Wants = "letter" | "words" | "days";

const UNTIL: Record<Wants, string> = {
  letter: "we've read a doctor's letter",
  words: "they tell us they're better",
  days: "some days have passed",
};
export const DAYS_OFF = [3, 7, 14, 21, 28, 42];

function HurtPage() {
  const { id } = Route.useParams();
  const { holds } = useHoldAccess();
  const person = useOp("person.get", { id });
  const choices = useOp("health.hurt.choices", {}, { enabled: holds });
  const back = {
    to: "/people/$id",
    params: { id },
    label: person.data?.displayName ?? "Back",
  } as const;
  const title = "They got hurt here";
  if (!holds) {
    return (
      <PageLayout title={title} back={back}>
        <EmptyState
          title="You can't stop someone's bookings"
          description="An admin can let you, in Settings, Users."
        />
      </PageLayout>
    );
  }
  const failed = person.error ?? choices.error;
  if (failed) {
    return (
      <PageLayout title={title} back={back}>
        <ErrorState
          title="This could not be loaded"
          error={failed}
          onRetry={() => {
            void person.refetch();
            void choices.refetch();
          }}
        />
      </PageLayout>
    );
  }
  if (!person.data || !choices.data) {
    return (
      <PageLayout title={title} back={back}>
        <Skeleton className="h-64" aria-busy="true" />
      </PageLayout>
    );
  }
  if (!choices.data.on) {
    return (
      <PageLayout title={title} back={back}>
        <EmptyState
          title="Health holds are off"
          description="An admin turns them on in Settings, Health and waivers. Until then you can put them on hold."
        />
      </PageLayout>
    );
  }
  const name = person.data.givenName || firstNameOf(person.data.displayName);
  return (
    <PageLayout title={`${name} got hurt here`} back={back}>
      <HurtForm personId={id} name={name} choices={choices.data.choices} />
    </PageLayout>
  );
}

function HurtForm({
  personId,
  name,
  choices,
}: {
  personId: string;
  name: string;
  choices: ThingChoice[];
}) {
  const navigate = useNavigate();
  const start = useOpMutation("health.hurt.start", {
    invalidates: ["health.", "person.", "extension."],
  });
  const [wants, setWants] = useState<Wants>("letter");
  const [days, setDays] = useState(14);
  const [only, setOnly] = useState<Thing[]>([]);
  const [note, setNote] = useState("");
  const [tell, setTell] = useState(true);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function onStart() {
    setRefusal(null);
    try {
      const { told } = await start.mutateAsync({
        personId,
        wants,
        ...(wants === "days" ? { days } : {}),
        only,
        ...(note.trim() ? { note: note.trim() } : {}),
        tell,
      });
      toast.success(
        told.length
          ? `Saved. ${told.join(" and ")} will get an email`
          : "Saved. Nobody was emailed",
      );
      await navigate({ to: "/people/$id", params: { id: personId } });
    } catch (error) {
      setRefusal(errorMessage(error));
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
          before={`${name} can't train until`}
          value={UNTIL[wants]}
          hasAfter={false}
          selectTriggerProps={{
            value: wants,
            onValueChange: (next) => setWants(next as Wants),
          }}
          selectTriggerChildren={(Object.keys(UNTIL) as Wants[]).map((key) => (
            <SelectItem key={key} value={key}>
              {UNTIL[key]}
            </SelectItem>
          ))}
        />
        {wants === "days" ? (
          <SettingSentence
            before="They have"
            after="off, then it ends by itself"
            value={`${days} days`}
            selectTriggerProps={{
              value: String(days),
              onValueChange: (next) => setDays(Number(next)),
            }}
            selectTriggerChildren={DAYS_OFF.map((n) => (
              <SelectItem key={n} value={String(n)}>{`${n} days`}</SelectItem>
            ))}
          />
        ) : null}
        <HealthThings
          before="This stops"
          label={`What ${name} can't book`}
          choices={choices}
          value={only}
          onChange={setOnly}
        />
        <p className="text-[13px] text-muted-foreground">
          What they have already booked stays.{" "}
          <Link to="/people/$id/hold" params={{ id: personId }} className="underline">
            Put them on hold
          </Link>{" "}
          to cancel it.
        </p>
      </div>
      <Field need="optional" className="gap-2">
        <FieldLabel htmlFor="hurt-note">What happened</FieldLabel>
        <Textarea
          id="hurt-note"
          maxLength={2000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          aria-describedby="hurt-note-help"
        />
        <p id="hurt-note-help" className="text-[13px] text-muted-foreground">
          {`Only staff who read health answers see this. ${name} doesn't.`}
        </p>
      </Field>
      <SettingSentence
        control="switch"
        before={`Email ${name} that there's something to do`}
        hasSays
        says="It says nothing about what happened. A parent or guardian gets a child's."
        switchProps={{ checked: tell, onCheckedChange: setTell }}
      />
      {refusal ? <FieldError>{refusal}</FieldError> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="outline" className="max-md:h-11">
          <Link to="/people/$id" params={{ id: personId }}>
            Not now
          </Link>
        </Button>
        <Button type="submit" className="max-md:h-11" disabled={start.isPending}>
          {start.isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </Form>
  );
}
