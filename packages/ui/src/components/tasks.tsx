import { Checkbox } from "@composable-os/ui/components/checkbox";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface TaskRowProps extends Omit<ComponentProps<"li">, "children" | "title" | "about"> {
  state?: "open" | "overdue" | "done";
  touch?: boolean;
  checkboxProps?: Partial<ComponentProps<typeof Checkbox>> & {
    [key: `data-${string}`]: string | undefined;
  };
  title: string;
  hasDue?: boolean;
  due?: string;
  hasAbout?: boolean;
  about?: ReactNode;
  className?: string;
}

export function TaskRow({
  state = "open",
  touch = false,
  checkboxProps,
  title,
  hasDue = true,
  due,
  hasAbout = true,
  about,
  className,
  ...props
}: TaskRowProps) {
  return (
    <li
      className={cn(
        "flex",
        !touch && "gap-2 items-start",
        touch && "gap-3 items-center min-h-11",
        className,
      )}
      {...props}
    >
      <div className={cn("flex flex-col items-start shrink-0", !touch && "pt-0.5")}>
        {state !== "done" ? (
          <Checkbox className="h-4 shrink-0 w-4" aria-label={title} {...checkboxProps} />
        ) : (
          <Checkbox
            className="h-4 shrink-0 w-4"
            aria-label={title}
            defaultChecked
            {...checkboxProps}
          />
        )}
      </div>
      <div className="flex flex-col items-start min-w-0 flex-1">
        <span
          className={cn(
            "self-stretch text-sm",
            state !== "done" && "text-foreground",
            state === "done" && "line-through text-muted-foreground",
          )}
        >
          {title}
        </span>
        <div className="flex gap-2 items-center self-stretch">
          {hasDue && (
            <span
              className={cn(
                "shrink-0 text-xs",
                state !== "overdue" && "text-muted-foreground",
                state === "overdue" && "text-destructive",
              )}
            >
              {due}
            </span>
          )}
          {hasAbout && <span className="shrink-0 text-xs text-muted-foreground">{about}</span>}
        </div>
      </div>
    </li>
  );
}

export interface TaskListProps extends Omit<ComponentProps<"div">, "children"> {
  touch?: boolean;
  tasksProps?: ComponentProps<"ul"> & { [key: `data-${string}`]: string | undefined };
  tasks?: ReactNode;
  className?: string;
}

export function TaskList({ touch = false, tasksProps, tasks, className, ...props }: TaskListProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start border border-border rounded-md",
        !touch && "p-3",
        touch && "px-3 py-1",
        className,
      )}
      {...props}
    >
      <ul
        {...tasksProps}
        className={cn("flex flex-col gap-2 items-start self-stretch", tasksProps?.className)}
      >
        {tasks}
      </ul>
    </div>
  );
}

import { Badge } from "@composable-os/ui/components/badge";

export interface TaskBucketProps extends Omit<ComponentProps<"section">, "children"> {
  overdue?: boolean;
  labelLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  labelProps?: ComponentProps<"h2"> & { [key: `data-${string}`]: string | undefined };
  label: string;
  count: number;
  tasks?: ReactNode;
  taskListProps?: Partial<ComponentProps<typeof TaskList>> & {
    [key: `data-${string}`]: string | undefined;
  };
  className?: string;
}

export function TaskBucket({
  overdue = false,
  labelLevel = 2,
  labelProps,
  label,
  count,
  tasks,
  taskListProps,
  className,
  ...props
}: TaskBucketProps) {
  const LabelLevelTag = `h${labelLevel}` as const;
  return (
    <section className={cn("flex flex-col gap-2 items-start", className)} {...props}>
      <div className="flex gap-2 items-center">
        <LabelLevelTag
          {...labelProps}
          className={cn(
            "shrink-0 text-sm font-medium",
            !overdue && "text-foreground",
            overdue && "text-destructive",
            labelProps?.className,
          )}
        >
          {label}
        </LabelLevelTag>
        <Badge variant="secondary">{count}</Badge>
      </div>
      <TaskList className="self-stretch" touch={false} tasks={tasks} {...taskListProps} />
    </section>
  );
}
