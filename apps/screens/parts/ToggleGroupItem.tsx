// The parts checks' drawing of ToggleGroupItem: an item is pressed when its group's value is its own (stage 95).
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";

export default function ToggleGroupItemPreview({ values }: { values: Record<string, string> }) {
  return (
    <ToggleGroup
      type="single"
      value={values.pressed === "true" ? "monday" : ""}
      variant={values.variant === "outline" ? "outline" : "default"}
    >
      <ToggleGroupItem
        value="monday"
        disabled={values.disabled === "true"}
        size={values.size === "touch" ? "touch" : values.size === "sm" ? "sm" : "default"}
      >
        Monday
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
