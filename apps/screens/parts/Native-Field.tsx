// The parts checks' preview of Native / Field (stage 95): empty shows its example, filled the number,
// and invalid what is wrong with it.
import { Field } from "../../../blocks/native-base/field.tsx";

export default function Preview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const state = values.state ?? "empty";
  return (
    <Field
      label="Supplier's order number"
      placeholder="4471920"
      value={state === "empty" ? "" : "4471920"}
      error={state === "invalid" ? "Reece has no order with this number." : null}
      onChangeText={() => {}}
    />
  );
}
