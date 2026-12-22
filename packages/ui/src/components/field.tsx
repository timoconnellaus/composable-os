import { Label } from "@composable-os/ui/components/label";
import { Separator } from "@composable-os/ui/components/separator";
import { cn } from "@composable-os/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { createContext, useContext, useId, useMemo } from "react";

// Not shadcn's: a Field names its control, so its FieldLabel is that control's label without an
// id written by hand (an Input, Textarea or SelectTrigger in the Field takes the id).
const FieldIdContext = createContext<string | undefined>(undefined);

/** The id of the control of the Field this is in, if any. */
function useFieldId(): string | undefined {
  return useContext(FieldIdContext);
}

/**
 * Ends the Field's naming for what it holds: a group of choices (a RadioGroup) is not the Field's
 * one control, and each choice's FieldLabel labels the item it wraps, not the Field's id.
 */
function WithoutFieldId({ children }: { children: React.ReactNode }) {
  return <FieldIdContext.Provider value={undefined}>{children}</FieldIdContext.Provider>;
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
        "flex-row items-center",
        "[&>[data-slot=field-label]]:flex-auto",
        "has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      ],
    },
  },
  defaultVariants: {
    orientation: "vertical",
  },
});

function Field({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof fieldVariants>) {
  const id = useId();
  return (
    <FieldIdContext.Provider value={id}>
      <div
        role="group"
        data-slot="field"
        data-orientation={orientation}
        className={cn(fieldVariants({ orientation }), className)}
        {...props}
      />
    </FieldIdContext.Provider>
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

function FieldLabel({ className, htmlFor, ...props }: React.ComponentProps<typeof Label>) {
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
    />
  );
}

/**
 * Not shadcn's: whether a field must be filled, as a grey word after its label (screen standard
 * E2): `<FieldLabel>First name <FieldNeed need="required" /></FieldLabel>`. Every field of a form
 * says one or the other.
 */
function FieldNeed({
  need,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & { need: "required" | "optional" }) {
  return (
    <span
      data-slot="field-need"
      data-need={need}
      className={cn("font-normal text-muted-foreground text-xs", className)}
      {...props}
    >
      {need === "required" ? "Required" : "Optional"}
    </span>
  );
}

function FieldTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-label"
      className={cn(
        "flex w-fit items-center gap-2 text-sm leading-snug font-medium group-data-[disabled=true]/field:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn(
        "text-sm leading-5 font-normal text-muted-foreground group-has-[[data-orientation=horizontal]]/field:text-balance",
        "last:mt-0 nth-last-2:-mt-1 [[data-variant=legend]+&]:-mt-1.5",
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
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
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldNeed,
  FieldSeparator,
  FieldSet,
  FieldTitle,
  useFieldId,
  WithoutFieldId,
};
