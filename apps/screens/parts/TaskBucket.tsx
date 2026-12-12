// A bucket of tasks as the design draws it: today's three, or the one overdue.
import { TaskBucket, TaskRow } from "@composable-os/ui/components/tasks";
import { TaskRowsSample } from "./shell/app-samples.tsx";

export default function TaskBucketPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const overdue = values.overdue === "true";
  return (
    <TaskBucket
      overdue={overdue}
      label={texts.label ?? (overdue ? "Overdue" : "Today")}
      count={overdue ? 1 : 3}
      tasks={
        overdue ? (
          <TaskRow
            className="self-stretch"
            state="overdue"
            title="Call back about the blocked drain"
            due="Due 5 Dec 2026"
            about="Nina Turner"
          />
        ) : (
          <TaskRowsSample />
        )
      }
    />
  );
}
