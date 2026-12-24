import { Button } from "@composable-os/ui/components/button";
import { Label } from "@composable-os/ui/components/label";
import { Separator } from "@composable-os/ui/components/separator";
import { cn } from "@composable-os/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { PlusIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// Not shadcn's, and the one rule for a form's fields (screen standard E2, ADR 1317). A Field says
// its own `need`, and everything follows from that one setting:
//
//   <Form onSubmit={save}>
//     <Field need="required" missing="Add a first name">
//       <FieldLabel>First name</FieldLabel>
//       <Input name="given" />
//     </Field>
//     <Field need="optional">                       its label reads "Last name (optional)"
//       <FieldLabel>Last name</FieldLabel>
//       <Input name="family" />
//     </Field>
//     <Field need="optional" extra="Add email">     behind "+ Add email" until it holds a value
//       <FieldLabel>Email</FieldLabel>
//       <Input name="email" type="email" />
//     </Field>
//     <Button type="submit">Add</Button>            never disabled for a missing field
//   </Form>
//
// - the mark: only an optional field is marked, "(optional)" in grey after its label's words. A
//   required field has no mark and no asterisk; its control says `aria-required`.
// - an extra: an optional field a form rarely needs sits behind a small link until it is opened
//   or holds a value.
// - a missed field: pressing the Form's submit with a required field empty goes to the first one
//   and says under each what it needs (`missing`), tied to its control (`aria-describedby`,
//   `aria-invalid`). `onSubmit` runs only when nothing is missing.
//
// A Field with no `need` is not a question (a switch, a choice that always has a value): no mark,
// no check.

/** Whether a field must be filled. */
type Need = "required" | "optional";

/** The words that mark an optional field's label. */
const OPTIONAL = "(optional)";

interface FieldState {
  /** The id of the Field's control. */
  id: string | undefined;
  need: Need | undefined;
  /** Its `missing` words are showing. */
  invalid: boolean;
  /** The id of those words, while they show. */
  messageId: string | undefined;
}

// A Field names its control, so its FieldLabel is that control's label without an id written by
// hand (an Input, Textarea or SelectTrigger in the Field takes the id), and tells it what the
// field needs.
const FieldContext = createContext<FieldState | undefined>(undefined);

/** The id of the control of the Field this is in, if any. */
function useFieldId(): string | undefined {
  return useContext(FieldContext)?.id;
}

/**
 * What a control takes from the Field it is in: its id, and what a screen reader hears of the
 * field's need (`aria-required`) and of its `missing` words while they show (`aria-invalid`,
 * `aria-describedby`). Input, Textarea, SelectTrigger and RadioGroup spread it; a control of a
 * screen's own does the same. An attribute the screen gives the control wins.
 */
function useFieldControl(): {
  id?: string;
  "aria-required"?: true;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
} {
  const field = useContext(FieldContext);
  if (!field) return {};
  return {
    ...(field.id ? { id: field.id } : {}),
    ...(field.need === "required" ? { "aria-required": true as const } : {}),
    ...(field.invalid ? { "aria-invalid": true as const } : {}),
    ...(field.messageId ? { "aria-describedby": field.messageId } : {}),
  };
}

/**
 * Ends the Field's naming for what it holds: a group of choices (a RadioGroup) is not the Field's
 * one control, and each choice's FieldLabel labels the item it wraps, not the Field's id. A
 * screen wraps a group of tick boxes in it too ("choose at least one"), so no one box says it
 * must be ticked; the Field is then given `empty`.
 */
function WithoutFieldId({ children }: { children: React.ReactNode }) {
  return <FieldContext.Provider value={undefined}>{children}</FieldContext.Provider>;
}

/** What a Form asks of each Field in it. */
interface FormField {
  element(): HTMLElement | null;
  /** True when it is required and empty; its words show from then until it is filled. */
  check(): boolean;
  focus(): void;
}

const FormContext = createContext<Set<FormField> | undefined>(undefined);

/** What a Field reads to tell whether it holds a value: the first of these inside it. */
const CONTROL =
  "[data-field-value], input:not([type=hidden]), textarea, select, [role=combobox], [role=radiogroup], [role=checkbox]";

