// The parts checks' drawing of TabsList, as its code link's template draws it: four weeks, the last one off (stage 95).
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";

export default function TabsListPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Tabs defaultValue="week-1">
      <TabsList variant={values.variant === "line" ? "line" : "default"}>
        <TabsTrigger value="week-1">Week 1</TabsTrigger>
        <TabsTrigger value="week-2">Week 2</TabsTrigger>
        <TabsTrigger value="week-3">Week 3</TabsTrigger>
        <TabsTrigger value="week-4" disabled>
          Week 4
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
