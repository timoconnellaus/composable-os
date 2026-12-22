// The parts checks' drawing of TabsTrigger: a trigger is active when its tabs' value is its own, and takes its look from the list it sits in (stage 95).
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { Tabs as TabsPrimitive } from "radix-ui";

export default function TabsTriggerPreview({ values }: { values: Record<string, string> }) {
  const trigger = (
    <TabsTrigger
      value="week-1"
      disabled={values.disabled === "true"}
      size={values.size === "touch" ? "touch" : "default"}
    >
      Week 1
    </TabsTrigger>
  );
  return (
    <Tabs value={values.state === "active" ? "week-1" : "week-2"}>
      {values.variant === "line" ? (
        <TabsList variant="line">{trigger}</TabsList>
      ) : (
        // The plain list: the library draws the trigger alone, not on the list's grey.
        <TabsPrimitive.List>{trigger}</TabsPrimitive.List>
      )}
    </Tabs>
  );
}
