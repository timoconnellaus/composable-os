// The parts checks' drawing of SearchSelect: its options are data, and content=picked is one of them chosen (stage 95).
import { SearchSelect } from "@composable-os/ui/components/search-select";

const OPTIONS = [
  { value: "Australia/Sydney", label: "Sydney", detail: "Australia · GMT+11" },
  { value: "Australia/Perth", label: "Perth", detail: "Australia · GMT+8" },
];

export default function SearchSelectPreview({ values }: { values: Record<string, string> }) {
  return (
    <SearchSelect
      label="Time zone"
      placeholder="Pick a time zone"
      options={OPTIONS}
      value={values.content === "picked" ? "Australia/Sydney" : null}
      onValueChange={() => {}}
      disabled={values.disabled === "true"}
      invalid={values.invalid === "true"}
    />
  );
}
