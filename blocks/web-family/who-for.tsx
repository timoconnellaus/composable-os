// "Who is it for?" (stage 163), for the web: on every page that books, joins or buys, for someone
// with children on their account: Me, then each child by first name. Nothing with nobody else to
// choose. What the choice may do is the host's.
import { whoChoices } from "@composable-os/client";
import { useId } from "react";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export function WhoFor({
  people,
  value,
  onChange,
}: {
  /** The children they act for; the signed-in member is always "Me". */
  people: readonly { personId: string; name: string }[];
  /** A child's id; null: the member. */
  value: string | null;
  onChange: (personId: string | null) => void;
}) {
  const id = useId();
  if (!people.length) return null;
  const [me, ...children] = whoChoices(people);
  return (
    <Field className="max-w-sm gap-1.5">
      <FieldLabel htmlFor={id}>Who is it for?</FieldLabel>
      <Select value={value ?? ""} onValueChange={(next) => onChange(next || null)} none={me?.name}>
        <SelectTrigger id={id} className="max-md:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {children.map((child) => (
            <SelectItem key={child.personId} value={child.personId ?? ""}>
              {child.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
