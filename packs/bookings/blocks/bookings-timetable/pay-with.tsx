// What pays for a class on the website, where it is opened (stage 182): only for someone who holds
// more than one thing that can. The one the host would use, whose uses end first, is picked already.
import { payOptionWords, type usePaying } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId } from "react";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export function PayWith({
  paying,
  zone,
}: {
  paying: ReturnType<typeof usePaying>;
  zone: string | null;
}) {
  const id = useId();
  if (!paying.chosen || !paying.options.length) return null;
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id}>{t("gym.payWith.label")}</FieldLabel>
      <Select value={paying.chosen.id} onValueChange={paying.pick}>
        <SelectTrigger id={id} className="w-full max-md:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {paying.options.map((one) => (
            <SelectItem key={one.id} value={one.id} className="max-md:min-h-11">
              {[one.title, payOptionWords(one, zone)].filter(Boolean).join(" · ")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
