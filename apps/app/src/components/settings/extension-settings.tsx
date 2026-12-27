// An extension's typed settings (ADR 0058), as declared in its manifest: a form of text, number,
// switch and select inputs, saved with extensionSettings.update (admins only).
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { DifferentAt } from "@composable-os/ui/components/different-at";
import { FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { startOf, useValuesAt } from "#/components/locations/values-at";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

type Value = string | number | boolean | null;

export function ExtensionSettingsForm({
  extension,
  canEdit,
}: {
  extension: string;
  canEdit: boolean;
}) {
  const query = useOp("extensionSettings.list", { extension });
  const save = useOpMutation("extensionSettings.update", { invalidates: ["extensionSettings."] });
  const at = useValuesAt({ extension });
  const [draft, setDraft] = useState<Record<string, Value>>({});
  const item = query.data?.items[0];
  if (!item || !Object.keys(item.settings).length) return null;
  const value = (name: string) => (name in draft ? draft[name] : item.values[name]) ?? null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (Object.keys(draft).length) await save.mutateAsync({ extension, values: draft });
      setDraft({});
      await at.save();
      toast.success("Settings saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-3 rounded-md border p-3"
      data-testid={`extension-settings-${extension}`}
    >
      <p className="text-sm font-medium">Settings</p>
      {Object.entries(item.settings).map(([name, setting]) => {
        const id = `setting-${extension}-${name}`;
        const v = value(name);
        return (
          <div key={name} className="grid gap-1">
            {setting.type === "boolean" ? (
              <FieldLabel className="flex items-center gap-2 font-normal">
                <Checkbox
                  id={id}
                  disabled={!canEdit}
                  checked={v === true}
                  onCheckedChange={(c) => setDraft((d) => ({ ...d, [name]: c === true }))}
                />
                {setting.label}
              </FieldLabel>
            ) : (
              <>
                <FieldLabel htmlFor={id}>{setting.label}</FieldLabel>
                <SettingControl
                  id={id}
                  setting={setting}
                  value={v}
                  disabled={!canEdit}
                  onChange={(next) => setDraft((d) => ({ ...d, [name]: next }))}
                />
              </>
            )}
            {setting.description && (
              <p className="text-xs text-muted-foreground">{setting.description}</p>
            )}
            {setting.byLocation && at.ready ? (
              <DifferentAt
                locations={at.locations}
                label={setting.label}
                value={at.valuesOf(name)}
                onChange={(next) => at.set(name, next)}
                start={startOf(setting, v)}
                disabled={!canEdit}
              >
                {({ value: own, set, label }) =>
                  setting.type === "boolean" ? (
                    <Checkbox
                      aria-label={label}
                      disabled={!canEdit}
                      checked={own === true}
                      onCheckedChange={(c) => set(c === true)}
                    />
                  ) : (
                    <SettingControl
                      label={label}
                      setting={setting}
                      value={own}
                      disabled={!canEdit}
                      // A location's own value is never empty: the X makes it the usual again.
                      onChange={(next) => set(next ?? startOf(setting, null))}
                    />
                  )
                }
              </DifferentAt>
            ) : null}
          </div>
        );
      })}
      {canEdit && (
        <Button
          type="submit"
          size="sm"
          className="justify-self-start"
          disabled={(!Object.keys(draft).length && !at.dirty) || save.isPending || at.saving}
        >
          Save settings
        </Button>
      )}
    </form>
  );
}

type Setting = CoreOutput<"extensionSettings.list">["items"][number]["settings"][string];

/** A setting's select, number or text box: the usual value's, and a location's own. */
function SettingControl({
  id,
  label,
  setting,
  value,
  onChange,
  disabled,
}: {
  id?: string;
  /** Its name, where no label points at it. */
  label?: string;
  setting: Setting;
  value: Value;
  onChange: (value: Value) => void;
  disabled: boolean;
}) {
  if (setting.type === "select") {
    return (
      <Select
        disabled={disabled}
        value={typeof value === "string" ? value : undefined}
        onValueChange={onChange}
      >
        <SelectTrigger id={id} aria-label={label} size="sm" className="w-56">
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          {(setting.options ?? []).map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <Input
      id={id}
      aria-label={label}
      className="w-56"
      disabled={disabled}
      type={setting.type === "number" ? "number" : "text"}
      min={setting.min ?? undefined}
      max={setting.max ?? undefined}
      value={value === null || value === undefined ? "" : String(value)}
      onChange={(e) => {
        const typed = e.target.value;
        onChange(typed === "" ? null : setting.type === "number" ? Number(typed) : typed);
      }}
    />
  );
}