/**
 * Whether the control in `field` is empty, read from the page: a text box with nothing but
 * spaces, a select on its placeholder (or its `none`), a group of choices with none chosen, a
 * tick box not ticked, a file input with no file. A control of a screen's own says it as
 * `data-field-value="empty"` (or `"filled"`). Null when the field holds nothing this can read:
 * the Field is then given `empty`.
 */
function controlEmpty(field: HTMLElement | null): boolean | null {
  const control = field?.querySelector<HTMLElement>(CONTROL);
  if (!control) return null;
  const said = control.getAttribute("data-field-value");
  if (said !== null) return said === "empty";
  const kind = control.getAttribute("role");
  if (kind === "radiogroup")
    return !control.querySelector('[aria-checked="true"], input[type=radio]:checked');
  if (kind === "checkbox") return control.getAttribute("aria-checked") !== "true";
  if (kind === "combobox" && !(control instanceof HTMLInputElement))
    return control.hasAttribute("data-placeholder") || control.hasAttribute("data-empty");
  if (control instanceof HTMLInputElement) {
    if (control.type === "checkbox" || control.type === "radio") {
      const group = field?.querySelectorAll<HTMLInputElement>(`input[type=${control.type}]`);
      return ![...(group ?? [])].some((input) => input.checked);
    }
    if (control.type === "file") return !control.files?.length;
  }
  return (control as HTMLInputElement).value.trim() === "";
}

/** Puts the caret in the Field's control: the first thing in it that takes focus. */
function focusControl(field: HTMLElement | null) {
  const control = field?.querySelector<HTMLElement>(
    "input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex='-1'])",
  );
  field?.scrollIntoView?.({ block: "center" });
  control?.focus();
}

/**
 * A form whose submit is never held back for a missing field: pressing it with a required Field
 * empty goes to the first one, and each says what it needs. `onSubmit` runs only when nothing is
 * missing. A button outside it submits it by the form's `id` (`<Button type="submit" form={id}>`).
 */
function Form({ onSubmit, ...props }: React.ComponentProps<"form">) {
  const [fields] = useState(() => new Set<FormField>());
  return (
    <FormContext.Provider value={fields}>
      <form
        data-slot="form"
        onSubmit={(event) => {
          // A form inside this one (a dialog drawn from here) is not this form's to check.
          if (event.target !== event.currentTarget) return onSubmit?.(event);
          const missing = [...fields]
            .filter((field) => field.check())
            .sort((a, b) => {
              const [first, second] = [a.element(), b.element()];
              if (!first || !second) return 0;
              return first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
                ? -1
                : 1;
            });
          if (missing.length) {
            event.preventDefault();
            missing[0]?.focus();
            return;
          }
          onSubmit?.(event);
        }}
        {...props}
      />
    </FormContext.Provider>
  );
}

function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return (
    <fieldset
      data-slot="field-set"
      className={cn(
        "flex flex-col gap-6",
        "has-[>[data-slot=checkbox-group]]:gap-3 has-[>[data-slot=radio-group]]:gap-3",
        className,
      )}
      {...props}
    />
  );
}

function FieldLegend({
  className,
  variant = "legend",
  ...props
}: React.ComponentProps<"legend"> & { variant?: "legend" | "label" }) {
  return (
    <legend
      data-slot="field-legend"
      data-variant={variant}
      className={cn(
        "mb-3 font-medium",
        "data-[variant=legend]:text-base data-[variant=legend]:font-semibold",
        "data-[variant=label]:text-sm",
        className,
      )}
      {...props}
    />
  );
}

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-group"
      className={cn(
        "group/field-group @container/field-group flex w-full flex-col gap-7 data-[slot=checkbox-group]:gap-3 [&>[data-slot=field-group]]:gap-4",
        // Extras still behind their links sit as one short list.
        "[&>[data-slot=field-extra]+[hidden]+[data-slot=field-extra]]:-mt-4",
        className,
      )}
      {...props}
    />
  );
}

