// Make a record of an extension object by hand (ADR 1050): the dialog its `byHand` declares, in
// its words ("Give a ticket"), asking only the fields it names (field widgets), a relation's
// choices narrowed by another field of the form; saved with record.create, or by the pack's tool
// the form names (ADR 1052), whose rules then hold. A form with weekly `times` asks them as rows, one
// per time with its days, and makes a record for each row, all of them or none. An object that declares no `byHand` has no
// New button, so this is never opened for it.
import { missingWords } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import {
  type WeeklyTime,
  WeeklyTimes,
  weeklyTimesProblem,
} from "@composable-os/ui/components/weekly-times";
import { named } from "@composable-os/ui/lib/cos-name";
import { useQueryClient } from "@tanstack/react-query";
import { type Dispatch, type FormEvent, type SetStateAction, useState } from "react";
import { toast } from "sonner";
import { OperationCallError } from "#/lib/operations";
import { invalidateOps, useOpMutation } from "#/lib/query";
import { keepClockTimes } from "#/lib/record-zone";
import { type ObjectInfo, recordErrorMessage } from "#/lib/schema";
import { useRecordZones } from "#/lib/use-record-zones";
import { callOperation } from "#/server/call-operation";
import { FieldEditor } from "./field-widgets.tsx";
import { addressMembers, addressPartsOf, RecordAddress } from "./record-address.tsx";

/** The submit button's words: the job ("Give a ticket"), or "Create" for a "New …" label. */
function submitWords(label: string): string {
  return label.startsWith("New ") ? `Create ${label.slice(4)}` : label;
}

/** The fields the object's form asks, in its order. */
function formFields(object: ObjectInfo) {
  // Never the state, a field the host keeps or a move fills (`cos ext check` refuses them in the
  // declaration).
  return (object.byHand?.fields ?? []).flatMap((name) => {
    const field = object.fields.find((f) => f.name === name);
    return field ? [field] : [];
  });
}

/** Where the form keeps its rows of weekly times among its values; never a field's name. */
const TIMES = "$times";
const FIRST_TIME: WeeklyTime[] = [{ id: "first", days: [], starts: "", length: "60" }];

/** The field types whose value is picked from a set: a missed one says "Choose …". */
const PICKED = new Set([
  "select",
  "multiSelect",
  "relation",
  "user",
  "country",
  "timezone",
  "date",
  "datetime",
  "image",
  "video",
  "document",
]);

/** Whether a field holds no value: nothing, empty words or an empty list. */
const blank = (value: unknown) =>
  value === null ||
  value === undefined ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0);

/** Declared defaults show in the form; a default an admin's setting chooses is left to the host. */
function initialValues(object: ObjectInfo): Record<string, unknown> {
  return Object.fromEntries(
    formFields(object).flatMap((f) =>
      f.options?.default !== undefined && !f.options.defaultSetting
        ? [[f.name, f.options.default]]
        : [],
    ),
  );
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
  /** The records made: more than one when the form asked several weekly times. */
  onCreated: (ids: string[]) => void;
}) {
  // Kept while the dialog is closed, so what was typed is there when it opens again.
  const [values, setValues] = useState<Record<string, unknown>>(() => initialValues(object));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto"
        {...named("dialog", `${object.name}.new`)}
      >
        <NewRecordForm
          object={object}
          values={values}
          setValues={setValues}
          onCancel={() => onOpenChange(false)}
          onCreated={onCreated}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * The dialog's form: its title, the fields it asks (each named from the object's field, ADR 1331)
 * and the button that makes the record. Drawn inside a `Dialog`.
 */
