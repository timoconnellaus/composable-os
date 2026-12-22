// Today's "Get started" list (the owner, 2026-12-22): what a new business usually does next,
// after a first setup on its product's own screen. Nothing on it is required, and Dismiss takes it
// off for good. The host decides whether there is a list, what is on it and what each line opens
// (`setup.status`: the product's items, for an admin, of the packs installed); this shows its
// answer. The rows are the queue's (packages/ui's WorkRow), under the queue group's heading.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { WorkRow } from "@composable-os/ui/components/queue";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { HrefLink } from "../href-link.tsx";

export function GetStarted() {
  const setup = useOp("setup.status", {});
  const dismiss = useOpMutation("setup.dismissGetStarted", { invalidates: ["setup."] });
  const items = setup.data?.getStarted ?? [];
  if (!items.length) return null;
  return (
    <section aria-labelledby="get-started-title" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 id="get-started-title" className="shrink-0 text-sm font-medium text-foreground">
          Get started
        </h2>
        <Badge variant="secondary">{items.length}</Badge>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground max-sm:min-h-11"
          disabled={dismiss.isPending}
          onClick={() =>
            dismiss.mutate({}, { onError: (error) => toast.error(errorMessage(error)) })
          }
        >
          Dismiss
        </Button>
      </div>
      <ul className="flex flex-col self-stretch overflow-hidden rounded-md border border-border bg-card">
        {items.map((item, index) => (
          <li key={item.key} className="grid">
            <HrefLink href={item.route} className="grid outline-none focus-visible:bg-muted">
              <WorkRow
                divider={index > 0}
                title={item.label}
                hasLine={false}
                fact1={item.in}
                hasFact2={false}
                hasFact3={false}
              />
            </HrefLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
