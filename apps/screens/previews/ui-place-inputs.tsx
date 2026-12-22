import { useState } from "react";
import { Field, FieldLabel } from "../../../blocks/ui-field/field.tsx";
import {
  CountryPicker,
  PostcodeInput,
  RegionInput,
} from "../../../blocks/ui-place-inputs/place-inputs.tsx";

export const width = 400;

const STATES = { NSW: "New South Wales", QLD: "Queensland", VIC: "Victoria" };

export default function Preview() {
  const [country, setCountry] = useState<string | null>("AU");
  const [region, setRegion] = useState<string | null>("VIC");
  const [postcode, setPostcode] = useState<string | null>("3121");
  return (
    <div className="grid gap-3 p-4">
      <Field className="gap-1">
        <FieldLabel>Country</FieldLabel>
        <CountryPicker
          countries={["AU", "NZ", "GB"]}
          value={country}
          onValueChange={setCountry}
          businessCountry="AU"
        />
      </Field>
      <Field className="gap-1">
        <FieldLabel>State or region</FieldLabel>
        <RegionInput
          country={country}
          regions={country === "AU" ? STATES : null}
          value={region}
          onValueChange={setRegion}
        />
      </Field>
      <Field className="gap-1">
        <FieldLabel>Postcode</FieldLabel>
        <PostcodeInput value={postcode} onValueChange={setPostcode} digits example="2000" />
      </Field>
    </div>
  );
}
