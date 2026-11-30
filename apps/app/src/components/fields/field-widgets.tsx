// Display and edit widgets for every extension field type (ADR 0023), picked by the field-type
// registry's widget descriptor (`FIELD_TYPE_REGISTRY[type].widget`) and the field's declared
// `format` (a clock time, a weekday, an order). Nothing of the machinery shows (U14): a formula
// shows its value only, a document its summary in words, never its JSON. Selects and
// multi-selects use the option pickers (option-picker.tsx): all options when few, a search when
// many, and an admin's "Add" (U4, U5).

import { FIELD_TYPE_REGISTRY } from "@composable-os/core/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Textarea } from "@composable-os/ui/components/textarea";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { HrefLink } from "#/components/href-link";
import { RecordPicker } from "#/components/record-picker";
import {
  documentSummary,
  formatDate,
  formatDateTime,
  formatTimeOfDay,
  formatWeekday,
  minutesOf,
  timeInputOf,
  WEEKDAY_NAMES,
} from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { richTextSummary } from "#/lib/rich-text-map";
import type { FieldInfo } from "#/lib/schema";
import { recordHref } from "#/lib/schema";
import { useUserLabel, useUsers } from "#/lib/users-adapter";
import { ImageFieldEditor } from "./media-picker.tsx";
import { type AddOption, MultiOptionPicker, SingleOptionPicker } from "./option-picker.tsx";
import { RichTextEditor } from "./rich-text-editor.tsx";
import { VideoFieldEditor } from "./video-picker.tsx";

type Choice = { value: string; label: string; color?: string };

const NONE = "__none__";

function choices(field: FieldInfo): Choice[] {
  return ((field.options?.choices as Choice[] | undefined) ?? []).map((c) => ({
    ...c,
    label: c.label ?? c.value,
  }));
}

function widgetOf(field: FieldInfo) {
  const type = (field.fieldType ?? "text") as keyof typeof FIELD_TYPE_REGISTRY;
  return (FIELD_TYPE_REGISTRY[type] ?? FIELD_TYPE_REGISTRY.text).widget;
}

const Empty = () => <span className="text-muted-foreground">—</span>;

/** The field's declared display format (ADR 0023, amended 2026-11-30), if any. */
function formatOf(field: FieldInfo): string | undefined {
  return field.options?.format as string | undefined;
}

/** A number in the field's format: a clock time, a weekday, or the number. */
function formatNumberAs(field: FieldInfo, value: number, kind: string): string {
  const format = formatOf(field);
  if (format === "timeOfDay") return formatTimeOfDay(value);
  if (format === "weekday") return formatWeekday(value);
  return formatNumber(value, kind);
}

/** The deployment's base currency (Settings → General, ADR 0101). */
export function useBaseCurrency(): string {
  const settings = useOp("settings.get", {}, { staleTime: 5 * 60_000 });
  return settings.data?.baseCurrency ?? "USD";
}

