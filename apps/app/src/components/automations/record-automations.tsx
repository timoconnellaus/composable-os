// Automations on record pages and lists:
// - ManualAutomationButtons: one header button per enabled manual automation of the object
//   (automation.list { manualFor }) that runs it on this record (automation.run).
// - AutomationBulkActions: the same for selected rows of a list, for `bulk` manual automations,
//   100 records per call.
// - useRecordRuns: the runs that touched a record (automation.runs { record }), which its History
//   shows among its changes (COS-16; record/history.tsx).
// All stay out of the way when the automation operations fail (nothing to show).
import { Button } from "@composable-os/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ZapIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { callOp } from "#/lib/operations";
import { errorMessage, invalidateAfterWrite } from "#/lib/query";
import { type AutomationItem, type RunData, useManualAutomations, useRuns } from "./hooks.ts";

/** Runs `automation` on `ids` (≤100 per call); returns started and skipped counts. */
async function runOn(automation: AutomationItem, object: string, ids: readonly string[]) {
  let started: string[] = [];
  let skipped = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const result = await callOp("automation.run", {
      id: automation.id,
      object,
      recordIds: ids.slice(i, i + 100),
    });
    started = [...started, ...result.runIds];
    skipped += result.skipped;
  }
  return { started, skipped };
}

function useRunAutomation(object: string) {
  const client = useQueryClient();
  const router = useRouter();
  const [running, setRunning] = useState<string | null>(null);
  async function run(automation: AutomationItem, ids: readonly string[], onDone?: () => void) {
    setRunning(automation.id);
    try {
      const { started, skipped } = await runOn(automation, object, ids);
      const firstRun = started[0];
      const label = automation.manual?.label ?? automation.label;
      const text =
        started.length === 1
          ? `Started “${label}”`
          : `Started “${label}” on ${started.length} records`;
      toast.success(skipped ? `${text} (${skipped} skipped by safety rails)` : text, {
        ...(firstRun && started.length === 1
          ? {
              action: {
                label: "View run",
                onClick: () =>
                  void router.navigate({
                    to: "/automations/$id",
                    params: { id: automation.id },
                    search: { tab: "runs", run: firstRun },
                  }),
              },
            }
          : {}),
      });
      onDone?.();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(null);
      await invalidateAfterWrite(client, "automation.run", ["task.", "record.", "notification."]);
    }
  }
  return { run, running };
}

export function ManualAutomationButtons({ object, id }: { object: string; id: string }) {
  const automations = useManualAutomations(object, "record");
  const { run, running } = useRunAutomation(object);
  if (!automations.length) return null;
  return (
    <>
      {automations.map((automation) => (
        <Button
          key={automation.id}
          variant="outline"
          size="sm"
          disabled={running !== null}
          onClick={() => void run(automation, [id])}
          data-testid={`manual-automation-${automation.id}`}
          title={automation.description || automation.label}
        >
          <ZapIcon />
          {running === automation.id ? "Starting…" : (automation.manual?.label ?? automation.label)}
        </Button>
      ))}
    </>
  );
}

export function AutomationBulkActions({
  object,
  ids,
  onDone,
}: {
  object: string;
  ids: readonly string[];
  onDone: () => void;
}) {
  const automations = useManualAutomations(object, "bulk");
  const { run, running } = useRunAutomation(object);
  return (
    <>
      {automations.map((automation) => (
        <Button
          key={automation.id}
          variant="outline"
          size="sm"
          disabled={running !== null || !ids.length}
          onClick={() => void run(automation, ids, onDone)}
          data-testid={`bulk-automation-${automation.id}`}
        >
          <ZapIcon />
          {running === automation.id ? "Starting…" : (automation.manual?.label ?? automation.label)}
        </Button>
      ))}
    </>
  );
}

/** The runs that touched a record, newest first, for its History; none when they can't be read. */
export function useRecordRuns(object: string, id: string): RecordRuns {
  const { query, items } = useRuns({ record: { object, id }, limit: 25 });
  return {
    items: query.isError ? [] : items,
    hasMore: !query.isError && Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    isLoadingMore: query.isFetchingNextPage,
    loadMoreFailed: query.isFetchNextPageError,
  };
}

export interface RecordRuns {
  items: RunData[];
  hasMore: boolean;
  loadMore: () => void;
  isLoadingMore: boolean;
  loadMoreFailed: boolean;
}
