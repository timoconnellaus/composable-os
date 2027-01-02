import { sql } from "kysely";
import { loadBindings, unboundSlots } from "../automations/bindings.ts";
import { parseSpec } from "../automations/registry.ts";
import { extensionLabel } from "../extensions/label.ts";
import { inProductWords } from "../product.ts";
import type { Db } from "./records.ts";

const SENDS = "email-send";

/**
 * The shipped packs' automations that send email and have nothing to send it from: connecting the
 * business's address lets no automation use it (ADR 0170), so each waits for an admin's yes.
 */
export async function unconnectedMail(
  db: Db,
): Promise<{ id: string; label: string; extensionLabel: string }[]> {
  const rows = await db
    .selectFrom("core_automations as a")
    .innerJoin("core_extensions as e", "e.id", "a.extension_id")
    .select(["a.id", "a.spec", sql<string | null>`e.manifest ->> 'label'`.as("extension")])
    .where("a.scope", "=", "org")
    .where("a.removed_at", "is", null)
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
    const unbound = unboundSlots(
      spec,
      bindings.filter((b) => b.automationId === row.id),
    );
    if (!unbound.some((slot) => slot.gatekeeper === SENDS)) return [];
    return [
      {
        id: row.id,
        label: inProductWords(spec.label),
        extensionLabel: inProductWords(extensionLabel(row.extension)),
      },
    ];
  });
}
