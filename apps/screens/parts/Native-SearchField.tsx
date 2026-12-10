// The parts checks' preview of Native / SearchField: its label shows until something is typed (stage 95).
import { SearchField } from "../../../blocks/native-base/search-field.tsx";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <SearchField
      label="Search parts"
      value={values.state === "typed" ? (texts.value ?? "Search parts") : ""}
      onChangeText={() => {}}
    />
  );
}
