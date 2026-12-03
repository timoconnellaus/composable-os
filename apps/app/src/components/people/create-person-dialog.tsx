// "New person" dialog (`c` on People, or from the command palette). Creates via person.create
// and opens the new record. As fields are filled it shows possible duplicates (duplicate.check);
// nothing blocks but a taken email, so the button then reads "Create anyway".
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOpMutation } from "#/lib/query";
import { DuplicateWarnings, useDuplicateCheck } from "../duplicates/duplicate-warnings.tsx";

export interface CreatePersonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A name to start with (searched for and not found): its first word, then the rest. */
  name?: string;
}

/** A typed name as given and family names: an email-looking one is the email instead. */
export function draftFromName(name: string | undefined) {
  const text = (name ?? "").trim();
  if (text.includes("@")) return { givenName: "", familyName: "", email: text, phone: "" };
  const [given = "", ...rest] = text.split(/\s+/);
  return { givenName: given, familyName: rest.join(" "), email: "", phone: "" };
}

export function CreatePersonDialog({ open, onOpenChange, name }: CreatePersonDialogProps) {
  const navigate = useNavigate();
  const create = useOpMutation("person.create");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(() => draftFromName(name));
  // Each opening starts from the name it was opened with (or empty).
  useEffect(() => {
    if (open) setDraft(draftFromName(name));
  }, [open, name]);
  const start = draftFromName(name);
  const check = useDuplicateCheck(
    {
      object: "person",
      values: {
        givenName: draft.givenName,
        familyName: draft.familyName,
        emails: draft.email.includes("@") ? [draft.email.trim().toLowerCase()] : [],
        phones: draft.phone.trim() ? [draft.phone.trim()] : [],
      },
    },
    open,
  );
  const warned = check.warnings.length > 0;

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setDraft({
      givenName: text("givenName"),
      familyName: text("familyName"),
      email: text("email"),
      phone: text("phone"),
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const email = text("email");
    const phone = text("phone");
    try {
      const person = await create.mutateAsync({
        givenName: text("givenName") || null,
        familyName: text("familyName") || null,
        ...(email ? { emails: [{ email }] } : {}),
        ...(phone ? { phones: [{ number: phone }] } : {}),
      });
      onOpenChange(false);
      toast.success(`Created ${person.displayName}`);
      navigate({ to: "/people/$id", params: { id: person.id } });
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
          setDraft({ givenName: "", familyName: "", email: "", phone: "" });
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={onSubmit}
          onChange={onFormChange}
          className="grid gap-4"
          aria-label="New person"
        >
          <DialogHeader>
            <DialogTitle>New person</DialogTitle>
            <DialogDescription>A name or an email is enough to start.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field className="grid gap-2">
              <FieldLabel htmlFor="new-given-name">Given name</FieldLabel>
              <Input
                id="new-given-name"
                name="givenName"
                maxLength={100}
                defaultValue={start.givenName}
                autoFocus
              />
            </Field>
            <Field className="grid gap-2">
              <FieldLabel htmlFor="new-family-name">Family name</FieldLabel>
              <Input
                id="new-family-name"
                name="familyName"
                maxLength={100}
                defaultValue={start.familyName}
              />
            </Field>
          </div>
          <Field className="grid gap-2">
            <FieldLabel htmlFor="new-email">Email</FieldLabel>
            <Input
              id="new-email"
              name="email"
              type="email"
              maxLength={320}
              defaultValue={start.email}
            />
          </Field>
          <Field className="grid gap-2">
            <FieldLabel htmlFor="new-phone">Phone</FieldLabel>
            <Input id="new-phone" name="phone" type="tel" maxLength={50} />
          </Field>
          <DuplicateWarnings object="person" check={check} onOpen={() => onOpenChange(false)} />
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : warned ? "Create anyway" : "Create person"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
