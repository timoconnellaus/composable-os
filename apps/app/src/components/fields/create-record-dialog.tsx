// Make a record of an extension object by hand (ADR 1050): the dialog its `byHand` declares, in
// its words ("Give a ticket"), asking only the fields it names (field widgets), a relation's
// choices narrowed by another field of the form; saved with record.create. An object that
// declares no `byHand` has no New button, so this is never opened for it.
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
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { useOpMutation } from "#/lib/query";
import { type ObjectInfo, recordErrorMessage } from "#/lib/schema";
import { FieldEditor } from "./field-widgets.tsx";

/** The submit button's words: the job ("Give a ticket"), or "Create" for a "New …" label. */
function submitWords(label: string): string {
  return label.startsWith("New ") ? `Create ${label.slice(4)}` : label;
}

export function CreateRecordDialog({
  object,
  open,
  onOpenChange,
  onCreated,
}: {
  object: ObjectInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: string) => void;
}) {
  // The fields the object's form names, in its order: never the state, a field the host keeps or
  // a move fills (`cos ext check` refuses them in the declaration).
  const form = object.byHand;
  const fields = (form?.fields ?? []).flatMap((name) => {
    const field = object.fields.find((f) => f.name === name);
    return field ? [field] : [];
  });
  const narrow = form?.narrow ?? {};
  // Declared defaults show in the form; a default an admin's setting chooses is left to the host.
  const initial = () =>
    Object.fromEntries(
      fields.flatMap((f) =>
        f.options?.default !== undefined && !f.options.defaultSetting
          ? [[f.name, f.options.default]]
          : [],
      ),
    );
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  // An object that names untitled records (a lead) lets the title be left blank.
  const namedFrom = object.titleDefaultFrom
    .map((name) => object.fields.find((f) => f.name === name)?.label.toLowerCase() ?? name)
    .join(" or ");
  const create = useOpMutation("record.create", { invalidates: ["record."] });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const filled = {
      ...Object.fromEntries(
        Object.entries(values).filter(([, v]) => v !== null && v !== undefined),
      ),
      // What the form says about how it was made (an enrolment given by staff), never asked.
      ...(form?.set ?? {}),
    };
    try {
      const record = await create.mutateAsync({ object: object.name, values: filled });
      toast.success(`${object.label} created`);
      setValues(initial());
      onCreated(record.id);
    } catch (error) {
      toast.error(recordErrorMessage(error, object));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{form?.label ?? `New ${object.label.toLowerCase()}`}</DialogTitle>
            {form?.help && <DialogDescription>{form.help}</DialogDescription>}
          </DialogHeader>
          {fields.map((field) => (
            <Field key={field.name} className="grid gap-1.5">
              <FieldLabel htmlFor={`new-${field.name}`}>
                {field.label}
                {field.required && !(namedFrom && field.name === object.titleField) && (
                  <FieldError> *</FieldError>
                )}
              </FieldLabel>
              <FieldEditor
                id={`new-${field.name}`}
                object={object.name}
                field={field}
                value={values[field.name] ?? null}
                values={values}
                onChange={(value) =>
                  setValues((v) => {
                    // A choice another field narrowed is cleared when that field changes.
                    const cleared = Object.entries(narrow)
                      .filter(([, by]) => Object.values(by).includes(field.name))
                      .map(([dependent]) => [dependent, null]);
                    return { ...v, ...Object.fromEntries(cleared), [field.name]: value };
                  })
                }
                where={
                  narrow[field.name]
                    ? Object.fromEntries(
                        Object.entries(narrow[field.name] ?? {}).map(([theirs, ours]) => [
                          theirs,
                          values[ours] ?? null,
                        ]),
                      )
                    : undefined
                }
              />
              {namedFrom && field.name === object.titleField && (
                <p className="text-xs text-muted-foreground">
                  Leave blank to name it after the {namedFrom}.
                </p>
              )}
            </Field>
          ))}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {submitWords(form?.label ?? `New ${object.label.toLowerCase()}`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
