// Cards that show and edit extension fields with the field widgets: one card of fields with an
// Edit mode (saved through record.update), the details cards of extension records, and the
// "extension fields on a core record" cards, one per extension.

import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { named } from "@composable-os/ui/lib/cos-name";
import { PencilIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { HrefLink } from "#/components/href-link";
import { useEditingScreen } from "#/components/screens/screens";
import { pointAt } from "#/lib/point";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { keepClockTimes } from "#/lib/record-zone";
import {
  type FieldInfo,
  fieldsByExtension,
  recordErrorMessage,
  recordHref,
  useExtensionLabel,
  useObjectInfo,
} from "#/lib/schema";
import { stateMoves } from "#/lib/states";
import { useRecordZones } from "#/lib/use-record-zones";
import { FieldDisplay, FieldEditor } from "./field-widgets.tsx";
import { addressMembers, addressPartsOf, RecordAddress } from "./record-address.tsx";

export interface FieldsCardProps {
  title: string;
  object: string;
  id: string;
  fields: FieldInfo[];
  values: Record<string, unknown>;
  readOnly?: boolean;
  testId?: string;
}

/** A card of fields with an Edit mode that saves changed values with record.update. */
export function FieldsCard({
  title,
  object,
  id,
  fields: declared,
  values,
  readOnly,
  testId,
}: FieldsCardProps) {
  // The host's own bookkeeping (a key, a hash) is never shown (U14).
  // Nor a name kept beside its user or record ("Marked by (name)"): it shows in that field's
  // place once the user or record is gone.
  const fields = declared.filter((f) => !f.internal && !f.options?.snapshotOf);
  const keptFor = (name: string) => {
    const snapshot = declared.find((f) => f.options?.snapshotOf === name);
    const value = snapshot ? values[snapshot.name] : undefined;
    return typeof value === "string" && value ? { kept: value } : {};
  };
  const editor = useEditingScreen(object);
  const { object: info } = useObjectInfo(object);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const update = useOpMutation("record.update", { invalidates: ["record.", "schema."] });
  const editable = fields.filter((f) => !f.readOnly);
  // The other parts of an address among the editable fields: its first line draws them.
  const addressLines = addressMembers(editable);
  // The state field offers only where the record may move from here (ADR 1050, ADR 0425): the
  // moves staff make by an edit. Never a free choice of every state; the host refuses the rest.
  const moves = stateMoves(info, values);
  // A date-and-time is entered and shown in the record's own zone, else its location's or the
  // business's, never the device's (COS-59): read from the form's values as they are now.
  const zones = useRecordZones(info, editing ? { ...values, ...draft } : values);
  const zoneProps = (field: FieldInfo) =>
    field.type === "datetime" ? { zone: zones.zoneOf(field) } : {};
  /** A changed zone keeps the clock time of each date-and-time it governs (06:30 stays 06:30). */
  const change = (field: FieldInfo, value: unknown) =>
    setDraft((d) => {
      const kept =
        field.fieldType === "timezone" && info
          ? keepClockTimes(info.fields, { ...values, ...d }, field.name, value, zones.fallback)
          : {};
      const inDraft = Object.fromEntries(Object.entries(kept).filter(([name]) => name in d));
      return { ...d, ...inDraft, [field.name]: value };
    });

  function start() {
    setDraft(Object.fromEntries(editable.map((f) => [f.name, values[f.name] ?? null])));
    setEditing(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const changed = Object.fromEntries(
      Object.entries(draft).filter(
        ([k, v]) => JSON.stringify(v) !== JSON.stringify(values[k] ?? null),
      ),
    );
    if (Object.keys(changed).length) {
      try {
        await update.mutateAsync({ object, id, values: changed });
        toast.success("Saved");
      } catch (error) {
        toast.error(info ? recordErrorMessage(error, info) : errorMessage(error));
        return;
      }
    }
    setEditing(false);
  }

  return (
    <Card data-testid={testId}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{title}</CardTitle>
        {!readOnly && !editing && editable.length > 0 && (
          <Button variant="ghost" size="sm" onClick={start} aria-label={`Edit ${title}`}>
            <PencilIcon />
            Edit
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <form className="grid gap-3" onSubmit={save} {...named("form", object)}>
            {fields.map((field) =>
              // An address is edited once, as the one address field, in its first line's place.
              addressLines.has(field.name) ? null : addressPartsOf(field) && !field.readOnly ? (
                <div key={field.name} {...named("field", `${object}.${field.name}`)}>
                  <RecordAddress
                    field={field}
                    values={{ ...values, ...draft }}
                    onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
                  />
                </div>
              ) : (
                <Field
                  key={field.name}
                  className="grid gap-1.5"
                  {...named("field", `${object}.${field.name}`)}
                >
                  <FieldLabel htmlFor={`f-${field.name}`}>{field.label}</FieldLabel>
                  {moves && field.name === moves.field && moves.to.length < 2 ? (
                    <FieldDisplay field={field} value={values[field.name]} {...zoneProps(field)} />
                  ) : (
                    <FieldEditor
                      id={`f-${field.name}`}
                      object={object}
                      field={field}
                      value={field.readOnly ? values[field.name] : draft[field.name]}
                      values={{ ...values, ...draft }}
                      onChange={(value) => change(field, value)}
                      only={moves && field.name === moves.field ? moves.to : undefined}
                      {...zoneProps(field)}
                    />
                  )}
                </Field>
              ),
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={update.isPending}
                {...named("action", "record.update")}
              >
                Save
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid gap-2 text-sm">
            {fields.map((field) => (
              <div
                key={field.name}
                className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2"
                {...named("field", `${object}.${field.name}`)}
                {...pointAt({
                  kind: "field",
                  object,
                  field: field.name,
                  label: `field ${field.label}`,
                })}
              >
                <dt className="text-muted-foreground">{field.label}</dt>
                <dd className="min-w-0 truncate" data-field={field.name}>
                  <FieldDisplay
                    field={field}
                    value={values[field.name]}
                    {...keptFor(field.name)}
                    {...zoneProps(field)}
                  />
                  {field.fieldType === "document" && editor && (
                    <HrefLink
                      href={
                        "tab" in editor
                          ? `${recordHref(object, id)}?tab=${encodeURIComponent(editor.tab)}`
                          : editor.route
                      }
                      className="ml-2 text-primary-ink hover:underline"
                      data-testid={`open-editor-${field.name}`}
                    >
                      Open in {editor.label}
                    </HrefLink>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Extension fields on a core record (person, organisation), one card per extension, in the
 * record page's side panel. Renders nothing when no extension adds fields to the object.
 */
export function ExtensionFieldsCards({
  object,
  id,
  readOnly,
}: {
  object: "person" | "organisation";
  id: string;
  readOnly?: boolean;
}) {
  const { object: info } = useObjectInfo(object);
  const extensionLabel = useExtensionLabel();
  const groups = info
    ? fieldsByExtension(info).filter(([, fields]) => fields.some((f) => !f.internal))
    : [];
  const record = useOp("record.get", { object, id }, { enabled: groups.length > 0 });
  if (!groups.length) return null;
  if (record.isPending) return <Skeleton className="h-24 w-full" />;
  if (record.error) return null;
  return (
    <>
      {groups.map(([extension, fields]) => (
        <FieldsCard
          key={extension}
          title={extensionLabel(extension)}
          object={object}
          id={id}
          fields={fields}
          values={record.data?.values ?? {}}
          readOnly={readOnly}
          testId={`extension-fields-${extension}`}
        />
      ))}
    </>
  );
}
