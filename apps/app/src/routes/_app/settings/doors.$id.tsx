// Settings → Getting in → Doors → one door (stage 190, ADRs 2500 to 2504): who it opens for, where
// it is and what it leads to, how near a phone must be, and turning it on once someone has checked
// that people can always get out. A set-up page, narrow, with one Save. The drawings have no
// screen for it: it is made of the same parts as Getting in (.kim/mockups/gym/getting-in/index.html,
// screens door-1 to door-3).
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { formatDay } from "@composable-os/sdk/display";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import { usePickedLocations } from "#/components/locations/location-pick";
import { RecordSearch } from "#/components/record-picker";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { DoorState } from "./doors.index.tsx";

export const Route = createFileRoute("/_app/settings/doors/$id")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      // The plans to tick are those of the place the door is at.
      async (client) => {
        const { doors } = await read("door.linked.list", {})(client);
        const door = doors.find((d) => d.id === page.params.id);
        if (door?.who !== "plans") return;
        await read("door.settings.get", { location: door.location.id })(client);
      },
      read("location.list", {}),
    ]),
  component: DoorPage,
});

type Listed = CoreOutput<"door.linked.list">;
type LinkedDoor = Listed["doors"][number];
type Change = CoreInput<"door.linked.update">;
type Named = LinkedDoor["named"][number];

const BACK = { to: "/settings/doors", label: "Doors" } as const;
const FIELDS = ["name", "who", "position", "nearMetres", "tablet", "live"] as const;

type Draft = Pick<LinkedDoor, (typeof FIELDS)[number]> & {
  location: string;
  room: { object: string; id: string } | null;
  named: Named[];
  /** Ticked just now: people can always get out. */
  checked: boolean;
};

const draftOf = (door: LinkedDoor): Draft => ({
  name: door.name,
  who: door.who,
  position: door.position,
  nearMetres: door.nearMetres,
  tablet: door.tablet,
  live: door.live,
  location: door.location.id,
  room: door.room ? { object: door.room.object, id: door.room.id } : null,
  named: door.named,
  checked: false,
});

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const keyOf = (one: { object: string; id: string }) => `${one.object} ${one.id}`;

/** What the draft changes, for the host; null when it changes nothing. */
function changeOf(door: LinkedDoor, draft: Draft): Omit<Change, "id"> | null {
  const was = draftOf(door);
  const change: Record<string, unknown> = {};
  for (const field of FIELDS) {
    if (!same(draft[field], was[field])) change[field] = draft[field];
  }
  if (draft.location !== was.location) change.location = draft.location;
  if (!same(draft.room, was.room)) change.room = draft.room;
  const named = draft.who === "plans" || draft.who === "people" ? draft.named : [];
  if (!same(named.map(keyOf), was.named.map(keyOf))) {
    change.named = named.map(({ object, id }) => ({ object, id }));
  }
  if (draft.checked && draft.live) change.exitChecked = true;
  return Object.keys(change).length ? (change as Omit<Change, "id">) : null;
}

function problemsOf(door: LinkedDoor, draft: Draft) {
  return {
    name: draft.name.trim() ? null : "Name this door.",
    who:
      draft.who === "plans" && !draft.named.length
        ? "Choose at least one plan."
        : draft.who === "people" && !draft.named.length
          ? "Add at least one person."
          : draft.who === "booked" && !draft.room
            ? "Choose what this door leads to."
            : null,
    exit:
      draft.live && !door.exitChecked && !draft.checked
        ? "Check that people can always get out, then tick this."
        : null,
  };
}

