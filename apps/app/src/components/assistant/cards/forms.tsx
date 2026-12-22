// Forms and input. A form's values go to one operation, so it is a change set where review applies;
// a choice answers the assistant as the person's message.
import type { FormField, FormSubmit } from "@composable-os/agent-a2ui";
import {
  type RendererProps,
  submitAction,
  useA2uiAction,
  useA2uiRunner,
} from "@composable-os/agent-a2ui/react";
import { missingWords } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Textarea } from "@composable-os/ui/components/textarea";
import { Toggle } from "@composable-os/ui/components/toggle";
import { cn } from "@composable-os/ui/lib/utils";
import { UploadIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { RecordPicker } from "#/components/record-picker";
import { useOp } from "#/lib/query";
import { ALL_USERS_INPUT } from "#/lib/users-adapter";
import { ActionButton, Body, CardLink, Footer, Frame, Header } from "./parts.tsx";

type Value = string | number | boolean | null;
type Values = Record<string, Value>;

export interface FormState {
  values: Values;
  set(name: string, value: Value): void;
}

const filled = (value: Value | undefined): value is NonNullable<Value> =>
  value !== null && value !== undefined && value !== "";

export function useFormValues(fields: readonly FormField[]): FormState {
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.value ?? null])),
  );
  return useMemo(
    () => ({
      values,
      set: (name, value) => setValues((current) => ({ ...current, [name]: value })),
    }),
    [values],
  );
}

/** What is sent: filled fields, with numbers as numbers. */
export function formValues(fields: readonly FormField[], values: Values): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (!filled(value)) continue;
    out[field.name] = field.kind === "number" || field.kind === "money" ? Number(value) : value;
  }
  return out;
}

