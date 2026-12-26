// The doors that open by themselves (stage 190, ADRs 2500 to 2504), where staff work: opening one
// for whoever is at it, since when one has not been reached, an entry more than one person came in
// on (Who's in now), and a person's cards, fobs and code (their page). A card's number is typed or
// read once, here, and never shown again. The drawings have no screen for these: they are made of
// the same parts as .kim/mockups/gym/getting-in/index.html, screen door-5.
import type { CoreOutput } from "@composable-os/core";
import { formatClock, formatDay, formatMinor } from "@composable-os/sdk/display";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

type LinkedDoor = CoreOutput<"door.linked.list">["doors"][number];

/** The doors at a location that people get in by; empty where they get in another way. */
export function useOpenDoors(at: { location?: string }): LinkedDoor[] {
  const doors = useOp("door.linked.list", at, { refetchInterval: 30_000 });
  return (doors.data?.doors ?? []).filter((d) => d.opens);
}

/** Opening a door from here, and since when one has not been reached. */
export function DoorsCard({ at }: { at: { location?: string } }) {
  const doors = useOpenDoors(at);
  const open = useOpMutation("door.open", { invalidates: ["door.linked."] });
  if (!doors.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Doors</CardTitle>
        <CardDescription>Opening one from here is kept with your name.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ul className="divide-y" aria-label="Doors">
          {doors.map((door) => (
            <li key={door.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-medium wrap-break-word">{door.name}</p>
                {door.unreachedSince ? (
                  <p className="text-sm text-warning-foreground">
                    Door not reached since{" "}
                    {formatClock(door.unreachedSince, door.location.timezone)}. It still opens for
                    everyone it knew of then.
                  </p>
                ) : null}
              </div>
              <Button
                variant="outline"
                className="max-md:h-11"
                disabled={open.isPending || door.unreachedSince !== null}
                aria-label={`Open ${door.name}`}
                onClick={() =>
                  open.mutate(
                    { id: door.id },
                    {
                      onSuccess: () => toast.success(`${door.name} is open`),
                      onError: (error) => toast.error(errorMessage(error)),
                    },
                  )
                }
              >
                Open the door
              </Button>
            </li>
          ))}
        </ul>
        <SeveralCameIn doors={doors} />
      </CardContent>
    </Card>
  );
}

/** Entries where the door counted more than one person, until someone has looked. */
function SeveralCameIn({ doors }: { doors: readonly LinkedDoor[] }) {
  const events = useOp("door.linked.events", { several: true }, { refetchInterval: 30_000 });
  const looked = useOpMutation("door.linked.looked", { invalidates: ["door.linked.", "today."] });
  const items = (events.data?.items ?? []).filter((e) => doors.some((d) => d.id === e.door.id));
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">More than one person came in</h3>
      <ul className="divide-y" aria-label="More than one person came in">
        {items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm">
                {e.people} people{" "}
                {e.person ? (
                  <>
                    with{" "}
                    <Link
                      to="/people/$id"
                      params={{ id: e.person.id }}
                      className="font-medium wrap-break-word hover:underline"
                    >
                      {e.person.name}
                    </Link>
                  </>
                ) : (
                  "on one entry"
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {e.door.name}, {formatDay(e.at, { zone: e.door.timezone })},{" "}
                {formatClock(e.at, e.door.timezone)}
              </p>
            </div>
            <Button
              variant="ghost"
              className="max-md:h-11"
              disabled={looked.isPending}
              onClick={() =>
                looked.mutate(
                  { id: e.id },
                  { onError: (error) => toast.error(errorMessage(error)) },
                )
              }
            >
              I looked at it
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Key = CoreOutput<"door.key.list">["items"][number];

const STOPPED_WORDS: Record<NonNullable<Key["stoppedWhy"]>, string> = {
  lost: "Lost",
  returned: "Handed back",
  replaced: "Replaced",
  stopped: "Stopped",
};
const nameOf = (key: Key) => (key.kind === "code" ? "Their own code" : `Card ${key.label}`);

/** A person's cards, fobs and code; nothing where neither opens a door. */
export function PersonKeys({ personId, name }: { personId: string; name: string }) {
  const keys = useOp("door.key.list", { personId });
  const [giving, setGiving] = useState(false);
  if (keys.isError) return <FieldError>{errorMessage(keys.error)}</FieldError>;
  if (!keys.data) return null;
  const { cards, codes, price, manages } = keys.data;
  const items = keys.data.items.filter((k) => !k.stoppedAt || k.kind === "card");
  if (!cards && !codes && !items.length) return null;
  const live = items.filter((k) => k.kind === "card" && !k.stoppedAt);
  return (
    <section className="grid gap-3" aria-label="Cards and fobs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Cards and fobs</h3>
        {cards && manages && !giving ? (
          <Button
            variant="outline"
            size="sm"
            className="max-md:h-11"
            onClick={() => setGiving(true)}
          >
            Give a card or fob
          </Button>
        ) : null}
      </div>
      {giving ? (
        <GiveCard
          personId={personId}
          name={name}
          price={price}
          live={live}
          onDone={() => setGiving(false)}
        />
      ) : null}
      {items.length ? (
        <ul className="divide-y rounded-md border" aria-label={`${name}'s cards and fobs`}>
          {items.map((key) => (
            <KeyRow key={key.id} item={key} manages={manages} />
          ))}
        </ul>
      ) : giving ? null : (
        <p className="text-sm text-muted-foreground">
          {cards ? "None yet." : `${name} gets a code in the app.`}
        </p>
      )}
    </section>
  );
}

function KeyRow({ item, manages }: { item: Key; manages: boolean }) {
  const stop = useOpMutation("door.key.stop", { invalidates: ["door."] });
  async function stopped(why: "lost" | "returned" | "stopped") {
    try {
      const { reached } = await stop.mutateAsync({ id: item.id, why });
      const said = `${nameOf(item)} stopped`;
      if (reached) toast.success(said);
      // Told as it is: until the door hears of it, whoever holds the card gets in.
      else
        toast.warning(`${said}, but a door can't be reached. It takes the card until it can be.`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium">{nameOf(item)}</p>
        <p className="text-sm text-muted-foreground">
          {item.stoppedAt
            ? `Stopped on ${formatDay(item.stoppedAt)}`
            : `Since ${formatDay(item.givenAt)}${item.givenBy ? `, from ${item.givenBy}` : ""}`}
        </p>
      </div>
      {item.stoppedWhy ? (
        <Badge variant="outline">{STOPPED_WORDS[item.stoppedWhy]}</Badge>
      ) : manages ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="max-md:h-11"
              disabled={stop.isPending}
              aria-label={`Stop ${nameOf(item).toLowerCase()}`}
            >
              Stop
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {item.kind === "card" ? (
              <>
                <DropdownMenuItem onSelect={() => void stopped("lost")}>It's lost</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void stopped("returned")}>
                  They handed it back
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuItem onSelect={() => void stopped("stopped")}>
              {item.kind === "card" ? "Another reason" : "Stop their code"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}

function GiveCard({
  personId,
  name,
  price,
  live,
  onDone,
}: {
  personId: string;
  name: string;
  price: CoreOutput<"door.key.list">["price"];
  live: readonly Key[];
  onDone: () => void;
}) {
  const give = useOpMutation("door.key.give", { invalidates: ["door.", "charge.", "owing."] });
  const [number, setNumber] = useState("");
  const [stops, setStops] = useState<string[]>([]);
  const [charge, setCharge] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const costs = price && price.amount > 0 ? formatMinor(price.amount, price.currency) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!number.trim()) {
      setProblem("Type or scan the number on the card or fob.");
      return;
    }
    setProblem(null);
    try {
      const given = await give.mutateAsync({
        personId,
        number: number.trim(),
        stops,
        charge: charge && costs !== null,
      });
      toast.success(
        given.charged && price
          ? `Card ${given.label} is ${name}'s. ${formatMinor(given.charged, price.currency)} goes on their next payment.`
          : `Card ${given.label} is ${name}'s`,
      );
      onDone();
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  return (
    <Form className="grid gap-3 rounded-md border p-4" onSubmit={(event) => void submit(event)}>
      <Field className="gap-1.5" need="required" missing="Type or scan the number">
        <FieldLabel htmlFor={`${id}-number`}>Number on the card or fob</FieldLabel>
        <Input
          id={`${id}-number`}
          className="max-w-64 max-md:h-11"
          value={number}
          maxLength={100}
          autoComplete="off"
          autoFocus
          spellCheck={false}
          aria-invalid={problem !== null}
          onChange={(event) => setNumber(event.target.value)}
        />
      </Field>
      {live.map((key) => (
        <Tick
          key={key.id}
          id={`${id}-${key.id}`}
          label={`Stop ${nameOf(key).toLowerCase()}`}
          checked={stops.includes(key.id)}
          onChange={(on) =>
            setStops(on ? [...stops, key.id] : stops.filter((other) => other !== key.id))
          }
        />
      ))}
      {costs ? (
        <Tick
          id={`${id}-charge`}
          label={`Add ${costs} to their next payment`}
          checked={charge}
          onChange={setCharge}
        />
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={give.isPending}>
          {give.isPending ? "Giving it…" : "Give it"}
        </Button>
        <Button type="button" variant="ghost" className="max-md:h-11" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}

function Tick({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex min-h-9 items-center gap-2.5 max-md:min-h-11">
      <Checkbox id={id} checked={checked} onCheckedChange={(on) => onChange(on === true)} />
      <FieldLabel htmlFor={id} className="font-normal">
        {label}
      </FieldLabel>
    </div>
  );
}
