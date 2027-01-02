import { sql } from "kysely";
import { loadBindings, unboundSlots, WAITING_FOR_CONNECTIONS } from "../automations/bindings.ts";
import { parseSpec } from "../automations/registry.ts";
import { extensionLabel } from "../extensions/label.ts";
import { inProductWords } from "../product.ts";
import type { Db } from "./records.ts";

const SENDS = "email-send";

/**
 * The shipped packs' automations that send email and have nothing to send it from: connecting the
 * business's address lets no automation use it (ADR 0170), so each waits for an admin's yes.
 * Not one a person stopped, by turning it off or by taking its connection away: that was their
 * answer, and they start it again on its own page.
 */
export async function unconnectedMail(
  db: Db,
): Promise<{ id: string; label: string; extensionLabel: string }[]> {
  const rows = await db
    .selectFrom("core_automations as a")
    .innerJoin("core_extensions as e", "e.id", "a.extension_id")
    .select([
      "a.id",
      "a.spec",
      "a.paused_reason",
      sql<string | null>`e.manifest ->> 'label'`.as("extension"),
    ])
    .where("a.scope", "=", "org")
    .where("a.removed_at", "is", null)
    .where("a.enabled", "=", 1)
    .where("a.paused_reason", "is not", null)
    .where("e.source", "=", "shipped")
    .where("e.status", "=", "active")
    .orderBy("a.id")
    .execute();
  const bindings = await loadBindings(
    db,
    rows.map((row) => row.id),
  );
  return rows.flatMap((row) => {
    const spec = parseSpec(row.spec);
    if (!spec) return [];
    const own = bindings.filter((b) => b.automationId === row.id);
    const sends = unboundSlots(spec, own).filter((slot) => slot.gatekeeper === SENDS);
    if (!sends.length) return [];
    // Still only "waiting" with a connection it once had: that was withdrawn from this one alone.
    // One that went for every automation (disconnected, its owner gone) says so as its reason.
    const withdrawn = own.some((b) => sends.some((slot) => slot.id === b.slot));
    if (row.paused_reason === WAITING_FOR_CONNECTIONS && withdrawn) return [];
    return [
      {
        id: row.id,
        label: inProductWords(spec.label),
        extensionLabel: inProductWords(extensionLabel(row.extension)),
      },
    ];
  });
}