/** Pick a user. It reads the list itself, so a card needs no page around it. */
function UserSelect({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: FormField;
  value: string;
  onChange: (value: string) => void;
}) {
  // The same read and cache entry as useUsers, which needs the /_app route a card may render outside.
  const users = useOp("user.list", ALL_USERS_INPUT, { staleTime: 60_000 });
  const known = users.data?.items ?? [];
  const current = value && !known.some((u) => u.id === value);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} size="sm" className="w-full min-w-0">
        <SelectValue placeholder={field.placeholder ?? "Choose someone"} />
      </SelectTrigger>
      <SelectContent>
        {current && <SelectItem value={value}>{field.valueLabel ?? value}</SelectItem>}
        {known.map((user) => (
          <SelectItem key={user.id} value={user.id}>
            {user.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Control({ field, form, id }: { field: FormField; form: FormState; id: string }) {
  const value = form.values[field.name] ?? null;
  const set = (next: Value) => form.set(field.name, next);
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  const common = { id, placeholder: field.placeholder };
  switch (field.kind) {
    case "textarea":
      return (
        <Textarea
          {...common}
          className="min-h-16 text-[13px]"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      );
    case "number":
    case "money":
      return (
        <Input
          {...common}
          className="h-8"
          type="number"
          inputMode="decimal"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      );
    case "date":
      return (
        <Input
          {...common}
          className="h-8"
          type="date"
          value={text.slice(0, 10)}
          onChange={(e) => set(e.target.value)}
        />
      );
    case "select":
      return (
        <Select value={text} onValueChange={set}>
          <SelectTrigger id={id} size="sm" className="w-full min-w-0">
            <SelectValue placeholder={field.placeholder ?? "Choose"} />
          </SelectTrigger>
          <SelectContent>
            {field.options?.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "user":
      return <UserSelect id={id} field={field} value={text} onChange={set} />;
    case "record":
      if (field.object === "person" || field.object === "organisation") {
        return (
          <RecordPicker
            id={id}
            object={field.object}
            label={field.label}
            placeholder={field.placeholder ?? `Choose ${field.label.toLowerCase()}`}
            value={value ? { id: String(value), name: field.valueLabel ?? String(value) } : null}
            onChange={(picked) => set(picked?.id ?? null)}
          />
        );
      }
      return <Input {...common} className="h-8" readOnly value={field.valueLabel ?? text} />;
    case "checkbox":
      return (
        <Checkbox id={id} checked={value === true} onCheckedChange={(next) => set(next === true)} />
      );
    default:
      return (
        <Input {...common} className="h-8" value={text} onChange={(e) => set(e.target.value)} />
      );
  }
}

/** The kinds whose value is picked from a set, so a missed one says "Choose …". */
const CHOSEN = new Set<FormField["kind"]>(["select", "user", "record"]);

/**
 * A card's fields, as the form its button sends (`<Button type="submit" form={id}>`): each field
 * says its need from the card's own `required` (screen standard E2), and `onSubmit` runs only
 * when no required field is empty.
 */
export function Fields({
  fields,
  form,
  id: formId,
  onSubmit,
}: {
  fields: readonly FormField[];
  form: FormState;
  id: string;
  onSubmit: () => void;
}) {
  const base = useId();
  return (
    <Form
      id={formId}
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {fields.map((field) => {
        const id = `${base}-${field.name}`;
        const box = field.kind === "checkbox";
        return (
          <Field
            key={field.name}
            // A tick box is neither required nor optional: it always has a value.
            need={box ? undefined : field.required ? "required" : "optional"}
            missing={missingWords(field.label, CHOSEN.has(field.kind) ? "choose" : "add")}
            empty={!filled(form.values[field.name])}
            orientation={box ? "horizontal" : "vertical"}
            className={cn(
              "grid min-w-0 gap-1",
              box && "flex flex-row-reverse items-center justify-end gap-2",
            )}
          >
            <FieldLabel htmlFor={id} className="text-xs">
              {field.label}
            </FieldLabel>
            <Control field={field} form={form} id={id} />
            {field.help && <p className="text-xs text-muted-foreground">{field.help}</p>}
          </Field>
        );
      })}
    </Form>
  );
}

function FormCard({
  type,
  title,
  text,
  fields,
  submit,
}: {
  type: string;
  title: string;
  text?: string | undefined;
  fields: readonly FormField[];
  submit: FormSubmit;
}) {
  const form = useFormValues(fields);
  const action = useA2uiAction(useMemo(() => submitAction(submit), [submit]));
  const done = action.status === "done";
  const formId = useId();
  return (
    <Frame type={type}>
      <Header title={title} subtitle={text} />
      <Body>
        <Fields
          fields={fields}
          form={form}
          id={formId}
          onSubmit={() => void action.run(formValues(fields, form.values))}
        />
      </Body>
      <Footer>
        <Button
          type="submit"
          form={formId}
          size="xs"
          className="max-md:h-8"
          disabled={action.status === "busy" || done}
        >
          {submit.label}
        </Button>
        {action.message && (
          <span
            role="status"
            className={cn(
              "text-xs",
              action.status === "failed" ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {action.message}
          </span>
        )}
      </Footer>
    </Frame>
  );
}

export function RecordFormComponent({ props }: RendererProps<"recordForm">) {
  return (
    <FormCard type="recordForm" title={props.title} fields={props.fields} submit={props.submit} />
  );
}

export function FormComponent({ props }: RendererProps<"form">) {
  return (
    <FormCard
      type="form"
      title={props.title}
      text={props.text}
      fields={props.fields}
      submit={props.submit}
    />
  );
}

export function ChoiceComponent({ props }: RendererProps<"choice">) {
  const run = useA2uiRunner();
  const [picked, setPicked] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const answer = (option: { label: string; reply?: string | undefined }) =>
    option.reply ?? option.label;

  function send(text: string) {
    setSent(true);
    void run({ kind: "reply", label: "Answer", text });
  }

  return (
    <Frame type="choice" className="grid gap-2 px-3 py-2.5">
      {props.question && <p>{props.question}</p>}
      <fieldset className="flex flex-wrap gap-1.5" aria-label={props.question ?? "Choices"}>
        {props.options.map((option) => {
          const on = picked.includes(option.label);
          const look =
            "h-auto max-w-full truncate rounded-full border px-3 py-1 text-[13px] font-normal hover:bg-accent disabled:opacity-60";
          // Several to pick: each is pressed on and off, then sent. One to pick: pressing sends it.
          return props.multiple ? (
            <Toggle
              key={option.label}
              disabled={sent}
              pressed={on}
              className={cn(
                look,
                "data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary",
              )}
              onPressedChange={() =>
                setPicked((current) =>
                  on ? current.filter((l) => l !== option.label) : [...current, option.label],
                )
              }
            >
              {option.label}
            </Toggle>
          ) : (
            <Button
              key={option.label}
              type="button"
              variant="ghost"
              disabled={sent}
              className={cn(
                look,
                on && "border-primary bg-primary text-primary-foreground hover:bg-primary",
              )}
              onClick={() => {
                setPicked([option.label]);
                send(answer(option));
              }}
            >
              {option.label}
            </Button>
          );
        })}
      </fieldset>
      {props.multiple && !sent && (
        <div>
          <Button
            size="xs"
            className="max-md:h-8"
            disabled={!picked.length}
            onClick={() =>
              send(
                props.options
                  .filter((o) => picked.includes(o.label))
                  .map(answer)
                  .join(", "),
              )
            }
          >
            Send
          </Button>
        </div>
      )}
    </Frame>
  );
}

export function ConfirmComponent({ props }: RendererProps<"confirm">) {
  const [cancelled, setCancelled] = useState(false);
  if (cancelled) {
    return (
      <Frame type="confirm" className="px-3 py-2.5 text-muted-foreground">
        Cancelled.
      </Frame>
    );
  }
  return (
    <Frame type="confirm" tone="blocked">
      <Header title={props.title} />
      <Body>
        <ul className="grid list-disc gap-0.5 pl-4 text-[13px]">
          {props.consequences.map((line) => (
            <li key={line} className="break-words">
              {line}
            </li>
          ))}
        </ul>
      </Body>
      <Footer>
        <ActionButton action={props.confirm} />
        <Button size="xs" variant="ghost" className="max-md:h-8" onClick={() => setCancelled(true)}>
          {props.cancelLabel}
        </Button>
      </Footer>
    </Frame>
  );
}

export function FileUploadComponent({ props }: RendererProps<"fileUpload">) {
  return (
    <Frame type="fileUpload">
      <Header title={props.title} subtitle={props.record?.label} />
      <Footer>
        <Button size="xs" variant="outline" className="max-md:h-8" asChild>
          <CardLink href={props.href}>
            <UploadIcon />
            Choose a file
          </CardLink>
        </Button>
        {props.accept && <span className="text-xs text-muted-foreground">{props.accept}</span>}
      </Footer>
    </Frame>
  );
}
