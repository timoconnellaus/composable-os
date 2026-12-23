import { t } from "@composable-os/pack-jobs/messages";
import { type ComponentProps, useId } from "react";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

/** A person a form adds: who they are, over their first name and their last name. */
export function PersonName({
  title,
  need = "required",
  size = "default",
  firstInput,
  lastInput,
}: {
  /** Who the person is: Tenant, Landlord. */
  title: string;
  /** Whether the form needs this person at all; a last name is always optional. */
  need?: "required" | "optional";
  size?: "default" | "touch";
  firstInput?: Partial<ComponentProps<typeof Input>> | undefined;
  lastInput?: Partial<ComponentProps<typeof Input>> | undefined;
}) {
  const titleId = useId();
  const asks =
    need === "required"
      ? ({ need, missing: t("trade.person.firstName.missing") } as const)
      : ({ need } as const);
  const height = size === "touch" ? "h-11 self-stretch" : "h-9 self-stretch";
  return (
    <fieldset
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-1.5 items-start self-stretch"
    >
      <span id={titleId} className="text-sm font-medium leading-snug text-foreground">
        {title}
      </span>
      <div className="flex gap-3 items-start self-stretch">
        <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical" {...asks}>
          <FieldLabel>{t("trade.person.firstName")}</FieldLabel>
          <Input className={height} {...firstInput} />
        </Field>
        <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical" need="optional">
          <FieldLabel>{t("trade.person.lastName")}</FieldLabel>
          <Input className={height} {...lastInput} />
        </Field>
      </div>
    </fieldset>
  );
}
