// Parties (stage 89 step 5, ADR 1141): people and organisations on a record, each in a role its
// object declares. `RecordParties` is a record page's People section (party.list, party.add,
// party.remove, each with the object's own permissions: a person who cannot change the record is
// refused by the host, and told so here); `PartiesOn` is a person's or an organisation's "On these
// records", every record they are on across objects and as what.
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { Link } from "@tanstack/react-router";
import { Building2Icon, PlusIcon, UserIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { RecordPicker } from "#/components/record-picker";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useExtensionObjects } from "#/lib/schema";
import { RecordLink } from "./timeline.tsx";

type Party = CoreOutput<"party.list">["items"][number];
type Who = "person" | "organisation";

const WhoIcon = ({ who }: { who: Who }) =>
  who === "person" ? (
    <UserIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
  ) : (
    <Building2Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
  );

/** A record's People: its parties, added and taken off here. */
export function RecordParties({
  object,
  id,
  roles,
}: {
  object: string;
  id: string;
  roles: readonly { value: string; label: string }[];
}) {
  const parties = useOp("party.list", { object, id });
  const add = useOpMutation("party.add", { invalidates: ["party."] });
  const remove = useOpMutation("party.remove", { invalidates: ["party."] });
  const [adding, setAdding] = useState(false);
  const [who, setWho] = useState<Who>("person");
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const [role, setRole] = useState("");
  const [note, setNote] = useState("");
  const items = parties.data?.items ?? [];

  function reset() {
    setAdding(false);
    setPicked(null);
    setRole("");
    setNote("");
  }

  async function save() {
    if (!picked || !role) return;
    try {
      const made = await add.mutateAsync({
        object,
        id,
        who: { object: who, id: picked.id },
        role,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success(
        made.created
          ? `${picked.name} is on it as ${made.roleLabel.toLowerCase()}`
          : `${picked.name} was already on it as ${made.roleLabel.toLowerCase()}`,
      );
      reset();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function takeOff(party: Party) {
    try {
      await remove.mutateAsync({ object, id, partyId: party.id });
      toast.success(`${party.who.name ?? "They"} taken off`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="grid gap-2" data-testid="record-parties">
      {parties.isPending ? (
        <Skeleton className="h-8" />
      ) : parties.error ? (
        <FieldError>{errorMessage(parties.error)}</FieldError>
      ) : items.length === 0 && !adding ? (
        <p className="text-sm text-muted-foreground">
          No one yet. Add the people and organisations on it, each as what they are:{" "}
          {roles.map((r) => r.label.toLowerCase()).join(", ")}.
        </p>
      ) : (
        <ul className="grid gap-1">
          {items.map((party) => (
            <li
              key={party.id}
              className="flex flex-wrap items-center gap-2 text-sm"
              data-testid="record-party"
            >
              <WhoIcon who={party.who.object} />
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate">
                  <RecordLink object={party.who.object} id={party.who.id}>
                    {party.who.name ?? party.who.id}
                  </RecordLink>
                </span>
                <Badge variant="secondary">{party.roleLabel}</Badge>
              </span>
              <Button
                variant="ghost"
                size="xs"
                disabled={remove.isPending}
                aria-label={`Take ${party.who.name ?? "them"} off as ${party.roleLabel.toLowerCase()}`}
                onClick={() => takeOff(party)}
              >
                Take off
              </Button>
              {party.note && (
                <p className="basis-full pl-6 text-xs text-muted-foreground">{party.note}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="grid gap-2 rounded-md border p-2 text-sm" data-testid="party-add">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={who}
            onValueChange={(value) => {
              if (value !== "person" && value !== "organisation") return;
              setWho(value);
              setPicked(null);
            }}
            aria-label="A person or an organisation"
          >
            <ToggleGroupItem value="person">Person</ToggleGroupItem>
            <ToggleGroupItem value="organisation">Organisation</ToggleGroupItem>
          </ToggleGroup>
          <Field className="grid gap-1">
            <FieldLabel htmlFor="party-who">
              <span className="text-muted-foreground">
                {who === "person" ? "Person" : "Organisation"}
              </span>
            </FieldLabel>
            <RecordPicker
              id="party-who"
              object={who}
              value={picked}
              onChange={setPicked}
              placeholder={who === "person" ? "Choose a person" : "Choose an organisation"}
              label={who === "person" ? "Person" : "Organisation"}
            />
          </Field>
          <Field className="grid gap-1">
            <FieldLabel htmlFor="party-role">
              <span className="text-muted-foreground">As</span>
            </FieldLabel>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="party-role" className="w-full" data-testid="party-role">
                <SelectValue placeholder="Choose a role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field className="grid gap-1">
            <FieldLabel htmlFor="party-note">
              <span className="text-muted-foreground">Note (optional)</span>
            </FieldLabel>
            <Input
              id="party-note"
              value={note}
              maxLength={500}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={reset}>
              Cancel
            </Button>
            <Button size="sm" disabled={!picked || !role || add.isPending} onClick={save}>
              Add
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <PlusIcon />
            Add someone
          </Button>
        </div>
      )}
    </div>
  );
}

/** Every record a person or an organisation is on, across objects, and as what. */
export function PartiesOn({ who, id }: { who: Who; id: string }) {
  const parties = useOp("party.list", { object: who, id });
  const objects = useExtensionObjects();
  const items = parties.data?.items ?? [];
  const labelOf = (name: string) => objects.find((o) => o.name === name)?.label ?? null;
  if (parties.isPending) return <Skeleton className="h-8" />;
  if (parties.error) return <FieldError>{errorMessage(parties.error)}</FieldError>;
  if (!items.length) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="parties-on">
        Not on any record yet.
      </p>
    );
  }
  return (
    <ul className="grid gap-1" data-testid="parties-on">
      {items.map((party) => (
        <li key={party.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="truncate">
            <Link
              to="/x/$object/$id"
              params={{ object: party.object, id: party.recordId }}
              className="underline-offset-2 hover:underline"
            >
              {party.recordTitle ?? party.recordId}
            </Link>
          </span>
          {labelOf(party.object) && (
            <span className="text-xs text-muted-foreground">{labelOf(party.object)}</span>
          )}
          <Badge variant="secondary">{party.roleLabel}</Badge>
        </li>
      ))}
      {parties.data?.more && (
        <li className="text-xs text-muted-foreground">And more: the newest are shown.</li>
      )}
    </ul>
  );
}
