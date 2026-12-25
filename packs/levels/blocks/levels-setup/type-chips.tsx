// Which class types something is about: press the ones it is for. None pressed is any of them.
import { t } from "@composable-os/pack-levels/messages";
import { useId } from "react";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export interface ClassType {
  id: string;
  name: string;
}

export function TypeChips({
  label,
  types,
  value,
  onChange,
}: {
  label: string;
  types: readonly ClassType[];
  value: readonly string[];
  onChange: (value: string[]) => void;
}) {
  const id = useId();
  if (!types.length) return null;
  return (
    <div className="grid gap-2">
      <p id={id} className="text-sm font-medium">
        {label}
        {value.length ? null : (
          <span className="font-normal text-muted-foreground">{` · ${t("levels.anyClass")}`}</span>
        )}
      </p>
      <ToggleGroup
        type="multiple"
        variant="outline"
        size="touch"
        spacing={2}
        className="flex-wrap"
        aria-labelledby={id}
        value={[...value]}
        onValueChange={onChange}
      >
        {types.map((type) => (
          <ToggleGroupItem key={type.id} value={type.id}>
            {type.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
