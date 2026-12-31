import { Checkbox } from "@composable-os/ui/components/checkbox";
import { FieldLabel, FieldLegend, FieldSet } from "@composable-os/ui/components/field";

/** Some of a short list, each with a tick: plans, locations. */
export function PickSome({
  label,
  items,
  picked,
  locked = false,
  onChange,
}: {
  label: string;
  items: readonly { key: string; name: string }[];
  picked: readonly string[];
  locked?: boolean;
  onChange: (picked: string[]) => void;
}) {
  return (
    <FieldSet className="gap-1 self-stretch py-1">
      <FieldLegend variant="label" className="mb-0 font-normal">
        {label}
      </FieldLegend>
      <div className="flex flex-wrap gap-x-5">
        {items.map((item) => (
          <FieldLabel
            key={item.key}
            className="flex min-h-11 cursor-pointer items-center gap-2 font-normal has-data-[state=checked]:bg-transparent md:min-h-9 dark:has-data-[state=checked]:bg-transparent"
          >
            <Checkbox
              checked={picked.includes(item.key)}
              disabled={locked}
              onCheckedChange={(on) =>
                onChange(
                  items
                    .map((one) => one.key)
                    .filter((key) => (key === item.key ? on === true : picked.includes(key))),
                )
              }
            />
            {item.name}
          </FieldLabel>
        ))}
      </div>
    </FieldSet>
  );
}
