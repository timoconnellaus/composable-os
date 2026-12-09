// What the person and organisation details cards share: a labelled value, the empty dash, the
// "Primary" radio on an email, phone or domain row, and the owner picker.
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { DetailItem } from "@composable-os/ui/components/record";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import type { ReactNode } from "react";
import { useUsers } from "#/lib/users-adapter";

/** A labelled value of a details card: packages/ui's DetailItem, a term and its value in the card's list. */
export function Item({ label, children }: { label: string; children: ReactNode }) {
  return <DetailItem label={label} value={children} className="min-w-0 break-words" />;
}

export const Empty = () => <span className="text-muted-foreground">—</span>;

export function PrimaryToggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    // One radio of its own per row: choosing it makes this row the primary one, and the rows'
    // own list keeps only one chosen.
    <RadioGroup value={checked ? "primary" : ""} onValueChange={onChange} className="flex">
      <FieldLabel className="flex items-center gap-1 text-xs text-muted-foreground">
        <RadioGroupItem value="primary" aria-label={label} />
        Primary
      </FieldLabel>
    </RadioGroup>
  );
}

const NO_OWNER = "__none__";

/** The owner field: any user, or none. A saved owner who is no longer listed stays choosable. */
export function OwnerField({
  id,
  saved,
  value,
  onChange,
}: {
  id: string;
  saved: string | null;
  value: string | null;
  onChange: (ownerId: string | null) => void;
}) {
  const owners = [...useUsers()];
  if (saved && !owners.some((u) => u.id === saved)) {
    owners.push({ id: saved, name: saved, email: "" });
  }
  return (
    <Field className="grid gap-1.5">
      <FieldLabel htmlFor={id}>Owner</FieldLabel>
      <Select
        value={value ?? NO_OWNER}
        onValueChange={(next) => onChange(next === NO_OWNER ? null : next)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_OWNER}>No owner</SelectItem>
          {owners.map((user) => (
            <SelectItem key={user.id} value={user.id}>
              {user.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
