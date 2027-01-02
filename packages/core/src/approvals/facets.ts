// Telling a gatekeeper that an action waiting there was turned down or withdrawn (ADR 0051).
import type { IntegrationRuntime } from "../integrations/runtime.ts";

/**
 * Tells each outbound item's facet to drop its action (rejected, skipped or expired). Best
 * effort: the CRM's decision is already committed; a facet that cannot be reached keeps the
 * action journalled until its own expiry.
 */
export async function rejectOnFacets(
  integrations: IntegrationRuntime | undefined,
  rows: readonly {
    connection_id: string | null;
    facet_key: string | null;
    gk_action: number | null;
  }[],
): Promise<void> {
  if (!integrations) return;
  for (const row of rows) {
    if (row.connection_id === null) continue;
    try {
      await integrations.rejectOutbound({
        connectionId: row.connection_id,
        facetKey: row.facet_key ?? "",
        action: row.gk_action ?? 0,
      });
    } catch (error) {
      console.error("could not reject an outbound action on its facet", error);
    }
  }
}
