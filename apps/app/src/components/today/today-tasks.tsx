// Today's tasks: the signed-in person's open tasks that are overdue or due today (`task.listMine`,
// the Tasks page's own read), ticked off in one tap with Undo. A task ticked here stays on the
// list, struck through, until the page is left, so the section shows what is left and what is done.
import { Button } from "@composable-os/ui/components/button";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { CheckSquareIcon, ListPlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useMessages } from "#/lib/messages";
import { useOp } from "#/lib/query";
import { browserTimeZone } from "#/lib/time-zones";
import { useAppCommands } from "../app-commands.tsx";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { type TaskItem, toTaskItem, useTaskActions } from "../record/adapters.ts";
import { TaskList } from "../record/tasks.tsx";
import { TodaySection } from "./today-section.tsx";

export function TodayTasks() {
  const t = useMessages("app");
  const timezone = useMemo(browserTimeZone, []);
  const mine = useOp("task.listMine", { timezone }, { refetchOnWindowFocus: true });
  const actions = useTaskActions(null, null);
  const { create } = useAppCommands();
  // Ticked on this visit: kept on the list as done. Whether one is still done is the host's
  // answer (an Undo, here or in the toast, puts it back among the open ones).
  const [ticked, setTicked] = useState<TaskItem[]>([]);

  const due = mine.data
    ? [...mine.data.buckets.overdue, ...mine.data.buckets.today].map(toTaskItem)
    : [];
  const left = due.filter((t) => t.status === "open");
  const leftIds = new Set(left.map((t) => t.id));
  const done = ticked.filter((t) => !leftIds.has(t.id));
  const later = mine.data
    ? mine.data.counts.thisWeek + mine.data.counts.later + mine.data.counts.none
    : 0;

  async function toggle(id: string, isDone: boolean) {
    const task = left.find((t) => t.id === id);
    if (isDone && task) {
      setTicked((current) => [...current.filter((t) => t.id !== id), { ...task, status: "done" }]);
    }
    try {
      await actions.setDone(id, isDone);
    } catch (error) {
      if (isDone) setTicked((current) => current.filter((t) => t.id !== id));
      throw error;
    }
  }

  const newTask = (
    <Button variant="outline" className="min-h-11" onClick={() => create("task")}>
      <ListPlusIcon />
      {t("today.newTask")}
    </Button>
  );
  const count = mine.data
    ? done.length
      ? t("today.tasksLeftDone", { left: left.length, done: done.length })
      : t("today.tasksLeft", { left: left.length })
    : undefined;

  return (
    <TodaySection
      id="today-tasks"
      title={t("today.tasks")}
      level={3}
      count={count}
      action={
        <Button asChild variant="ghost" className="min-h-11">
          <Link to="/tasks">{t("today.allTasks")}</Link>
        </Button>
      }
    >
      {mine.isPending ? (
        <Skeleton className="h-20" />
      ) : mine.isError ? (
        <ErrorState
          title={t("today.tasksError")}
          error={mine.error}
          onRetry={() => void mine.refetch()}
        />
      ) : !left.length && !done.length ? (
        <EmptyState
          icon={CheckSquareIcon}
          title={t("today.nothingDue")}
          description={
            later ? t("today.nothingDueMore", { count: later }) : t("today.nothingDueHelp")
          }
          action={newTask}
          className="py-8"
        />
      ) : (
        <div className="grid gap-3">
          <div className="rounded-md border px-3 py-1">
            <TaskList
              label={t("today.tasksLabel")}
              tasks={[...left, ...done]}
              onToggle={toggle}
              showLinks
              touch
            />
          </div>
          <div>{newTask}</div>
        </div>
      )}
    </TodaySection>
  );
}
