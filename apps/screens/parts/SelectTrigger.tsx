// The parts checks' drawing of SelectTrigger: the trigger of a select across its field, with a plan chosen (content=filled) or none (stage 95).
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

export default function SelectTriggerPreview({ values }: { values: Record<string, string> }) {
  const size = values.size === "sm" ? "sm" : values.size === "touch" ? "touch" : "default";
  return (
    <Select value={values.content === "filled" ? "hiit" : ""} disabled={values.disabled === "true"}>
      <SelectTrigger size={size} aria-invalid={values.invalid === "true"} className="w-full">
        <SelectValue placeholder="Choose a plan" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="hiit">Morning HIIT</SelectItem>
      </SelectContent>
    </Select>
  );
}
