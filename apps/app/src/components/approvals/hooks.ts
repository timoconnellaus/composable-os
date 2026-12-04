// Data hooks for the approval queue UI: the pending count behind the sidebar badge, record names
// and objects' words for diff previews, and approve/reject as mutations that refresh everything they can change.
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { callOp } from "#/lib/operations";
import { useOp } from "#/lib/query";
import { useSchemaObjects } from "#/lib/schema";
import { nameFromDiff, type ObjectLookup, type PreviewEntry } from "./describe.ts";

/** Pending actions waiting for review, across every change set. Refreshed on focus. */
export function usePendingCount(): number | undefined {
  const list = useOp(
    "approval.list",
    { status: "awaiting_review", limit: 1 },
    { refetchOnWindowFocus: true, refetchInterval: 60_000, staleTime: 5_000 },
  );
  return list.data?.pendingCount;
}

/**
 * Names for the records the actions' previews name, by id, as their pages name them: the host's
 * (`names` on each action, issue #695), and for records not made yet the name in their own diff
 * (creates carry one).
 */
export function useRecordNames(
  actions: readonly { preview: readonly PreviewEntry[]; names?: Record<string, string> }[],
): Map<string, string> {
  return useMemo(() => {
    const names = new Map<string, string>();
    for (const action of actions) {
      for (const entry of action.preview) {
        const name = nameFromDiff(entry);
        if (name && !names.has(entry.id)) names.set(entry.id, name);
      }
    }
    // The host's names win: they are the records' own, as they are now.
    for (const action of actions) {
      for (const [id, name] of Object.entries(action.names ?? {})) names.set(id, name);
    }
    return names;
  }, [actions]);
}

/** Objects' words (label, plural, fields' labels) from `schema.objects`, by name. */
export function useObjectWords(): ObjectLookup {
  const schema = useSchemaObjects();
  return useMemo(() => {
    const byName = new Map((schema.data?.objects ?? []).map((o) => [o.name, o]));
    return (object: string) => byName.get(object);
  }, [schema.data]);
}

/** Refetches everything after a decision: applying can change any record, list or timeline. */
export function useRefreshAfterDecision() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["op"] });
}

/**
 * Approve or reject by tap: a whole change set, or chosen actions. `confirm` is the second button's
 * words, for high-risk items (ADR 0345): the server refuses them without it.
 */
export async function decide(
  decision: "approve" | "reject",
  target: { changeSetId: string } | { actionIds: string[] },
  confirm?: string,
  readAgain?: Record<string, boolean>,
) {
  const out = await callOp("approval.decide", {
    ...target,
    decision,
    via: "tap",
    ...(confirm ? { confirm } : {}),
    ...(decision === "approve" && readAgain && Object.keys(readAgain).length ? { readAgain } : {}),
  });
  if (out.status !== "decided") throw new Error(out.message);
  return out;
}
