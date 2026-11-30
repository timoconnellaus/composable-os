import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../blocks/ui-tabs/tabs.tsx";

export const width = 480;

export default function Preview() {
  return (
    <Tabs defaultValue="week-1">
      <TabsList>
        <TabsTrigger value="week-1">Week 1</TabsTrigger>
        <TabsTrigger value="week-2">Week 2</TabsTrigger>
        <TabsTrigger value="week-3">Week 3</TabsTrigger>
        <TabsTrigger value="week-4" disabled>
          Week 4
        </TabsTrigger>
      </TabsList>
      <TabsContent value="week-1" className="text-sm">
        Two sessions: Handstand foundations on Monday, Line and shoulder push on Thursday.
      </TabsContent>
      <TabsContent value="week-2" className="text-sm">
        Two sessions.
      </TabsContent>
      <TabsContent value="week-3" className="text-sm">
        Two sessions.
      </TabsContent>
    </Tabs>
  );
}
