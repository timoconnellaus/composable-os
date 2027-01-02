// Display and edit widgets for every extension field type (ADR 0023), picked by the field-type
// registry's widget descriptor (`FIELD_TYPE_REGISTRY[type].widget`) and the field's declared
// `format` (a clock time, a weekday, an order). Nothing of the machinery shows (U14): a formula
// shows its value only, a document its summary in words, never its JSON. Selects and
// multi-selects use the option pickers (option-picker.tsx): all options when few, a search when
// many, and an admin's "Add" (U4, U5). A value with a known set is picked, never typed (ADR 0023,
// amended 2026-12-01): a time zone and a country by searching their names, the business's first;
// a state from its country's list; a postcode typed, checked against its country's format.

import { formatMajor } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import {
  COUNTRY_CODES,
  FIELD_TYPE_REGISTRY,
  postcodeProblem,
  postcodeRuleOf,
  REGION_NAMES,
  reasonWords,
  regionNamesOf,
} from "@composable-os/core/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { FieldDescription, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  CountryPicker,
  PostcodeInput,
  RegionInput,
  TimeZonePicker,
} from "@composable-os/ui/components/place-inputs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Textarea } from "@composable-os/ui/components/textarea";
import { areWeekDays, WeekdayButtons } from "@composable-os/ui/components/weekly-times";
import { countryName } from "@composable-os/ui/lib/places";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { HrefLink } from "#/components/href-link";
import { RecordPicker } from "#/components/record-picker";
import { useBusinessPlace } from "#/lib/business-place";
import {
  documentSummary,
  END_OF_DAY,
  formatDate,
  formatDateTime,
  formatNumberIn,
  formatTextIn,
  minutesOf,
  timeInputOf,
  WEEKDAY_NAMES,
} from "#/lib/format";
import { errorMessage, opKey, useOp, useOpMutation } from "#/lib/query";
import { recordTitle, recordTitleKey } from "#/lib/record-titles";
import { inputIn, momentFromInput, zoneWords } from "#/lib/record-zone";
import { richTextSummary } from "#/lib/rich-text-map";
import type { FieldInfo } from "#/lib/schema";
import { recordHref } from "#/lib/schema";
import { useUserLabel, useUsers } from "#/lib/users-adapter";
import { ImageFieldEditor } from "./media-picker.tsx";
import { type AddOption, MultiOptionPicker, SingleOptionPicker } from "./option-picker.tsx";
import { withAddedChoice } from "./option-picker-model.ts";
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
  return formatNumberIn(formatOf(field), value) ?? formatNumber(value, kind);
}

/** The deployment's base currency (Settings → General, ADR 0101). */
export function useBaseCurrency(): string {
  const settings = useOp("settings.get", {}, { staleTime: 5 * 60_000 });
  return settings.data?.baseCurrency ?? "USD";
}

/**
 * A currency field's value: in the field's own currency, else the base currency. Its code is said
 * only when it is not the base currency (`$99.00 USD`, issue #577).
 */
function CurrencyValue({ field, value }: { field: FieldInfo; value: number }) {
  const base = useBaseCurrency();
  const currency = (field.options?.currency as string | undefined) ?? base;
  return <>{formatMajor(value, currency, { among: [base] })}</>;
}

function formatNumber(value: number, kind: string): string {
  if (kind === "percent") return `${new Intl.NumberFormat("en").format(value)}%`;
  return new Intl.NumberFormat("en").format(value);
}

function RecordLink({ object, id, kept }: { object: string; id: string; kept?: string }) {
  // Read with the other cells' titles in one call (lib/record-titles.ts), not one per row.
  const query = useQuery({
    queryKey: recordTitleKey(object, id),
    queryFn: () => recordTitle(object, id),
    staleTime: 60_000,
    retry: false,
  });
  // Gone (or not this person's to read): its name as it was kept, never its id (U14).
  if (query.error) {
    return <span className="text-muted-foreground">{kept || "No longer here"}</span>;
  }
  return (
    <HrefLink href={recordHref(object, id)} className="hover:underline">
      {query.data?.trim() || kept || ""}
    </HrefLink>
  );
}

/**
 * A record of one of `objects` by its name: each is asked in turn (an id names one record of
 * one object), skipping objects this deployment does not have. Its id never shows (U14).
 */
function RecordAmong({ objects, id }: { objects: string[]; id: string }) {
  const schema = useOp("schema.objects", {}, { staleTime: 60_000 });
  if (!schema.data) return null;
  const known = objects.flatMap((name) => {
    const found = schema.data.objects.find((o) => o.name === name);
    return found ? [{ name, label: found.label }] : [];
  });
  return <RecordAmongFrom objects={known} id={id} />;
}

