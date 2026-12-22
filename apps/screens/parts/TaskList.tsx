// A list of tasks as the design draws it: three rows, the first overdue.
import { TaskList } from "@composable-os/ui/components/tasks";
import { TaskRowsSample } from "./shell/app-samples.tsx";

export default function TaskListPreview({ values }: { values: Record<string, string> }) {
  const touch = values.touch === "true";
  return <TaskList touch={touch} tasks={<TaskRowsSample touch={touch} />} />;
}
