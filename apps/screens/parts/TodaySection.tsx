// A section of Today as the design draws it: its count, its link, a list of tasks and a button.
import { Button } from "@composable-os/ui/components/button";
import { TaskList } from "@composable-os/ui/components/tasks";
import { TodaySection } from "@composable-os/ui/components/today";
import { PlusIcon } from "lucide-react";
import { TaskRowsSample } from "./shell/app-samples.tsx";

export default function TodaySectionPreview() {
  return (
    <TodaySection
      title="Your tasks"
      countLabel="3 left"
      action={
        <Button variant="ghost" size="touch" className="px-4">
          All tasks
        </Button>
      }
      content={
        <>
          <TaskList className="self-stretch" touch tasks={<TaskRowsSample touch />} />
          <Button variant="outline" size="touch" className="px-3">
            <PlusIcon />
            New task
          </Button>
        </>
      }
    />
  );
}