// Not shadcn's: an invalid field keeps its label's colour (the library's FieldLabel invalid=true);
// its control's border and its FieldError say what is wrong.
const fieldVariants = cva("group/field flex w-full gap-3", {
  variants: {
    orientation: {
      vertical: ["flex-col [&>*]:w-full [&>.sr-only]:w-auto"],
      horizontal: [
        "flex-row items-center data-[invalid=true]:flex-wrap",
        "[&>[data-slot=field-label]]:flex-auto",
        "has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      ],
    },
  },
  defaultVariants: {
    orientation: "vertical",
  },
});

/**
 * What a Field needs of the person. A required one carries the words shown when it is missed, in
 * plain words for what to do ("Add a mobile number", "Choose a class").
 */
type FieldNeedProps =
  | { need: "required"; missing: string }
  | { need?: "optional" | undefined; missing?: string | undefined };

function Field({
  className,
  orientation = "vertical",
  need,
  missing,
  empty,
  extra,
  children,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof fieldVariants> &
  FieldNeedProps & {
    /**
     * Whether it holds no value, for a control the Field cannot read from the page (a picker of
     * the screen's own). Left out, the Field reads its control (`controlEmpty`).
     */
    empty?: boolean | undefined;
    /**
     * For an optional field a form rarely needs: the words of the link it sits behind ("Add
     * email", drawn "+ Add email"). It is shown once opened, or when it holds a value.
     */
    extra?: string | undefined;
  }) {
  const id = useId();
  const messageId = `${id}-missing`;
  const ref = useRef<HTMLDivElement>(null);
  const form = useContext(FormContext);
  // Missed at a submit, and not filled since.
  const [missed, setMissed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [pressed, setPressed] = useState(false);
  const required = need === "required";
  const isEmpty = () => empty ?? controlEmpty(ref.current) ?? false;
  const invalid = required && missed && empty !== false;
  const open = extra === undefined || opened || empty === false;

  // The newest of these, for the Form and the listeners below.
  const latest = useRef({ required, isEmpty });
  latest.current = { required, isEmpty };

  useEffect(() => {
    if (!form) return;
    const entry: FormField = {
      element: () => ref.current,
      check: () => {
        const now = latest.current.required && latest.current.isEmpty();
        setMissed(now);
        return now;
      },
      focus: () => focusControl(ref.current),
    };
    form.add(entry);
    return () => {
      form.delete(entry);
    };
  }, [form]);

  // Its words go when it is filled: seen as the screen draws again, and as it is typed in or
  // chosen (a field the screen does not hold the value of).
  useEffect(() => {
    if (missed && !latest.current.isEmpty()) setMissed(false);
  });
  // Heard through React, after the control's own handler: a listener on the element would draw
  // the field again before a screen that holds the value had it, and wipe what was typed.
  const filled = () => {
    if (missed && !latest.current.isEmpty()) setMissed(false);
  };

  // An extra that holds a value is shown, whenever the value arrives.
  useLayoutEffect(() => {
    if (
      extra !== undefined &&
      !opened &&
      empty === undefined &&
      controlEmpty(ref.current) === false
    )
      setOpened(true);
  });
  // Opened by its link: the caret goes to its control.
  useEffect(() => {
    if (!pressed) return;
    setPressed(false);
    focusControl(ref.current);
  }, [pressed]);

  const state = useMemo<FieldState>(
    () => ({ id, need, invalid, messageId: invalid ? messageId : undefined }),
    [id, need, invalid, messageId],
  );
  return (
    <FieldContext.Provider value={state}>
      {open ? null : (
        <Button
          type="button"
          variant="link"
          data-slot="field-extra"
          className="h-auto w-fit justify-start gap-1 self-start p-0 max-sm:min-h-11 pointer-coarse:min-h-11"
          onClick={() => {
            setOpened(true);
            setPressed(true);
          }}
        >
          <PlusIcon aria-hidden="true" />
          {extra}
        </Button>
      )}
      <div
        ref={ref}
        role="group"
        data-slot="field"
        data-orientation={orientation}
        data-need={need}
        data-invalid={invalid || undefined}
        // A group of choices has no one control to say its words: the group says them.
        aria-describedby={invalid ? messageId : undefined}
        hidden={!open}
        className={cn(fieldVariants({ orientation }), className, !open && "hidden")}
        {...props}
        onInput={(event) => {
          props.onInput?.(event);
          filled();
        }}
        onChange={(event) => {
          props.onChange?.(event);
          filled();
        }}
      >
        {children}
        {invalid ? (
          // Not an alert: the caret has gone to the first missed field, whose control reads
          // these words as its description; a field further down says its own when reached.
          <p
            id={messageId}
            data-slot="field-error"
            className="basis-full text-sm font-normal text-destructive"
          >
            {missing}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}

/** The mark of an optional field, after its label's words; a required field has none. */
function OptionalMark() {
  const field = useContext(FieldContext);
  if (field?.need !== "optional") return null;
  return (
    <>
      {" "}
      <span data-slot="field-optional" className="-ml-1 font-normal text-muted-foreground">
        {OPTIONAL}
      </span>
    </>
  );
}

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn(
        // Not upstream's: a description over an error keeps the column's gap (upstream pulls a
        // description up to a control that follows it, which this column never holds).
        "group/field-content flex flex-1 flex-col gap-1.5 leading-snug [&>[data-slot=field-description]]:mt-0",
        className,
      )}
      {...props}
    />
  );
}

function FieldLabel({
  className,
  htmlFor,
  children,
  ...props
}: React.ComponentProps<typeof Label>) {
  const fieldId = useFieldId();
  return (
    <Label
      data-slot="field-label"
      htmlFor={htmlFor ?? fieldId}
      className={cn(
        "group/field-label peer/field-label flex w-fit gap-2 leading-snug group-data-[disabled=true]/field:opacity-50",
        "has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col has-[>[data-slot=field]]:rounded-md has-[>[data-slot=field]]:border [&>*]:data-[slot=field]:p-4",
        "has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5 dark:has-data-[state=checked]:bg-primary/10",
        className,
      )}
      {...props}
    >
      {children}
      <OptionalMark />
    </Label>
  );
}

function FieldTitle({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-label"
      className={cn(
        "flex w-fit items-center gap-2 text-sm leading-snug font-medium group-data-[disabled=true]/field:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
      <OptionalMark />
    </div>
  );
}

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn(
        "text-sm leading-5 font-normal text-muted-foreground group-has-[[data-orientation=horizontal]]/field:text-balance",
        "last:mt-0 nth-last-2:-mt-1 [[data-variant=legend]+&]:-mt-1.5",
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary-ink",
        className,
      )}
      {...props}
    />
  );
}

function FieldSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  children?: React.ReactNode;
}) {
  return (
    <div
      data-slot="field-separator"
      data-content={!!children}
      className={cn(
        "relative -my-2 h-5 text-sm group-data-[variant=outline]/field-group:-mb-2",
        className,
      )}
      {...props}
    >
      <Separator className="absolute inset-0 top-1/2" />
      {children && (
        <span
          className="relative mx-auto block w-fit bg-background px-2 text-muted-foreground"
          data-slot="field-separator-content"
        >
          {children}
        </span>
      )}
    </div>
  );
}

function FieldError({
  className,
  children,
  errors,
  ...props
}: React.ComponentProps<"div"> & {
  errors?: Array<{ message?: string } | undefined>;
}) {
  const content = useMemo(() => {
    if (children) {
      return children;
    }

    if (!errors?.length) {
      return null;
    }

    const uniqueErrors = [...new Map(errors.map((error) => [error?.message, error])).values()];

    if (uniqueErrors?.length === 1) {
      return uniqueErrors[0]?.message;
    }

    return (
      <ul className="ml-4 flex list-disc flex-col gap-1">
        {uniqueErrors.map(
          (error) => error?.message && <li key={error.message}>{error.message}</li>,
        )}
      </ul>
    );
  }, [children, errors]);

  if (!content) {
    return null;
  }

  return (
    <div
      role="alert"
      data-slot="field-error"
      className={cn("text-sm font-normal text-destructive", className)}
      {...props}
    >
      {content}
    </div>
  );
}

export {
  controlEmpty,
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
  Form,
  type Need,
  OPTIONAL,
  useFieldControl,
  useFieldId,
  WithoutFieldId,
};