function RecordAmongFrom({
  objects,
  id,
}: {
  objects: { name: string; label: string }[];
  id: string;
}) {
  const [object, ...rest] = objects;
  const query = useOp(
    "record.get",
    { object: object?.name ?? "", id },
    { enabled: Boolean(object), staleTime: 60_000, retry: false },
  );
  // Gone, or of an object this deployment no longer has: said so, never its id.
  if (!object) return <span className="text-muted-foreground">No longer here</span>;
  if (query.isPending) return null;
  if (query.error) return <RecordAmongFrom objects={rest} id={id} />;
  return (
    <HrefLink href={recordHref(object.name, id)} className="hover:underline">
      {query.data?.title?.trim() || object.label}
    </HrefLink>
  );
}

/**
 * An upper bound's time (`timeOfDayEnd`): a time of day, or the end of the day (1440). 00:00
 * typed here means the end of the day, since nothing starts before midnight at the day's start.
 */
function EndTimeEditor({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const atEnd = value === 1440;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input
        id={id}
        type="time"
        className="w-36"
        disabled={atEnd}
        value={typeof value === "number" && !atEnd ? timeInputOf(value) : ""}
        onChange={(e) => {
          const minutes = minutesOf(e.target.value);
          onChange(minutes === 0 ? 1440 : minutes);
        }}
      />
      <div className="flex items-center gap-1.5 text-sm">
        <Checkbox
          id={id ? `${id}-end` : undefined}
          checked={atEnd}
          onCheckedChange={(on) => onChange(on === true ? 1440 : null)}
        />
        <FieldLabel htmlFor={id ? `${id}-end` : undefined}>{END_OF_DAY}</FieldLabel>
      </div>
    </div>
  );
}

function UserName({ id, kept }: { id: string; kept?: string }) {
  const users = useUsers();
  const label = useUserLabel();
  // An account no longer here reads as its name as it was kept, never its id (U14).
  if (users.length && label(id) === id) return <>{kept || "A former staff member"}</>;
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
export function FieldDisplay({
  field,
  value,
  kept,
  zone,
}: {
  field: FieldInfo;
  value: unknown;
  /** The name a `snapshotOf` field kept for this one, shown once its user or record is gone. */
  kept?: string;
  /**
   * A datetime's zone on a record's page: the record's (COS-59), said when not the business's.
   * Left out (a list's cell), the moment is shown on this device.
   */
  zone?: string | null | undefined;
}) {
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
      return zone === undefined ? (
        <time dateTime={String(value)}>{formatDateTime(String(value))}</time>
      ) : (
        <ZonedDateTime value={String(value)} zone={zone} />
      );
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
            <RecordLink key={id} object={to} id={id} {...(kept ? { kept } : {})} />
          ))}
        </span>
      );
    }
    case "user":
      return <UserName id={String(value)} {...(kept ? { kept } : {})} />;
    case "checklist":
      return <ChecklistName id={String(value)} />;
    case "country":
      // Its name; a value typed before the field had a list, as it was typed.
      return <>{/^[A-Z]{2}$/.test(String(value)) ? countryName(String(value)) : String(value)}</>;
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
      // The id of a record of one of several objects (a membership or a pass): its name.
      if (formatOf(field) === "record") {
        return (
          <RecordAmong
            objects={(field.options?.refersTo as string[] | undefined) ?? []}
            id={String(value)}
          />
        );
      }
      // A time of day kept as `HH:MM` (a series' start time, COS-61): as a clock time.
      if (formatOf(field) === "timeOfDay") return <>{formatTextIn("timeOfDay", String(value))}</>;
      // A reason code the host wrote (`no_uses_left`): in words.
      if (formatOf(field) === "reason") return <>{reasonWords(String(value))}</>;
      // A state or region by its code (`NSW`): its name where its country's list is known.
      if (formatOf(field) === "region") return <RegionName code={String(value)} />;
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