export function NewRecordForm({
  object,
  values,
  setValues,
  onCancel,
  onCreated,
}: {
  object: ObjectInfo;
  values: Record<string, unknown>;
  setValues: Dispatch<SetStateAction<Record<string, unknown>>>;
  onCancel: () => void;
  onCreated: (ids: string[]) => void;
}) {
  const form = object.byHand;
  const times = form?.times ?? null;
  const rows = (values[TIMES] as WeeklyTime[] | undefined) ?? FIRST_TIME;
  // The rows stand where the days are asked; their time and length are in them.
  const fields = formFields(object).filter(
    (f) => !times || (f.name !== times.time && f.name !== times.length),
  );
  const narrow = form?.narrow ?? {};
  const addressLines = addressMembers(fields);
  const initial = () => initialValues(object);
  // An object that names untitled records (a lead) lets the title be left blank.
  const namedFrom = object.titleDefaultFrom
    .map((name) => object.fields.find((f) => f.name === name)?.label.toLowerCase() ?? name)
    .join(" or ");
  const create = useOpMutation("record.create", { invalidates: ["record."] });
  const createMany = useOpMutation("record.createMany", { invalidates: ["record."] });
  const client = useQueryClient();
  const [calling, setCalling] = useState(false);
  // A date-and-time is entered in the new record's zone as the form has it, else its location's
  // or the business's, never the device's (COS-59).
  const zones = useRecordZones(object, values);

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
      toast.error(String(answer.message ?? "It could not be made"));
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
          toast.success(`${object.label} made`);
          setValues(initial());
          onCreated([id]);
        }
      } catch (error) {
        toast.error(recordErrorMessage(error, object));
      } finally {
        setCalling(false);
      }
      return;
    }
    const problem = times && weeklyTimesProblem(rows);
    if (problem) {
      toast.error(problem);
      return;
    }
    const filled = {
      ...Object.fromEntries(
        Object.entries(values).filter(([k, v]) => k !== TIMES && v !== null && v !== undefined),
      ),
      // What the form says about how it was made (an enrolment given by staff), never asked.
      ...(form?.set ?? {}),
    };
    const each = times
      ? rows.map((row) => ({
          ...filled,
          [times.weekdays]: row.days,
          [times.time]: row.starts,
          [times.length]: Number(row.length),
        }))
      : [filled];
    try {
      const [only] = each;
      const ids =
        each.length === 1 && only
          ? [(await create.mutateAsync({ object: object.name, values: only })).id]
          : (await createMany.mutateAsync({ object: object.name, records: each })).ids;
      toast.success(
        ids.length === 1
          ? `${object.label} created`
          : `${ids.length} ${(object.plural ?? object.label).toLowerCase()} created`,
      );
      setValues(initial());
      onCreated(ids);
    } catch (error) {
      toast.error(recordErrorMessage(error, object));
    }
  }

  return (
    <Form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{form?.label ?? `New ${object.label.toLowerCase()}`}</DialogTitle>
        {form?.help && <DialogDescription>{form.help}</DialogDescription>}
      </DialogHeader>
      {fields.map((field) =>
        // An address is drawn once, as the one address field, in its first line's place.
        addressLines.has(field.name) ? null : addressPartsOf(field) ? (
          <div key={field.name} {...named("field", `${object.name}.${field.name}`)}>
            <RecordAddress
              field={field}
              values={values}
              required={field.required}
              onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
            />
          </div>
        ) : field.name === times?.weekdays ? (
          <fieldset
            key={field.name}
            className="grid min-w-0 gap-1.5"
            {...named("field", `${object.name}.${field.name}`)}
          >
            <legend className="mb-1.5 text-sm font-medium">Days and times</legend>
            <WeeklyTimes
              value={rows}
              onChange={(next) => setValues((v) => ({ ...v, [TIMES]: next }))}
            />
          </fieldset>
        ) : (
          <Field
            key={field.name}
            className="grid gap-1.5"
            // Each field's need is the object's own setting (screen standard E2). A tick box is
            // neither, and a title the object names itself may be left blank.
            need={
              field.type === "checkbox"
                ? undefined
                : field.required && !(namedFrom && field.name === object.titleField)
                  ? "required"
                  : "optional"
            }
            missing={missingWords(field.label, PICKED.has(field.type) ? "choose" : "add")}
            empty={blank(values[field.name])}
            {...named("field", `${object.name}.${field.name}`)}
          >
            <FieldLabel htmlFor={`new-${field.name}`}>{field.label}</FieldLabel>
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
                  // A changed zone keeps the clock time of each time it governs (COS-59).
                  const kept =
                    field.fieldType === "timezone"
                      ? keepClockTimes(object.fields, v, field.name, value, zones.fallback)
                      : {};
                  return {
                    ...v,
                    ...Object.fromEntries(cleared),
                    ...kept,
                    [field.name]: value,
                  };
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
              {...(field.type === "datetime" ? { zone: zones.zoneOf(field) } : {})}
            />
            {namedFrom && field.name === object.titleField && (
              <p className="text-xs text-muted-foreground">
                Leave blank to name it after the {namedFrom}.
              </p>
            )}
          </Field>
        ),
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={create.isPending || createMany.isPending || calling}
          {...named("action", form?.tool?.operation ?? "record.create")}
        >
          {submitWords(form?.label ?? `New ${object.label.toLowerCase()}`)}
        </Button>
      </DialogFooter>
    </Form>
  );
}
