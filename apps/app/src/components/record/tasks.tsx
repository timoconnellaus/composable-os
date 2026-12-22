// A record's tasks: the side-panel card (open tasks) and the full list for the Tasks tab. The
// list is also used by the Tasks page.
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  TaskList as TaskListPart,
  TaskRow as TaskRowPart,
} from "@composable-os/ui/components/tasks";
import { CheckSquareIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { formatDate, formatDateTime, localDay } from "#/lib/format";
import { errorMessage } from "#/lib/query";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import type { TaskItem } from "./adapters.ts";
import { RecordLink } from "./timeline.tsx";

export function isOverdue(task: Pick<TaskItem, "status" | "dueAt">): boolean {
  if (task.status === "done" || !task.dueAt) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(task.dueAt)) return task.dueAt < localDay();
  return Date.parse(task.dueAt) < Date.now();
}

/** "Due 4 Nov 2026" for dates, with the time for due times. */
export function formatDue(dueAt: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(dueAt) ? formatDate(dueAt) : formatDateTime(dueAt);
}

interface TaskRowsProps {
  tasks: TaskItem[];
  /** Completes or reopens a task; null renders read-only checkboxes. */
  onToggle?: ((id: string, done: boolean) => Promise<void>) | null | undefined;
  /** Show the records each task is about (the Tasks page). */
  showLinks?: boolean | undefined;
  /** Show the assignee (lists with other people's tasks). */
  showAssignee?: boolean | undefined;
  /** Rows a thumb can tick: each at least 44px high, the tick box's target as large (U10). */
  touch?: boolean | undefined;
}

export interface TaskListProps extends TaskRowsProps {
  isPending?: boolean;
  error?: Error | null;
  /** Hide done tasks (the card does; the tab shows all). */
  openOnly?: boolean;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  /** Accessible name of the list. */
  label?: string;
  /** Draw the list's own box (a page); a card that holds the list is its box already. */
  boxed?: boolean;
}

/**
 * The rows of a list of tasks, each packages/ui's TaskRow (from the design library): the tick box
 * named for its task, when it is due, and who and what it is about. They sit in a TaskList.
 */
export function TaskRows({ tasks, onToggle, showLinks, showAssignee, touch }: TaskRowsProps) {
  async function toggle(id: string, done: boolean) {
    try {
      await onToggle?.(id, done);
    } catch (caught) {
      toast.error(errorMessage(caught));
    }
  }

  return tasks.map((task) => {
    const links = showLinks
      ? task.links.filter((l) => l.object === "person" || l.object === "organisation")
      : [];
    const assignee = showAssignee ? task.assigneeName : null;
    return (
      <TaskRowPart
        key={task.id}
        data-task-status={task.status}
        className="break-words"
        state={task.status === "done" ? "done" : isOverdue(task) ? "overdue" : "open"}
        touch={Boolean(touch)}
        checkboxProps={{
          checked: task.status === "done",
          disabled: !onToggle,
          onCheckedChange: (checked) => void toggle(task.id, checked === true),
          "aria-label": `Done: ${task.title}`,
          // The box stays 16px; on a phone its target grows to 44px around it.
          ...(touch
            ? { className: "relative size-4 shrink-0 after:absolute after:-inset-3.5" }
            : {}),
        }}
        title={task.title}
        hasDue={Boolean(task.dueAt)}
        due={task.dueAt ? `Due ${formatDue(task.dueAt)}` : ""}
        hasAbout={Boolean(assignee) || links.length > 0}
        about={
          <span className="flex flex-wrap gap-x-2">
            {assignee && <span>{assignee}</span>}
            {links.map((link) => (
              <RecordLink key={`${link.object}:${link.id}`} object={link.object} id={link.id}>
                {link.title ?? link.id}
              </RecordLink>
            ))}
          </span>
        }
      />
    );
  });
}

export function TaskList({
  tasks,
  isPending,
  error,
  onToggle,
  openOnly,
  showLinks,
  showAssignee,
  emptyTitle = "No open tasks",
  emptyDescription,
  label = "Tasks",
  touch,
  boxed,
}: TaskListProps) {
  if (isPending) return <Skeleton className="h-16" />;
  if (error) {
    return <ErrorState title="Could not load tasks" error={error} className="py-6" />;
  }
  const shown = openOnly ? tasks.filter((t) => t.status === "open") : tasks;
  if (!shown.length) {
    return (
      <EmptyState
        icon={CheckSquareIcon}
        title={emptyTitle}
        description={emptyDescription}
        className="py-6"
      />
    );
  }

  return (
    <TaskListPart
      touch={Boolean(touch)}
      className={boxed ? undefined : "border-0 p-0"}
      tasksProps={{ "aria-label": label }}
      tasks={
        <TaskRows
          tasks={shown}
          onToggle={onToggle}
          showLinks={showLinks}
          showAssignee={showAssignee}
          touch={touch}
        />
      }
    />
  );
}

export interface TasksCardProps extends TaskListProps {
  /** Opens task quick-add; null hides the button (read-only record). */
  onAdd?: (() => void) | null;
}

export function TasksCard({ onAdd, ...list }: TasksCardProps) {
  return (
    <Card className="gap-3 py-4" data-testid="tasks-card">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Tasks</CardTitle>
        {onAdd && (
          <CardAction>
            <Button variant="ghost" size="icon-sm" aria-label="Add task" onClick={() => onAdd()}>
              <PlusIcon />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="px-4">
        <TaskList {...list} openOnly />
      </CardContent>
    </Card>
  );
}