/** A region's name (`New South Wales` for `NSW`), from whichever country's list holds the code. */
function RegionName({ code }: { code: string }) {
  const { likelyCountry } = useBusinessPlace();
  const lists = Object.entries(REGION_NAMES);
  const named =
    (likelyCountry ? REGION_NAMES[likelyCountry]?.[code] : undefined) ??
    lists.map(([, names]) => names[code]).find(Boolean);
  return <>{named ?? code}</>;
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
  where,
}: {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
  where?: Record<string, unknown> | undefined;
}) {
  const to = String(field.options?.to ?? "");
  const many = field.options?.many === true;
  if (!many && (to === "organisation" || to === "person")) {
    return <CoreRecordEditor to={to} field={field} value={value} onChange={onChange} id={id} />;
  }
  return (
    <ExtensionRelationEditor
      field={field}
      value={value}
      onChange={onChange}
      id={id}
      where={where}
    />
  );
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
  where,
}: {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
  /**
   * Narrows the choices to records whose fields hold these values (a form's `byHand.narrow`,
   * ADR 1050): a ticket's types, to the event picked. Empty until each value is picked.
   */
  where?: Record<string, unknown> | undefined;
}) {
  const to = String(field.options?.to ?? "");
  const many = field.options?.many === true;
  const narrowed = Object.entries(where ?? {});
  const waiting = narrowed.some(([, v]) => v === null || v === undefined || v === "");
  const filter =
    narrowed.length === 0
      ? undefined
      : narrowed.length === 1
        ? { field: narrowed[0]?.[0] ?? "", op: "eq" as const, value: narrowed[0]?.[1] }
        : { and: narrowed.map(([f, v]) => ({ field: f, op: "eq" as const, value: v })) };
  const query = useOp(
    "record.list",
    { object: to, limit: 200, ...(filter ? { filter } : {}) },
    { staleTime: 30_000, enabled: !waiting },
  );
  const options = waiting ? [] : (query.data?.items ?? []);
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
      disabled={waiting}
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
  /** The only values offered (a state's moves, ADR 1050), else every option. */
  only?: readonly string[] | undefined;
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
  const client = useQueryClient();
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
    // The record shows it by its label at once, before the schema is read again.
    client.setQueryData<CoreOutput<"schema.objects">>(opKey("schema.objects", {}), (schema) =>
      schema ? withAddedChoice(schema, object, field.name, result.option) : schema,
    );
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
  only,
}: ChoiceEditorProps & { onAdd?: AddOption; addHint?: string }) {
  const all = choices(field);
  const options = only ? all.filter((c) => only.includes(c.value)) : all;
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

/**
 * A moment on a record's page in the record's zone (COS-59), with the zone said when it is not the
 * business's: `2 Mar 2027, 6:30 am (Bangkok time)`. The business's zone while the record's is not
 * yet known.
 */
function ZonedDateTime({ value, zone }: { value: string; zone: string | null }) {
  const business = useBusinessPlace().zone;
  const shown = zone ?? business;
  return (
    <time dateTime={value}>
      {formatDateTime(value, shown)}
      {shown && business && shown !== business && (
        <span className="text-muted-foreground"> ({zoneWords(shown)})</span>
      )}
    </time>
  );
}

/**
 * A date and time entered on the clock of `zone` (the record's, COS-59), never the device's: the
 * business's when none is given. A quiet line names the zone when it is not the business's.
 */
function DateTimeEditor({
  id,
  value,
  onChange,
  zone,
}: {
  id?: string | undefined;
  value: unknown;
  onChange: (value: unknown) => void;
  zone: string | null | undefined;
}) {
  const business = useBusinessPlace().zone;
  const shown = zone ?? business;
  return (
    <>
      <Input
        id={id}
        type="datetime-local"
        disabled={!shown}
        value={shown ? inputIn(value, shown) : ""}
        onChange={(e) => {
          if (!shown) return;
          onChange(e.target.value ? momentFromInput(e.target.value, shown) : null);
        }}
      />
      {shown && business && shown !== business && (
        <FieldDescription data-testid={id ? `${id}-zone` : undefined}>
          {zoneWords(shown)}
        </FieldDescription>
      )}
    </>
  );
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
  values,
  where,
  only,
  zone,
}: {
  field: FieldInfo;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
  object?: string;
  /** The rest of the form's values: a state or postcode reads its country from them. */
  values?: Record<string, unknown>;
  /** A relation's choices narrowed by other values of the form (ADR 1050). */
  where?: Record<string, unknown> | undefined;
  /** A select's only values offered (the states a record may move to, ADR 1050). */
  only?: readonly string[] | undefined;
  /**
   * A datetime's zone: the record's (COS-59, `useRecordZones`). Null while it is read; left out,
   * the business's.
   */
  zone?: string | null | undefined;
}) {
  const kind = widgetOf(field).edit;
  const text = (v: string) => onChange(v === "" ? null : v);
  // A record's id is chosen by the host or a pack's screen, never typed: shown by its name.
  if (formatOf(field) === "record") return <FieldDisplay field={field} value={value} />;
  const format = formatOf(field);
  if (kind === "text" && (format === "region" || format === "postcode")) {
    const countryField = field.options?.countryField as string | undefined;
    const raw = countryField ? values?.[countryField] : undefined;
    return (
      <PlaceTextEditor
        id={id}
        format={format}
        label={field.label}
        country={typeof raw === "string" && raw ? raw : null}
        value={typeof value === "string" ? value : null}
        onChange={onChange}
      />
    );
  }
  // A time of day kept as `HH:MM` text (a series' start time, COS-61): the time picker, whose
  // value is that same `HH:MM`.
  if (kind === "text" && format === "timeOfDay") {
    return (
      <Input
        id={id}
        type="time"
        className="w-36"
        value={typeof value === "string" ? value : ""}
        onChange={(e) => text(e.target.value.slice(0, 5))}
      />
    );
  }
  switch (kind) {
    case "timezone":
      return (
        <ZoneEditor
          id={id}
          label={field.label}
          required={field.required === true}
          value={value}
          onChange={onChange}
        />
      );
    case "country":
      return (
        <CountryEditor
          id={id}
          label={field.label}
          required={field.required === true}
          value={value}
          onChange={onChange}
        />
      );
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
      if (formatOf(field) === "timeOfDayEnd") {
        return <EndTimeEditor id={id} value={value} onChange={onChange} />;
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
      return <DateTimeEditor id={id} value={value} onChange={onChange} zone={zone} />;
    case "checkbox":
      return (
        // A Field stretches what is straight inside it: the box is a box, not a bar.
        <div className="flex">
          <Checkbox
            id={id}
            checked={value === true}
            onCheckedChange={(on) => onChange(on === true)}
          />
        </div>
      );
    case "select":
    case "multiSelect":
      // The days of a week are picked as a row of buttons, never a list.
      if (kind === "multiSelect" && !only && areWeekDays(choices(field))) {
        return (
          <WeekdayButtons
            {...(id ? { id } : {})}
            label={field.label}
            className="max-w-100"
            value={Array.isArray(value) ? (value as string[]) : []}
            onChange={(days) => onChange(days.length ? days : null)}
          />
        );
      }
      return (
        <ChoiceEditor
          field={field}
          value={value}
          onChange={onChange}
          multiple={kind === "multiSelect"}
          only={only}
          {...(id ? { id } : {})}
          {...(object ? { object } : {})}
        />
      );
    case "relation":
      return (
        <RelationEditor
          field={field}
          value={value}
          onChange={onChange}
          where={where}
          {...(id ? { id } : {})}
        />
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

/** A time zone, picked by its place or country; empty means the business's (ADR 0460). */
function ZoneEditor({
  id,
  label,
  required,
  value,
  onChange,
}: {
  id?: string | undefined;
  label: string;
  required: boolean;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { zone } = useBusinessPlace();
  return (
    <TimeZonePicker
      id={id}
      label={label}
      value={typeof value === "string" ? value : null}
      onValueChange={onChange}
      businessZone={zone}
      allowEmpty={!required}
    />
  );
}

/** A country, picked by its name; an empty one on a new record is the business's when set. */
function CountryEditor({
  id,
  label,
  required,
  value,
  onChange,
}: {
  id?: string | undefined;
  label: string;
  required: boolean;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { country, likelyCountry } = useBusinessPlace();
  return (
    <CountryPicker
      id={id}
      label={label}
      countries={COUNTRY_CODES}
      value={typeof value === "string" ? value : null}
      onValueChange={onChange}
      businessCountry={likelyCountry}
      allowEmpty={!required}
      emptyLabel={country ? `Same as the business: ${countryName(country)}` : "None"}
    />
  );
}

/** A state or a postcode of the country beside it, checked as the host checks it. */
function PlaceTextEditor({
  id,
  format,
  label,
  country: picked,
  value,
  onChange,
}: {
  id?: string | undefined;
  format: "region" | "postcode";
  label: string;
  country: string | null;
  value: string | null;
  onChange: (value: unknown) => void;
}) {
  // No country yet (a new record): the business's, which the host fills in on create.
  const business = useBusinessPlace().country;
  const country = picked ?? business;
  if (format === "region") {
    return (
      <RegionInput
        id={id}
        label={label}
        country={country}
        regions={regionNamesOf(country)}
        value={value}
        onValueChange={onChange}
      />
    );
  }
  const rule = postcodeRuleOf(country);
  return (
    <PostcodeInput
      id={id}
      value={value}
      onValueChange={onChange}
      digits={rule?.digits ?? false}
      example={rule?.example}
      problem={value ? postcodeProblem(country, value) : null}
    />
  );
}