/** A currency amount in `currency`. */
export function formatCurrency(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value}`;
  }
}

/** A currency field's value: in the field's own currency, else the base currency. */
function CurrencyValue({ field, value }: { field: FieldInfo; value: number }) {
  const base = useBaseCurrency();
  return <>{formatCurrency(value, (field.options?.currency as string | undefined) ?? base)}</>;
}

function formatNumber(value: number, kind: string): string {
  if (kind === "percent") return `${new Intl.NumberFormat("en").format(value)}%`;
  return new Intl.NumberFormat("en").format(value);
}

function RecordLink({ object, id }: { object: string; id: string }) {
  const query = useOp("record.get", { object, id }, { staleTime: 60_000, retry: false });
  return (
    <HrefLink href={recordHref(object, id)} className="hover:underline">
      {query.data?.title ?? id}
    </HrefLink>
  );
}

function UserName({ id }: { id: string }) {
  const label = useUserLabel();
  return <>{label(id)}</>;
}

/** A checklist template's name (stage 45 step 4b, ADR 0650), from one cached list. */
function ChecklistName({ id }: { id: string }) {
  const list = useOp("checklist.list", {}, { staleTime: 60_000 });
  return <>{list.data?.items.find((c) => c.id === id)?.name ?? id}</>;
}

/** Picks one of the checklists in use, or none. */
function ChecklistEditor({
  value,
  onChange,
  id,
}: {
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const list = useOp("checklist.list", { active: true }, { staleTime: 60_000 });
  const current = typeof value === "string" ? value : null;
  const items = list.data?.items ?? [];
  return (
    <Select value={current ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="None" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>None</SelectItem>
        {current && !items.some((c) => c.id === current) ? (
          <SelectItem value={current}>
            <ChecklistName id={current} />
          </SelectItem>
        ) : null}
        {items.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Read-only rendering of a field value. */
export function FieldDisplay({ field, value }: { field: FieldInfo; value: unknown }) {
  const kind = widgetOf(field).display;
  if (kind === "formula") return <FormulaValue field={field} value={value} />;
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && !value.length)
  ) {
    return <Empty />;
  }
  switch (kind) {
    case "currency":
      return typeof value === "number" ? (
        <CurrencyValue field={field} value={value} />
      ) : (
        <span>{String(value)}</span>
      );
    case "number":
    case "percent":
      return <>{typeof value === "number" ? formatNumberAs(field, value, kind) : String(value)}</>;
    case "date":
      return <time dateTime={String(value)}>{formatDate(String(value))}</time>;
    case "datetime":
      return <time dateTime={String(value)}>{formatDateTime(String(value))}</time>;
    case "checkbox":
      return <>{value ? "Yes" : "No"}</>;
    case "select": {
      const choice = choices(field).find((c) => c.value === value);
      return <Badge variant="secondary">{choice?.label ?? String(value)}</Badge>;
    }
    case "multiSelect":
      return (
        <span className="flex flex-wrap gap-1">
          {(value as string[]).map((v) => (
            <Badge key={v} variant="secondary">
              {choices(field).find((c) => c.value === v)?.label ?? v}
            </Badge>
          ))}
        </span>
      );
    case "relation": {
      const to = String(field.options?.to ?? "");
      const ids = Array.isArray(value) ? (value as string[]) : [String(value)];
      return (
        <span className="flex flex-wrap gap-x-2">
          {ids.map((id) => (
            <RecordLink key={id} object={to} id={id} />
          ))}
        </span>
      );
    }
    case "user":
      return <UserName id={String(value)} />;
    case "checklist":
      return <ChecklistName id={String(value)} />;
    case "email":
      return (
        <a href={`mailto:${String(value)}`} className="hover:underline">
          {String(value)}
        </a>
      );
    case "phone":
      return (
        <a href={`tel:${String(value)}`} className="hover:underline">
          {String(value)}
        </a>
      );
    case "url":
      return (
        <a href={String(value)} target="_blank" rel="noreferrer" className="hover:underline">
          {String(value)}
        </a>
      );
    case "textarea":
      return <span className="whitespace-pre-wrap">{String(value)}</span>;
    case "richText": {
      // Rich text (ADR 0440): its words here; the editor draws it in full.
      const words = richTextSummary(value);
      return (
        <span className="line-clamp-3 whitespace-pre-wrap" data-rich-text-summary="">
          {words || "—"}
        </span>
      );
    }
    case "image": {
      const picture = value as { media?: string; alt?: string } | null;
      return picture?.media ? (
        <img
          src={`/api/media/${encodeURIComponent(picture.media)}?w=320`}
          alt={picture.alt ?? ""}
          className="max-h-24 w-fit rounded"
        />
      ) : (
        <>—</>
      );
    }
    case "video": {
      // A video from the media library (stage 42, ADR 0475): it plays only with a signed token.
      const video = value as { media?: string } | null;
      return video?.media ? <span className="font-mono text-xs">{video.media}</span> : <>—</>;
    }
    case "document":
      // A structured document (ADR 0445): its summary in words; a pack's screen edits it.
      return <span data-document-summary="">{documentSummary(value) || "Filled in"}</span>;
    default:
      // An order's id (an order has no name of its own): a link to the order, never the id.
      if (formatOf(field) === "order") {
        return (
          <HrefLink href={recordHref("order", String(value))} className="hover:underline">
            View order
          </HrefLink>
        );
      }
      return <>{String(value)}</>;
  }
}

/** A formula's value in its result type. Never editable; its expression never shows (U14). */
function FormulaValue({ field, value }: { field: FieldInfo; value: unknown }) {
  const resultType = String(field.options?.resultType ?? "text");
  let text: string;
  if (value === null || value === undefined || value === "") text = "—";
  else if (resultType === "number" && typeof value === "number")
    text = formatNumber(value, "number");
  else if (resultType === "boolean") text = value ? "Yes" : "No";
  else if (resultType === "date") text = formatDate(String(value));
  else if (resultType === "datetime") text = formatDateTime(String(value));
  else text = String(value);
  return <span data-testid={`formula-${field.name}`}>{text}</span>;
}

function RelationEditor({
  field,
  value,
  onChange,
  id,
}: {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const to = String(field.options?.to ?? "");
  const many = field.options?.many === true;
  if (!many && (to === "organisation" || to === "person")) {
    return <CoreRecordEditor to={to} field={field} value={value} onChange={onChange} id={id} />;
  }
  return <ExtensionRelationEditor field={field} value={value} onChange={onChange} id={id} />;
}

/** One person or organisation, picked by searching (there may be thousands). */
function CoreRecordEditor({
  to,
  field,
  value,
  onChange,
  id,
}: {
  to: "organisation" | "person";
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const current = typeof value === "string" ? value : null;
  const record = useOp(
    "record.get",
    { object: to, id: current ?? "" },
    { enabled: Boolean(current), staleTime: 60_000, retry: false },
  );
  return (
    <RecordPicker
      id={id}
      object={to}
      label={field.label}
      placeholder={to === "organisation" ? "Choose an organisation" : "Choose a person"}
      value={current ? { id: current, name: record.data?.title ?? current } : null}
      onChange={(picked) => onChange(picked?.id ?? null)}
    />
  );
}

function ExtensionRelationEditor({
  field,
  value,
  onChange,
  id,
}: {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const to = String(field.options?.to ?? "");
  const many = field.options?.many === true;
  const query = useOp("record.list", { object: to, limit: 200 }, { staleTime: 30_000 });
  const options = query.data?.items ?? [];
  if (many) {
    const selected = new Set((value as string[] | null) ?? []);
    return (
      <div className="grid max-h-40 gap-1 overflow-y-auto rounded-md border p-2" id={id}>
        {options.map((o) => (
          <div key={o.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              aria-label={o.title ?? o.id}
              checked={selected.has(o.id)}
              onCheckedChange={(on) => {
                const next = new Set(selected);
                if (on) next.add(o.id);
                else next.delete(o.id);
                onChange(next.size ? [...next] : null);
              }}
            />
            <span aria-hidden>{o.title ?? o.id}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <Select
      value={(value as string | null) ?? NONE}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="None" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>None</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.title ?? o.id}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function UserEditor({
  value,
  onChange,
  id,
}: {
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const users = useUsers();
  return (
    <Select
      value={(value as string | null) ?? NONE}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Nobody" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Nobody</SelectItem>
        {users.map((u) => (
          <SelectItem key={u.id} value={u.id}>
            {u.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface ChoiceEditorProps {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  multiple: boolean;
  id?: string;
  object?: string;
}

/** A select or multi-select: every option when few, a search when many (U5). */
function ChoiceEditor(props: ChoiceEditorProps) {
  if (props.object && props.field.options?.editableOptions) {
    return <AddableChoiceEditor {...props} object={props.object} />;
  }
  return <ChoicePicker {...props} />;
}

/**
 * A field whose options the business keeps: an admin (fieldOptions.add needs extensions:manage)
 * adds a missing one from the picker, and it is picked (U4, U17, U18). The host appends it to the
 * stored list, so an edit another admin made since this form loaded stays. Others are told who
 * can add one.
 */
function AddableChoiceEditor(props: ChoiceEditorProps & { object: string }) {
  const { isAdmin } = useRouteContext({ from: "/_app" });
  const save = useOpMutation("fieldOptions.add", { invalidates: ["schema.", "record."] });
  const { field, object, multiple, value, onChange } = props;
  async function add(option: { value: string; label: string }) {
    let result: Awaited<ReturnType<typeof save.mutateAsync>>;
    try {
      result = await save.mutateAsync({ object, field: field.name, label: option.label });
    } catch (error) {
      const message = errorMessage(error);
      toast.error(message);
      throw new Error(message);
    }
    const picked = result.option.value;
    if (multiple) {
      const current = Array.isArray(value) ? (value as string[]) : [];
      onChange(current.includes(picked) ? current : [...current, picked]);
    } else {
      onChange(picked);
    }
    toast.success(
      result.added
        ? `Added “${result.option.label}” to ${field.label}`
        : `“${result.option.label}” was already in ${field.label}; picked it`,
    );
  }
  return (
    <ChoicePicker
      {...props}
      {...(isAdmin ? { onAdd: add } : { addHint: `An admin can add it to ${field.label}.` })}
    />
  );
}

function ChoicePicker({
  field,
  value,
  onChange,
  multiple,
  id,
  onAdd,
  addHint,
}: ChoiceEditorProps & { onAdd?: AddOption; addHint?: string }) {
  const options = choices(field);
  if (multiple) {
    return (
      <MultiOptionPicker
        id={id}
        label={field.label}
        options={options}
        value={Array.isArray(value) ? (value as string[]) : []}
        onChange={onChange}
        onAdd={onAdd}
        addHint={addHint}
      />
    );
  }
  return (
    <SingleOptionPicker
      id={id}
      label={field.label}
      options={options}
      value={typeof value === "string" ? value : null}
      onChange={onChange}
      onAdd={onAdd}
      addHint={addHint}
    />
  );
}

function toLocalInput(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

/**
 * An input for a writable field. `onChange` receives the API value (null clears). `object` is the
 * record's object: given (a record's form), an admin can add to a field's editable options from
 * its picker (U4); left out (a rule's condition, a test value), the options are only picked.
 */
export function FieldEditor({
  field,
  value,
  onChange,
  id,
  object,
}: {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
  object?: string;
}) {
  const kind = widgetOf(field).edit;
  const text = (v: string) => onChange(v === "" ? null : v);
  switch (kind) {
    case null:
    case "formula":
      return <FieldDisplay field={field} value={value} />;
    case "richText":
      return <RichTextEditor id={id} value={value} onChange={onChange} />;
    case "image":
      return <ImageFieldEditor id={id} value={value} onChange={onChange} />;
    case "video":
      return <VideoFieldEditor id={id} value={value} onChange={onChange} />;
    case "textarea":
      return (
        <Textarea id={id} value={(value as string) ?? ""} onChange={(e) => text(e.target.value)} />
      );
    case "number":
    case "currency":
    case "percent":
      if (formatOf(field) === "timeOfDay") {
        return (
          <Input
            id={id}
            type="time"
            value={typeof value === "number" ? timeInputOf(value) : ""}
            onChange={(e) => onChange(minutesOf(e.target.value))}
          />
        );
      }
      if (formatOf(field) === "weekday") {
        return (
          <Select
            value={typeof value === "number" ? String(value) : NONE}
            onValueChange={(v) => onChange(v === NONE ? null : Number(v))}
          >
            <SelectTrigger id={id} className="w-full">
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>None</SelectItem>
              {WEEKDAY_NAMES.map((name, i) => (
                <SelectItem key={name} value={String(i + 1)}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }
      return (
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
      );
    case "date":
      return (
        <Input
          id={id}
          type="date"
          value={(value as string) ?? ""}
          onChange={(e) => text(e.target.value)}
        />
      );
    case "datetime":
      return (
        <Input
          id={id}
          type="datetime-local"
          value={toLocalInput(value)}
          onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
        />
      );
    case "checkbox":
      return (
        <Checkbox
          id={id}
          checked={value === true}
          onCheckedChange={(on) => onChange(on === true)}
        />
      );
    case "select":
    case "multiSelect":
      return (
        <ChoiceEditor
          field={field}
          value={value}
          onChange={onChange}
          multiple={kind === "multiSelect"}
          {...(id ? { id } : {})}
          {...(object ? { object } : {})}
        />
      );
    case "relation":
      return (
        <RelationEditor field={field} value={value} onChange={onChange} {...(id ? { id } : {})} />
      );
    case "user":
      return <UserEditor value={value} onChange={onChange} {...(id ? { id } : {})} />;
    case "checklist":
      return <ChecklistEditor value={value} onChange={onChange} {...(id ? { id } : {})} />;
    case "email":
      return (
        <Input
          id={id}
          type="email"
          value={(value as string) ?? ""}
          onChange={(e) => text(e.target.value)}
        />
      );
    case "url":
      return (
        <Input
          id={id}
          type="url"
          value={(value as string) ?? ""}
          onChange={(e) => text(e.target.value)}
        />
      );
    case "phone":
      return (
        <Input
          id={id}
          type="tel"
          value={(value as string) ?? ""}
          onChange={(e) => text(e.target.value)}
        />
      );
    default:
      return (
        <Input id={id} value={(value as string) ?? ""} onChange={(e) => text(e.target.value)} />
      );
  }
}
