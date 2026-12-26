// A Person's family links (stage 31a step 6, ADR 0540): the guardians who may book for them and
// the dependants (children) they may book for. Staff with people:link add a link and end one, a
// person only: the host refuses anyone else, and says so here. Someone who is 18 or over is asked
// first, and staff say that they agreed (stage 163, ADR 2234). What a parent asked for, who signed
// and birthdays too old for a plan are here too (family-checks.tsx). With no one linked the card is not
// there (COS-16): "Family" on the Add line under Details opens it with its add form.
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { PlusIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { FamilyChecks, familyCount } from "#/components/record/family-checks";
import { RecordPicker } from "#/components/record-picker";
import { OperationCallError } from "#/lib/operations";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { RecordLink } from "./timeline.tsx";

type Link = CoreOutput<"person.link.list">["items"][number];

const ruleOf = (error: OperationCallError) =>
  (error.details as { rule?: unknown } | undefined)?.rule;

export function FamilyCard({
  personId,
  personName,
  readOnly = false,
  adding,
  onAddingChange: setAdding,
}: {
  personId: string;
  personName: string;
  readOnly?: boolean;
  /** Its add form is open (the page owns it: the Add line opens it). */
  adding: boolean;
  onAddingChange: (adding: boolean) => void;
}) {
  const links = useOp("person.link.list", { personId });
  const family = useOp("family.get", { personId });
  const add = useOpMutation("person.link.add", { invalidates: ["person.link."] });
  const end = useOpMutation("person.link.end", { invalidates: ["person.link."] });
  const [role, setRole] = useState<"guardian" | "dependant">("dependant");
  const [other, setOther] = useState<{ id: string; name: string } | null>(null);
  // The host said the "child" is 18 or over: they must have agreed.
  const [grown, setGrown] = useState<{ agreed: boolean } | null>(null);

  const guardians = (links.data?.items ?? []).filter((l) => l.dependant.id === personId);
  const dependants = (links.data?.items ?? []).filter((l) => l.guardian.id === personId);

  async function save() {
    if (!other) return;
    try {
      const made = await add.mutateAsync({
        ...(role === "dependant"
          ? { guardianId: personId, dependantId: other.id }
          : { guardianId: other.id, dependantId: personId }),
        ...(grown?.agreed ? { grownAgreed: true } : {}),
      });
      // The child's record shares an address with the parent or an account: say so (ADR 0540).
      if (made.warning) toast.warning(made.warning);
      toast.success(
        role === "dependant"
          ? `${personName} can now book for ${other.name}`
          : `${other.name} can now book for ${personName}`,
      );
      setAdding(false);
      setOther(null);
      setGrown(null);
    } catch (error) {
      if (error instanceof OperationCallError && ruleOf(error) === "grown_agrees") {
        setGrown({ agreed: false });
        return;
      }
      toast.error(errorMessage(error));
    }
  }

  async function stop(link: Link) {
    try {
      const done = await end.mutateAsync({ id: link.id });
      // What they made for the child stays: say so, so staff can cancel any that should not.
      const stays = done.stays.map((s) => `${s.count} ${s.label.toLowerCase()}`).join(", ");
      toast.success(
        `${link.guardian.name ?? "The guardian"} can no longer book for ${link.dependant.name ?? "them"}`,
        stays ? { description: `What they made for them stays: ${stays}.` } : undefined,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  // Nothing to say while loading or with no one linked, unless adding one (COS-16).
  const empty = guardians.length + dependants.length === 0;
  const checks = familyCount(family.data);
  if (links.isPending || (!links.error && empty && !checks && !adding)) return null;

  const row = (link: Link, shown: Link["guardian"], label: string) => (
    <li key={link.id} className="flex flex-wrap items-center gap-2 text-sm">
      <UsersIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
        <RecordLink object="person" id={shown.id}>
          {shown.name ?? shown.id}
        </RecordLink>
        <Badge variant="secondary">{label}</Badge>
      </span>
      {!readOnly && (
        <Button
          variant="ghost"
          size="xs"
          disabled={end.isPending}
          aria-label={`End the link with ${shown.name ?? "them"}`}
          onClick={() => stop(link)}
        >
          End
        </Button>
      )}
      {link.warning && <FieldError className="basis-full text-xs">{link.warning}</FieldError>}
    </li>
  );

  return (
    <Card className="gap-3 py-4" data-testid="family-card">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Family</CardTitle>
        {!readOnly && !adding && (
          <CardAction>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Add a family link"
              onClick={() => setAdding(true)}
            >
              <PlusIcon />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-2 px-4">
        {links.error ? (
          <FieldError>{errorMessage(links.error)}</FieldError>
        ) : empty && checks ? null : empty ? (
          <p className="text-sm text-muted-foreground">
            A linked parent books classes for their child.
          </p>
        ) : (
          <ul className="grid gap-1">
            {guardians.map((l) => row(l, l.guardian, "Parent or guardian"))}
            {dependants.map((l) => row(l, l.dependant, "Child"))}
          </ul>
        )}
        <FamilyChecks personId={personId} personName={personName} readOnly={readOnly} />
        {adding && (
          <Form
            className="grid gap-2 rounded-md border p-2 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Field className="grid gap-1">
              <FieldLabel htmlFor="family-role">
                <span className="text-muted-foreground">{personName} is</span>
              </FieldLabel>
              <Select
                value={role}
                onValueChange={(value) => {
                  setRole(value as "guardian" | "dependant");
                  setGrown(null);
                }}
              >
                <SelectTrigger id="family-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dependant">the parent or guardian of</SelectItem>
                  <SelectItem value="guardian">the child of</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field need="required" missing="Choose a person" empty={!other}>
              <RecordPicker
                object="person"
                value={other}
                onChange={(next) => {
                  setOther(next);
                  setGrown(null);
                }}
                exclude={[personId]}
                placeholder="Choose a person"
                label="Family member"
              />
            </Field>
            {grown && other ? (
              <Field
                need="required"
                missing="Ask them first"
                empty={!grown.agreed}
                orientation="horizontal"
                className="min-h-11 items-center"
              >
                <Checkbox
                  id="family-grown"
                  checked={grown.agreed}
                  onCheckedChange={(on) => setGrown({ agreed: on === true })}
                />
                <FieldLabel htmlFor="family-grown" className="font-normal">
                  {role === "dependant"
                    ? `${other.name} is 18 or over and said yes to this`
                    : `${personName} is 18 or over and said yes to this`}
                </FieldLabel>
              </Field>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={add.isPending}>
                Link
              </Button>
            </div>
          </Form>
        )}
      </CardContent>
    </Card>
  );
}
