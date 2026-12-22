// The parts checks' drawing of Tabs, as its code link's template draws it: four weeks, the last one off (stage 95).
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";

export default function TabsPreview({ values }: { values: Record<string, string> }) {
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
      <TabsContent value="week-1">
        <p className="text-sm">
          Two sessions: Handstand foundations on Monday, Line and shoulder push on Thursday.
        </p>
      </TabsContent>
    </Tabs>
  );
}
