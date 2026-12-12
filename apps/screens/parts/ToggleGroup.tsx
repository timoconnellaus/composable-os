// The parts checks' drawing of ToggleGroup: three days with the first chosen, or (items=any) whatever its slot holds, here two (stage 95).
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";

export default function ToggleGroupPreview({ values }: { values: Record<string, string> }) {
  return (
    <ToggleGroup
      type="single"
      value="monday"
      variant={values.variant === "outline" ? "outline" : "default"}
      size={values.size === "touch" ? "touch" : values.size === "sm" ? "sm" : "default"}
      spacing={Number(values.spacing ?? 0)}
    >
      <ToggleGroupItem value="monday">Monday</ToggleGroupItem>
      <ToggleGroupItem value="thursday">Thursday</ToggleGroupItem>
      {values.items === "any" ? null : <ToggleGroupItem value="saturday">Saturday</ToggleGroupItem>}
    </ToggleGroup>
  );
}
