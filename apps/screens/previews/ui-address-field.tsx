import { useState } from "react";
import {
  AddressField,
  type AddressValue,
  openAddressRules,
} from "../../../blocks/ui-address-field/address-field.tsx";

export const width = 560;

/** The states and postcodes of the two countries the picture uses, as the host would give them. */
const rules = {
  ...openAddressRules(["AU", "NZ"]),
  regionNamesOf: (country: string | null | undefined): Record<string, string> | null =>
    country === "AU"
      ? { NSW: "New South Wales", QLD: "Queensland", VIC: "Victoria" }
      : country === "NZ"
        ? { AUK: "Auckland", WGN: "Wellington" }
        : null,
};

export default function Preview() {
  const [value, setValue] = useState<AddressValue>({
    line1: "12 Smith Street",
    line2: "",
    city: "Richmond",
    region: "VIC",
    postalCode: "3121",
    country: "AU",
  });
  return (
    <div className="p-4">
      <AddressField
        legend="Where is the job?"
        need="required"
        value={value}
        onValueChange={setValue}
        rules={rules}
        businessCountry="AU"
      />
    </div>
  );
}
