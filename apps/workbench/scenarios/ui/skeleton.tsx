import { Card, CardContent, CardHeader } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Skeleton",
  source: "packages/ui/src/components/skeleton.tsx",
  category: "Layout and data",
  scenarios: {
    "Row list": {
      note: "not announced: no aria-busy",
      render: () => (
        <div className="flex flex-col gap-4 p-4">
          {["a", "b", "c", "d", "e", "f"].map((key) => (
            <div key={key} className="flex items-center gap-3">
              <Skeleton className="size-8 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
              <Skeleton className="h-8 w-20" />
            </div>
          ))}
        </div>
      ),
    },
    Card: () => (
      <div className="p-4">
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      </div>
    ),
  },
});
