// Who does what, and where (stage 186, ADR 2461): the roles a person can be given, in the
// business's own words, and the locations they work at. Used by Settings → Users and roles, for an
// invite and for an account's row. Drawn in .kim/mockups/gym/coach-pages/, `team-2`.
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { FieldLabel } from "@composable-os/ui/components/field";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import { Switch } from "@composable-os/ui/components/switch";
import { useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

/** A role an account can be given: core's three, and a manager (a member with more granted). */
export type StaffRole = "admin" | "manager" | "member" | "viewer";
export const STAFF_ROLES: readonly StaffRole[] = ["member", "manager", "admin", "viewer"];

type RoleWords = CoreOutput<"user.places">["roles"];
type PackRole = CoreOutput<"user.packRoles">["items"][number];

/** Who is a manager, who works where, and the business's words for each role. */
export function useStaffAccess() {
  const places = useOp("user.places", {});
  const locations = useOp("location.list", {});
  const open = (locations.data?.items ?? []).filter((l) => l.state === "open");
  const worksAt = new Map((places.data?.places ?? []).map((p) => [p.user, p.locations]));
  return {
    ready: Boolean(places.data),
    error: places.error,
    retry: () => void places.refetch(),
    roles: places.data?.roles,
    /** With one location there is nothing to choose, so nothing about locations is shown. */
    locations: open.length > 1 ? open : [],
    roleOf: (user: { id: string; role?: "admin" | "member" | "viewer" }): StaffRole =>
      places.data?.managers.includes(user.id) ? "manager" : (user.role ?? "member"),
    /** The locations an account works at, by name; "Everywhere" for one that has none set. */
    worksAt: (id: string) => worksAt.get(id) ?? [],
    placeNames: (ids: readonly string[]) =>
      ids.length
        ? ids
            .map(
              (id) => locations.data?.items.find((l) => l.id === id)?.name ?? "A closed location",
            )
            .join(", ")
        : "Everywhere",
  };
}

/** A pack's role as a choice's value, beside core's roles. */
export const packChoice = (name: string) => `pack:${name}`;
export const packOfChoice = (choice: string) =>
  choice.startsWith("pack:") ? choice.slice("pack:".length) : null;

/** One role of all there are, each a card with a line on what it may do. */
export function RoleChoice({
  value,
  onChange,
  roles,
  packRoles,
}: {
  value: string;
  onChange: (next: string) => void;
  roles: RoleWords;
  packRoles: readonly PackRole[];
}) {
  const label = useId();
  const choices = [
    ...packRoles.map((r) => ({
      value: packChoice(r.name),
      title: r.label,
      line: r.line ?? r.description,
    })),
    ...STAFF_ROLES.map((r) => ({
      value: r as string,
      title: roles[r].label,
      line: roles[r].description,
    })),
  ];
  // All of what a pack's role may do, once it is the one picked and its card gives the short line.
  const picked = packRoles.find((r) => packChoice(r.name) === value);
  return (
    <div className="grid gap-1.5">
      <span id={label} className="text-sm font-medium">
        Role
      </span>
      <RadioGroup
        value={value}
        onValueChange={onChange}
        aria-labelledby={label}
        className="grid gap-2 sm:grid-cols-2"
      >
        {choices.map((c) => (
          <OptionCard
            key={c.value}
            value={c.value}
            title={c.title}
            line={c.line}
            kind={value === c.value ? "chosen" : "open"}
          />
        ))}
      </RadioGroup>
      {picked?.line ? <p className="text-xs text-muted-foreground">{picked.description}</p> : null}
    </div>
  );
}

/** A switch for each open location. None on is everywhere. */
export function WorksAtSwitches({
  locations,
  value,
  onChange,
}: {
  locations: readonly { id: string; name: string }[];
  value: readonly string[];
  onChange: (next: string[]) => void;
}) {
  const id = useId();
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Works at</legend>
      <div className="divide-y rounded-md border">
        {locations.map((l) => (
          <div key={l.id} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2">
            <FieldLabel htmlFor={`${id}-${l.id}`} className="flex-1 font-normal">
              {l.name}
            </FieldLabel>
            <Switch
              id={`${id}-${l.id}`}
              checked={value.includes(l.id)}
              onCheckedChange={(on) =>
                onChange(on ? [...value, l.id] : value.filter((v) => v !== l.id))
              }
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        They can only change what happens at these. With none on, they work everywhere.
      </p>
    </fieldset>
  );
}

/** Where one account works, changed in a dialog and saved whole. */
export function WorksAtDialog({
  user,
  name,
  locations,
  current,
  onClose,
}: {
  user: string;
  name: string;
  locations: readonly { id: string; name: string }[];
  current: readonly string[];
  onClose: () => void;
}) {
  const save = useOpMutation("user.setLocations", { invalidates: ["user.places"] });
  const [value, setValue] = useState<string[]>([...current]);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Where {name} works</DialogTitle>
          <DialogDescription>They still see every location.</DialogDescription>
        </DialogHeader>
        <WorksAtSwitches locations={locations} value={value} onChange={setValue} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({ id: user, locations: value });
                toast.success(`Saved where ${name} works`);
                onClose();
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