function DoorPage() {
  const { isAdmin } = Route.useRouteContext();
  const { id } = Route.useParams();
  const doors = useOp("door.linked.list", {});
  const door = doors.data?.doors.find((d) => d.id === id);
  if (doors.data && door) {
    return <DoorEditor key={door.id} door={door} rooms={doors.data.rooms} isAdmin={isAdmin} />;
  }
  return (
    <PageLayout title="Door" back={BACK}>
      {doors.isError ? (
        <ErrorState
          title="This door could not be loaded"
          error={doors.error}
          onRetry={() => void doors.refetch()}
        />
      ) : doors.data ? (
        <EmptyState title="This door isn't here" description="It may have been taken away." />
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </PageLayout>
  );
}

const NOWHERE = "none";
const metresWords = (n: number) => `${n} metres`;

function DoorEditor({
  door,
  rooms,
  isAdmin,
}: {
  door: LinkedDoor;
  rooms: Listed["rooms"];
  isAdmin: boolean;
}) {
  const save = useOpMutation("door.linked.update", { invalidates: ["door."] });
  // Null: nothing changed on this page, so what the host says is shown.
  const [edited, setEdited] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const draft = edited ?? draftOf(door);
  const edit = (change: Partial<Draft>) => setEdited({ ...draft, ...change });
  const change = edited ? changeOf(door, edited) : null;
  const problems = problemsOf(door, draft);
  const shown = tried ? problems : { name: null, who: null, exit: null };
  const locations = usePickedLocations();
  const disabled = !isAdmin;

  async function onSave() {
    setTried(true);
    if (!change || Object.values(problems).some(Boolean)) return;
    try {
      await save.mutateAsync({ id: door.id, ...change });
      toast.success(
        change.live === true
          ? `${draft.name} is on`
          : change.live === false
            ? `${draft.name} is off`
            : "Saved",
      );
      setEdited(null);
      setTried(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <PageLayout
      title={door.name}
      back={BACK}
      actions={<DoorState door={door} />}
      footer={
        isAdmin ? (
          <SaveBar dirty={change !== null}>
            <Button
              variant="ghost"
              onClick={() => {
                setEdited(null);
                setTried(false);
              }}
              disabled={save.isPending}
            >
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </SaveBar>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {isAdmin ? null : (
          <p className="text-sm text-muted-foreground">Only admins can change these.</p>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Where is it?</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Field className="gap-1.5" need="required" missing="Name this door">
              <FieldLabel htmlFor="linked-door-name">Name</FieldLabel>
              <Input
                id="linked-door-name"
                className="max-md:h-11"
                value={draft.name}
                maxLength={100}
                disabled={disabled}
                autoComplete="off"
                aria-invalid={shown.name !== null}
                onChange={(event) => edit({ name: event.target.value })}
              />
              {shown.name ? <FieldError>{shown.name}</FieldError> : null}
            </Field>
            <div className="flex flex-col gap-1">
              {locations.length ? (
                <SettingSentence
                  before="It is at"
                  hasAfter={false}
                  value={locations.find((l) => l.id === draft.location)?.name ?? door.location.name}
                  selectTriggerProps={{
                    value: draft.location,
                    onValueChange: (location) => edit({ location }),
                    disabled,
                  }}
                  selectTriggerChildren={locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                />
              ) : null}
              {rooms.length ? (
                <SettingSentence
                  before="It leads to"
                  hasAfter={false}
                  value={
                    draft.room
                      ? (rooms.find((r) => r.id === draft.room?.id)?.name ?? "a room")
                      : "the whole place"
                  }
                  selectTriggerProps={{
                    value: draft.room ? keyOf(draft.room) : NOWHERE,
                    onValueChange: (key) => {
                      const room = rooms.find((r) => keyOf(r) === key);
                      edit({ room: room ? { object: room.object, id: room.id } : null });
                    },
                    disabled,
                  }}
                  selectTriggerChildren={
                    <>
                      <SelectItem value={NOWHERE}>the whole place</SelectItem>
                      {rooms.map((r) => (
                        <SelectItem key={keyOf(r)} value={keyOf(r)}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </>
                  }
                />
              ) : null}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Who does it open for?</CardTitle>
            <CardDescription>
              Holds, opening hours, documents to sign and money owed count here too.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <RadioGroup
              value={draft.who}
              onValueChange={(who) => edit({ who: who as Draft["who"], named: [] })}
              disabled={disabled}
              aria-label="Who does it open for?"
              className="grid gap-2 sm:grid-cols-2"
            >
              <OptionCard
                value="anyone"
                kind={draft.who === "anyone" ? "chosen" : "open"}
                title="Everyone who can come in"
                line="A plan, a pass or something booked"
              />
              <OptionCard
                value="plans"
                kind={draft.who === "plans" ? "chosen" : "open"}
                title="Some plans"
                line="Only people on the plans you tick"
              />
              <OptionCard
                value="booked"
                kind={draft.who === "booked" ? "chosen" : "open"}
                title="People who booked it"
                line="For the time they have the room"
              />
              <OptionCard
                value="people"
                kind={draft.who === "people" ? "chosen" : "open"}
                title="People you add"
                line="With or without a plan"
              />
            </RadioGroup>
            {draft.who === "plans" ? (
              <PlanTicks
                location={draft.location}
                value={draft.named}
                disabled={disabled}
                onChange={(named) => edit({ named })}
              />
            ) : draft.who === "people" ? (
              <PeopleAdded
                value={draft.named}
                disabled={disabled}
                onChange={(named) => edit({ named })}
              />
            ) : null}
            {shown.who ? <FieldError>{shown.who}</FieldError> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Opening it</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <WhereItIs
              value={draft.position}
              disabled={disabled}
              onChange={(position) => edit({ position })}
            />
            {draft.position ? (
              <SettingSentence
                before="The app opens it for someone within"
                hasAfter={false}
                value={metresWords(draft.nearMetres)}
                selectTriggerProps={{
                  value: String(draft.nearMetres),
                  onValueChange: (n) => edit({ nearMetres: Number(n) }),
                  disabled,
                }}
                selectTriggerChildren={[
                  ...new Set([50, 100, 200, 500, draft.nearMetres].sort((a, b) => a - b)),
                ].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {metresWords(n)}
                  </SelectItem>
                ))}
              />
            ) : null}
            <SettingSentence
              control="switch"
              before="Holding a code up to the check-in tablet opens it"
              checked={draft.tablet}
              switchProps={{
                checked: draft.tablet,
                onCheckedChange: (tablet) => edit({ tablet }),
                disabled,
              }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Turn it on</CardTitle>
            <CardDescription>
              Your lock lets people out, not the app. Test it from the inside with no key, no phone
              and the power off.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <SettingSentence
              control="switch"
              before="This door opens by itself"
              checked={draft.live}
              switchProps={{
                checked: draft.live,
                onCheckedChange: (live) => edit({ live, ...(live ? {} : { checked: false }) }),
                disabled,
              }}
            />
            {door.exitChecked ? (
              <p className="text-sm text-muted-foreground">
                {door.exitChecked.by ?? "Someone"} checked that people can always get out on{" "}
                {formatDay(door.exitChecked.at, { zone: door.location.timezone })}.
              </p>
            ) : draft.live ? (
              <Field className="gap-1.5">
                <div className="flex min-h-11 items-center gap-2.5">
                  <Checkbox
                    id="linked-door-exit"
                    checked={draft.checked}
                    disabled={disabled}
                    aria-invalid={shown.exit !== null}
                    onCheckedChange={(checked) => edit({ checked: checked === true })}
                  />
                  <FieldLabel htmlFor="linked-door-exit" className="font-normal">
                    I checked it: people can always get out
                  </FieldLabel>
                </div>
                {shown.exit ? <FieldError>{shown.exit}</FieldError> : null}
              </Field>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </PageLayout>
  );
}

/** The plans and passes of the door's location, ticked. */
function PlanTicks({
  location,
  value,
  disabled,
  onChange,
}: {
  location: string;
  value: readonly Named[];
  disabled: boolean;
  onChange: (named: Named[]) => void;
}) {
  const settings = useOp("door.settings.get", { location });
  if (settings.isError) return <FieldError>{errorMessage(settings.error)}</FieldError>;
  if (!settings.data) return <Skeleton className="h-20 w-full" />;
  if (!settings.data.plans.length) {
    return <p className="text-sm text-muted-foreground">You have no plans yet.</p>;
  }
  const ticked = new Set(value.map(keyOf));
  return (
    <ul className="flex flex-col" aria-label="Plans">
      {settings.data.plans.map((plan) => {
        const key = keyOf(plan);
        const one = { object: plan.object, id: plan.id, name: plan.name };
        return (
          <li key={key} className="flex min-h-11 items-center gap-2.5">
            <Checkbox
              id={`door-plan-${plan.id}`}
              checked={ticked.has(key)}
              disabled={disabled}
              onCheckedChange={(on) =>
                onChange(on === true ? [...value, one] : value.filter((n) => keyOf(n) !== key))
              }
            />
            <FieldLabel htmlFor={`door-plan-${plan.id}`} className="font-normal">
              {plan.name}
            </FieldLabel>
          </li>
        );
      })}
    </ul>
  );
}

/** The people staff added, each with a way to take them off. */
function PeopleAdded({
  value,
  disabled,
  onChange,
}: {
  value: readonly Named[];
  disabled: boolean;
  onChange: (named: Named[]) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {value.length ? (
        <ul className="divide-y rounded-md border" aria-label="People this door opens for">
          {value.map((person) => (
            <li key={person.id} className="flex items-center gap-3 py-1 pr-1 pl-4">
              <Link
                to="/people/$id"
                params={{ id: person.id }}
                className="min-w-0 flex-1 text-sm font-medium wrap-break-word hover:underline"
              >
                {person.name}
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="max-md:size-11"
                disabled={disabled}
                aria-label={`Take ${person.name} off this door`}
                onClick={() => onChange(value.filter((n) => n.id !== person.id))}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {disabled ? null : (
        <RecordSearch
          // Drawn again, empty, for the next person.
          key={value.length}
          object="person"
          label="Find someone to add"
          exclude={value.map((n) => n.id)}
          onSelect={(person) =>
            onChange([...value, { object: "person", id: person.id, name: person.title }])
          }
        />
      )}
    </div>
  );
}

/** Where the door is, taken from this device once: the app opens it only for someone near it. */
function WhereItIs({
  value,
  disabled,
  onChange,
}: {
  value: Draft["position"];
  disabled: boolean;
  onChange: (position: Draft["position"]) => void;
}) {
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function here() {
    setProblem(null);
    if (!("geolocation" in navigator)) {
      setProblem("This device can't say where it is. Open this page on your phone, at the door.");
      return;
    }
    setLooking(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLooking(false);
        // Five decimals is about a metre, and more than a phone knows.
        const round = (n: number) => Math.round(n * 1e5) / 1e5;
        onChange({ lat: round(coords.latitude), lng: round(coords.longitude) });
      },
      () => {
        setLooking(false);
        setProblem("Allow this site to see where you are, then try again.");
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  return (
    <div className="flex flex-col gap-2 py-1">
      <p className="text-sm">
        {value
          ? "The app knows where this door is."
          : "To open it from the app, stand at the door with your phone and save where it is."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="max-md:h-11"
          disabled={disabled || looking}
          onClick={here}
        >
          {looking
            ? "Finding where you are…"
            : value
              ? "Save it again from here"
              : "I'm at the door now"}
        </Button>
        {value ? (
          <Button
            variant="ghost"
            className="max-md:h-11"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            Don't open it from the app
          </Button>
        ) : null}
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
