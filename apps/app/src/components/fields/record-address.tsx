// A record's address in a form drawn from its object (ADR 1690): a text field with the `address`
// format is the first line, and the fields it names are the other parts. The form draws the one
// address field for all of them, in the first line's place, and leaves the named fields out.
import { AddressField, type AddressValue } from "@composable-os/ui/components/address-field";
import { ADDRESS_RULES, addressLookup } from "#/lib/address-lookup";
import { useBusinessPlace } from "#/lib/business-place";
import type { FieldInfo } from "#/lib/schema";

const PARTS = ["line2", "city", "region", "postalCode", "country"] as const;
type Part = (typeof PARTS)[number];

/** The fields that hold an address's other parts, when `field` is an address's first line. */
export function addressPartsOf(field: FieldInfo): Partial<Record<Part, string>> | null {
  if (field.options?.format !== "address") return null;
  return (field.options.addressFields as Partial<Record<Part, string>> | undefined) ?? {};
}

/** The names of the fields that an address among `fields` draws itself: left out of the form. */
export function addressMembers(fields: readonly FieldInfo[]): ReadonlySet<string> {
  return new Set(fields.flatMap((field) => Object.values(addressPartsOf(field) ?? {})));
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function RecordAddress({
  field,
  values,
  onChange,
  required,
}: {
  /** The address's first line. */
  field: FieldInfo;
  values: Record<string, unknown>;
  /** The fields that changed, by name; "" is written as null. */
  onChange: (patch: Record<string, unknown>) => void;
  required?: boolean;
}) {
  const { likelyCountry } = useBusinessPlace();
  const parts = addressPartsOf(field) ?? {};
  const value: AddressValue = {
    line1: text(values[field.name]),
    line2: parts.line2 ? text(values[parts.line2]) : "",
    city: parts.city ? text(values[parts.city]) : "",
    region: parts.region ? text(values[parts.region]) : "",
    postalCode: parts.postalCode ? text(values[parts.postalCode]) : "",
    country: parts.country ? text(values[parts.country]) : "",
  };
  return (
    <AddressField
      legend={field.label}
      need={required ? "required" : "optional"}
      value={value}
      without={PARTS.filter((part) => !parts[part])}
      rules={ADDRESS_RULES}
      lookup={addressLookup}
      businessCountry={likelyCountry}
      onValueChange={(next) => {
        const patch: Record<string, unknown> = {};
        if (next.line1 !== value.line1) patch[field.name] = next.line1 || null;
        for (const part of PARTS) {
          const name = parts[part];
          if (name && next[part] !== value[part]) patch[name] = next[part] || null;
        }
        if (Object.keys(patch).length) onChange(patch);
      }}
    />
  );
}
