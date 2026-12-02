// Make a record of an extension object by hand (ADR 1050): the dialog its `byHand` declares, in
// its words ("Add a guest"), asking only the fields it names (field widgets), a relation's
// choices narrowed by another field of the form; saved with record.create, or by the pack's tool
// the form names (ADR 1052), whose rules then hold. An object that declares no `byHand` has no
// New button, so this is never opened for it. A form opened from another record (`byHand.on`,
// stage 86 Part A: "Add a guest" on an event's page) is given that record as `on`: it fills the
// relation and never asks it, and it is opened only there. Words from the app's message file.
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
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { useMessages } from "#/lib/messages";
import { OperationCallError } from "#/lib/operations";
import { invalidateOps, useOpMutation } from "#/lib/query";
import { type ObjectInfo, recordErrorMessage } from "#/lib/schema";
import { callOperation } from "#/server/call-operation";
import { FieldEditor } from "./field-widgets.tsx";

export function CreateRecordDialog({
  object,
  on,
  open,
  onOpenChange,
  onCreated,
}: {
  object: ObjectInfo;
  /** The record the form is opened on (`byHand.on`): its relation is filled, never asked. */
  on?: { field: string; id: string } | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const t = useMessages("app");
  // The fields the object's form names, in its order: never the state, a field the host keeps or
  // a move fills (`cos ext check` refuses them in the declaration), nor the relation it is opened
  // on.
  const form = object.byHand;
  const fields = (form?.fields ?? []).flatMap((name) => {
    const field = object.fields.find((f) => f.name === name);
    return field && field.name !== on?.field ? [field] : [];
  });
  const narrow = form?.narrow ?? {};
  // Declared defaults show in the form; a default an admin's setting chooses is left to the host.
  // The record it is opened on is a value from the start, so a choice it narrows (an event's
  // ticket types) is narrowed at once.
  const initial = () => ({
    ...Object.fromEntries(
      fields.flatMap((f) =>
        f.options?.default !== undefined && !f.options.defaultSetting
          ? [[f.name, f.options.default]]
          : [],
      ),
    ),
    ...(on ? { [on.field]: on.id } : {}),
  });
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  // An object that names untitled records (a lead) lets the title be left blank.
  const namedFrom = new Intl.ListFormat("en", { type: "disjunction" }).format(
    object.titleDefaultFrom.map(
      (name) => object.fields.find((f) => f.name === name)?.label.toLowerCase() ?? name,
    ),
  );
  const newWords = t("list.form.new", { object: object.label.toLowerCase() });
  const title = form?.label ?? newWords;
  // The submit button's words: the job ("Add a guest"), or "Create" for a "New …" label.
  const submitWords = title.startsWith("New ")
    ? t("list.form.create", { object: title.slice(4) })
    : title;
  const create = useOpMutation("record.create", { invalidates: ["record."] });
  const client = useQueryClient();
  const [calling, setCalling] = useState(false);

  /** Makes it with the form's tool: the new record's id, or null when the tool refused it. */
  async function byTool(tool: NonNullable<NonNullable<typeof form>["tool"]>) {
    const input = Object.fromEntries(
      Object.entries(tool.input).flatMap(([field, name]) => {
        const value = values[field];
        return value === null || value === undefined ? [] : [[name, value]];
      }),
    );
    const result = await callOperation({ data: { name: tool.operation, input } });
    if (!result.ok) throw new OperationCallError(result.error);
    const answer = (result.data ?? {}) as Record<string, unknown>;
    if (answer.result === "refused") {
      toast.error(typeof answer.message === "string" ? answer.message : t("list.form.refused"));
      return null;
    }
    // Made anyway, and said so (a coach away, a client busy).
    for (const warning of Array.isArray(answer.warnings) ? answer.warnings : []) {
      const words =
        typeof warning === "string" ? warning : (warning as { message?: unknown }).message;
      if (words) toast.warning(String(words));
    }
    await invalidateOps(client, "record.");
    return typeof answer[tool.made] === "string" ? (answer[tool.made] as string) : null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (form?.tool) {
      setCalling(true);
      try {
        const id = await byTool(form.tool);
        if (id) {
          toast.success(t("list.form.made", { object: object.label }));
          setValues(initial());
          onCreated(id);
        }
      } catch (error) {
        toast.error(recordErrorMessage(error, object));
      } finally {
        setCalling(false);
      }
      return;
    }
    const filled = {
      ...Object.fromEntries(
        Object.entries(values).filter(([, v]) => v !== null && v !== undefined),
      ),
      // What the form says about how it was made (an enrolment given by staff), never asked.
      ...(form?.set ?? {}),
    };
    try {
      const record = await create.mutateAsync({ object: object.name, values: filled });
      toast.success(t("list.form.created", { object: object.label }));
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
            <DialogTitle>{title}</DialogTitle>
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
                  {t("list.form.blankTitle", { fields: namedFrom })}
                </p>
              )}
            </Field>
          ))}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("list.form.cancel")}
            </Button>
            <Button type="submit" disabled={create.isPending || calling}>
              {submitWords}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
