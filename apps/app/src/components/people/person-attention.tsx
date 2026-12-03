// What needs sorting about a Person (stage 79 step 10, U26): the "Needs attention" box of their
// Overview, built from what the host already answers. A document they must agree to
// (`agreement.person`), a recurring payment that failed (`subscription.list`, past due or unpaid)
// and their open tasks. Each line links to where it is sorted.
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { TaskList, type TaskListProps } from "#/components/record/tasks";
import { SUBSCRIPTION_STATE_LABELS } from "#/components/subscriptions/subscription-state-badge";
import { useOp } from "#/lib/query";

/** Why a document is due, in the business's words. */
const DUE: Record<string, string> = {
  never: "Not agreed yet",
  agree_again: "Changed: to agree again",
  ask_again: "Asked to agree again",
  guardian: "A parent or guardian must agree",
};

export function PersonAttention({
  personId,
  tasks,
  onAddTask,
}: {
  personId: string;
  tasks: Omit<TaskListProps, "openOnly" | "emptyTitle">;
  /** Opens task quick-add; null hides the button (read-only record). */
  onAddTask: (() => void) | null;
}) {
  const agreements = useOp("agreement.person", { personId }, { staleTime: 30_000 });
  const subscriptions = useOp(
    "subscription.list",
    {
      filter: {
        and: [
          {
            or: [
              { field: "payerPersonId", op: "eq", value: personId },
              { field: "holderPersonId", op: "eq", value: personId },
            ],
          },
          { field: "state", op: "in", value: ["past_due", "unpaid"] },
        ],
      },
      limit: 20,
    },
    { staleTime: 30_000 },
  );
  const due = (agreements.data?.documents ?? []).filter((d) => d.status === "due");
  const failing = subscriptions.data?.items ?? [];
  const openTasks = tasks.tasks.filter((t) => t.status === "open").length;
  const nothing = !due.length && !failing.length;
  return (
    <Card className="gap-3 py-4" data-testid="person-attention">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Needs attention</CardTitle>
        {onAddTask && (
          <CardAction>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Add task"
              onClick={() => onAddTask()}
            >
              <PlusIcon />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-3 px-4">
        {!nothing && (
          <ItemGroup className="gap-2">
            {failing.map((s) => (
              <Item key={s.id} variant="outline" size="sm" asChild>
                <Link to="/subscriptions/$id" params={{ id: s.id }}>
                  <ItemContent>
                    <ItemTitle>{s.planTitle}</ItemTitle>
                    <ItemDescription>
                      Payment {SUBSCRIPTION_STATE_LABELS[s.state].toLowerCase()}
                    </ItemDescription>
                  </ItemContent>
                </Link>
              </Item>
            ))}
            {due.map((d) => (
              <Item key={d.documentId} variant="outline" size="sm" asChild>
                <Link to="/people/$id" params={{ id: personId }} search={{ tab: "paperwork" }}>
                  <ItemContent>
                    <ItemTitle>{d.title}</ItemTitle>
                    <ItemDescription>{(d.reason && DUE[d.reason]) ?? "To agree"}</ItemDescription>
                  </ItemContent>
                </Link>
              </Item>
            ))}
          </ItemGroup>
        )}
        {(openTasks > 0 || nothing) && (
          <TaskList
            {...tasks}
            openOnly
            emptyTitle={nothing ? "Nothing needs attention" : "No open tasks"}
            emptyDescription="No paperwork to agree, payment that failed or task left open."
          />
        )}
      </CardContent>
    </Card>
  );
}
