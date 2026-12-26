// What is different at a location, read and saved for one owner (stage 168, ADR 2280): a pack's
// settings or one record's fields. The form that sets the usual value puts `DifferentAt` under it
// and saves both together; a record page has the card below. The host keeps the values.
import type { CoreInput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { DifferentAt } from "@composable-os/ui/components/different-at";
import { RecordSection } from "@composable-os/ui/components/record";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FieldEditor } from "#/components/fields/field-widgets";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import type { FieldInfo, ObjectInfo } from "#/lib/schema";
import { usePickedLocations } from "./location-pick";

type Of = NonNullable<CoreInput<"location.values.list">["of"]>;
export type ValueAt = string | number | boolean;
/** One field's values, by the location that has its own. */
export type ValuesAt = Record<string, ValueAt>;

/** The changes that turn `was` into `now`: null where a location goes back to the usual. */
export function valueChanges(
  was: ValuesAt,
  now: ValuesAt,
): { location: string; value: ValueAt | null }[] {
  return [...new Set([...Object.keys(was), ...Object.keys(now)])]
    .filter((location) => was[location] !== now[location])
    .map((location) => ({ location, value: now[location] ?? null }));
}

/** An owner's values by field, with what is being changed and the saving of it. */
export function useValuesAt(of: Of) {
  const locations = usePickedLocations();
  const several = locations.length > 0;
  const query = useOp("location.values.list", { of }, { enabled: several });
  const save = useOpMutation("location.values.set", {
    invalidates: ["location.", "record.", "x."],
  });
  const [draft, setDraft] = useState<Record<string, ValuesAt>>({});
  const saved = useMemo(() => {
    const byField: Record<string, ValuesAt> = {};
    for (const v of query.data?.items ?? []) {
      byField[v.field] = { ...byField[v.field], [v.location]: v.value };
    }
    return byField;
  }, [query.data]);
  const changes = Object.entries(draft).flatMap(([field, now]) =>
    valueChanges(saved[field] ?? {}, now).map((change) => ({ field, ...change })),
  );
  return {
    locations,
    /** Nothing to say until what differs is read: "Same at every location" may be wrong. */
    ready: several && query.isSuccess,
    valuesOf: (field: string): ValuesAt => draft[field] ?? saved[field] ?? {},
    set: (field: string, values: ValuesAt) => setDraft((d) => ({ ...d, [field]: values })),
    dirty: changes.length > 0,
    saving: save.isPending,
    reset: () => setDraft({}),
    async save() {
      for (const change of changes) await save.mutateAsync({ of, ...change });
      setDraft({});
    },
  };
}

/** The fields of a record that a location may have its own of; the caller's to change. */
const fieldsOf = (info: ObjectInfo): FieldInfo[] =>
  info.fields.filter((f) => f.options?.byLocation === true);

/** A record page's card: each field that can differ, and where it does. */
export function DifferentAtCard({
  info,
  id,
  values,
  covered,
}: {
  info: ObjectInfo;
  id: string;
  values: Record<string, unknown>;
  /** Fields a screen of their pack shows on this page, with what differs beside them (ADR 2132). */
  covered: ReadonlySet<string>;
}) {
  const at = useValuesAt({ object: info.name, id });
  const fields = fieldsOf(info).filter((f) => !covered.has(f.name));
  if (!fields.length || !at.ready) return null;
  async function save() {
    try {
      await at.save();
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <RecordSection
      label="Different at a location"
      content={
        <>
          {fields.map((field) => (
            <div key={field.name} className="flex flex-col gap-1">
              <span className="text-sm font-medium">{field.label}</span>
              <DifferentAt
                locations={at.locations}
                label={field.label}
                value={at.valuesOf(field.name)}
                onChange={(next) => at.set(field.name, next)}
                start={startOf(field, values[field.name])}
              >
                {({ value, set }) => (
                  <FieldEditor
                    field={field}
                    value={value}
                    onChange={(next) => set(next as ValueAt)}
                  />
                )}
              </DifferentAt>
            </div>
          ))}
          {at.dirty ? (
            <div className="flex gap-2">
              <Button className="max-md:h-11" disabled={at.saving} onClick={() => void save()}>
                {at.saving ? "Saving…" : "Save"}
              </Button>
              <Button variant="ghost" className="max-md:h-11" onClick={at.reset}>
                Cancel
              </Button>
            </div>
          ) : null}
        </>
      }
    />
  );
}

/** What a location starts from: the usual value, or an empty one of its kind. */
export function startOf(field: { type: string }, usual: unknown): ValueAt {
  if (typeof usual === "string" || typeof usual === "number" || typeof usual === "boolean") {
    return usual;
  }
  if (field.type === "boolean") return false;
  return ["number", "currency", "integer", "percent"].includes(field.type) ? 0 : "";
}
