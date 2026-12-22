// "New organisation" dialog (`c` on Organisations, or from the command palette). Creates via
// organisation.create and opens the new record.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOpMutation } from "#/lib/query";
import { DuplicateWarnings, useDuplicateCheck } from "../duplicates/duplicate-warnings.tsx";

export interface CreateOrganisationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateOrganisationDialog({ open, onOpenChange }: CreateOrganisationDialogProps) {
  const navigate = useNavigate();
  const create = useOpMutation("organisation.create");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", domains: "" });
  const check = useDuplicateCheck(
    {
      object: "organisation",
      values: { name: draft.name, domains: draft.domains.split(/[\s,;]+/).filter(Boolean) },
    },
    open,
  );
  const warned = check.warnings.length > 0;

  function onFormChange(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    setDraft({
      name: String(form.get("name") ?? ""),
      domains: String(form.get("domains") ?? ""),
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const domains = text("domains")
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((domain, i) => ({ domain, primary: i === 0 }));
    try {
      const organisation = await create.mutateAsync({
        name: text("name"),
        ...(domains.length ? { domains } : {}),
        ...(text("industry") ? { industry: text("industry") } : {}),
      });
      onOpenChange(false);
      toast.success(`Created ${organisation.name}`);
      navigate({ to: "/organisations/$id", params: { id: organisation.id } });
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
          setDraft({ name: "", domains: "" });
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <Form
          onSubmit={onSubmit}
          onChange={onFormChange}
          className="grid gap-4"
          aria-label="New organisation"
        >
          <DialogHeader>
            <DialogTitle>New organisation</DialogTitle>
            <DialogDescription>
              Domains link people to the organisation by their email address.
            </DialogDescription>
          </DialogHeader>
          <Field need="required" missing="Add a name" className="grid gap-2">
            <FieldLabel htmlFor="new-org-name">Name</FieldLabel>
            <Input id="new-org-name" name="name" maxLength={200} autoFocus />
          </Field>
          <Field need="optional" className="grid gap-2">
            <FieldLabel htmlFor="new-org-domains">Domains</FieldLabel>
            <Input
              id="new-org-domains"
              name="domains"
              placeholder="acme.com, acme.co.uk"
              maxLength={2000}
            />
          </Field>
          <Field need="optional" className="grid gap-2">
            <FieldLabel htmlFor="new-org-industry">Industry</FieldLabel>
            <Input id="new-org-industry" name="industry" maxLength={100} />
          </Field>
          <DuplicateWarnings
            object="organisation"
            check={check}
            onOpen={() => onOpenChange(false)}
          />
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : warned ? "Create anyway" : "Create organisation"}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
