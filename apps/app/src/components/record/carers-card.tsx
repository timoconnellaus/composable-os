// Who looks after a Person (stage 56, ADR 0831): the staff accounts, a client's coaches, that read
// the Person's notes kept to their coaches. Chosen here, never worked out from bookings. Staff with
// people:link set it and end it, a person only, and nobody sets themselves: the host refuses
// anyone else, and says so here. Ending it takes effect on the next read. With no one set the card
// is not there (COS-16): "Looks after" on the Add line under Details opens it with its add form.
import { say } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { PlusIcon, UserRoundCheckIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useUsers } from "#/lib/users-adapter";

type Carer = CoreOutput<"carer.list">["items"][number];

export function CarersCard({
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
  const carers = useOp("carer.list", { personId });
  const end = useOpMutation("carer.end");
  const items = carers.data?.items ?? [];

  async function stop(carer: Carer) {
    try {
      await end.mutateAsync({ id: carer.id });
      toast.success(`${carer.user.name ?? "They"} no longer look after ${personName}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  // Nothing to say while loading or with no one set, unless adding one (COS-16).
  if (carers.isPending || (!carers.error && items.length === 0 && !adding)) return null;

  return (
    <Card className="gap-3 py-4" data-testid="carers-card">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Looks after</CardTitle>
        {!readOnly && !adding && (
          <CardAction>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Add someone who looks after them"
              onClick={() => setAdding(true)}
            >
              <PlusIcon />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-2 px-4">
        {carers.error ? (
          <FieldError>{errorMessage(carers.error)}</FieldError>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {say("Who looks after {name} reads the notes kept to their {term:staffmembers}.", {
              name: personName,
            })}
          </p>
        ) : (
          <ul className="grid gap-1">
            {items.map((carer) => (
              <li key={carer.id} className="flex items-center gap-2 text-sm">
                <UserRoundCheckIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{carer.user.name ?? carer.user.id}</span>
                {!readOnly && (
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={end.isPending}
                    aria-label={`${carer.user.name ?? "They"} no longer look after them`}
                    onClick={() => stop(carer)}
                  >
                    End
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {adding && (
          <AddCarer
            personId={personId}
            personName={personName}
            taken={items.map((c) => c.user.id)}
            onDone={() => setAdding(false)}
          />
        )}
      </CardContent>
    </Card>
  );
}

/** Choosing a staff account to look after them; asks for the accounts only once open. */
function AddCarer({
  personId,
  personName,
  taken,
  onDone,
}: {
  personId: string;
  personName: string;
  taken: string[];
  onDone: () => void;
}) {
  const set = useOpMutation("carer.set");
  const users = useUsers();
  const [userId, setUserId] = useState("");
  const choices = users.filter((u) => !taken.includes(u.id));

  async function save() {
    if (!userId) return;
    try {
      const made = await set.mutateAsync({ personId, userId });
      toast.success(`${made.user.name ?? "They"} now look after ${personName}`);
      onDone();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Form
      className="grid gap-2 rounded-md border p-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field className="grid gap-1" need="required" missing="Choose a staff account">
        <FieldLabel htmlFor="carer-user">
          <span className="text-muted-foreground">Staff account</span>
        </FieldLabel>
        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger id="carer-user" className="w-full" data-testid="carer-user">
            <SelectValue placeholder="Choose someone" />
          </SelectTrigger>
          <SelectContent>
            {choices.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={set.isPending}>
          Add
        </Button>
      </div>
    </Form>
  );
}
