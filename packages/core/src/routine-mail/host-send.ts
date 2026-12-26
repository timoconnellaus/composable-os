// A host kind's send from host code (ADR 0670): prepare its rows, then hand each email to the
// integration host, through the org email connection an admin picked in Settings → Notification
// delivery (the one the host's own mail uses, ADR 0429), and each text to the text connection
// (ADR 0672), after each push to the push connection (ADR 2080).
import type { CoreDatabase } from "@composable-os/db";
import type { RoutineSendResult } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { resolveChannelTarget } from "../notifications/channels.ts";
import { loadDeliverySettings } from "../notifications/preferences.ts";
import { type PrepareHostRoutineMailInput, prepareHostRoutineMail } from "./index.ts";
import type { PreparedRoutineMail } from "./prepare.ts";
import { sendReadyPushes } from "./pushes.ts";
import { sendReadyTexts } from "./texts.ts";

/**
 * Sends a message's pushes, then its texts: those ready now, held ones to put to a person, and
 * those that waited to hear whether the push was taken. Never throws: a row that did not go waits
 * for the minute cron.
 */
export async function sendPreparedPhone(
  deps: { db: Kysely<CoreDatabase>; integrations: IntegrationRuntime | undefined },
  phone: PreparedRoutineMail["phone"],
): Promise<{ sent: number; held: number }> {
  const ids = (channel: "push" | "text", statuses: readonly string[]) =>
    phone.filter((p) => p.channel === channel && statuses.includes(p.status)).map((p) => p.id);
  const out = { sent: 0, held: 0 };
  try {
    const pushes = await sendReadyPushes(deps, { ids: ids("push", ["ready"]) });
    out.sent += pushes.sent;
    const texts = await sendReadyTexts(deps, { ids: ids("text", ["ready", "held", "waiting"]) });
    out.sent += texts.sent;
    out.held += texts.waiting;
  } catch (error) {
    console.warn(`routine pushes and texts: ${error instanceof Error ? error.message : error}`);
  }
  return out;
}

/**
 * Sends a host kind's message about one record. Never throws for a send that cannot go (no email
 * channel set, the gatekeeper's queue full): its row says why, and the same occasion asked again
 * sends what is still ready.
 */
export async function sendHostRoutineMessage(
  deps: { db: Kysely<CoreDatabase>; integrations: IntegrationRuntime | undefined },
  input: Omit<PrepareHostRoutineMailInput, "connectionId">,
): Promise<RoutineSendResult> {
  const settings = await loadDeliverySettings(deps.db);
  const resolved = settings.email
    ? await resolveChannelTarget(deps.db, "email", settings.email)
    : null;
  const target = resolved && "target" in resolved ? resolved.target : null;
  const prepared = await prepareHostRoutineMail(deps.db, {
    ...input,
    connectionId: target?.connectionId ?? null,
  });
  let sent = 0;
  let held = 0;
  let off = prepared.off;
  for (const done of prepared.done) {
    if (done.status === "sent" && done.routine) sent += 1;
    else if (
      done.status === "waiting" ||
      (!done.routine && done.status !== "off" && done.status !== "stopped")
    ) {
      held += 1;
    }
  }
  const send = deps.integrations?.sendRoutineMessage;
  for (const row of prepared.toSend) {
    if (!target || !send) continue;
    try {
      const outcome = await send({
        connectionId: target.connectionId,
        resource: target.resource,
        id: row.id,
      });
      if (outcome.status === "sent") sent += 1;
      else if (outcome.status === "waiting") held += 1;
      else if (outcome.status === "off") off = true;
    } catch (error) {
      // The row is back to ready with the reason (a full queue is back-pressure, ADR 0590).
      console.warn(
        `host routine message ${row.id}: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  const phone = await sendPreparedPhone(deps, prepared.phone);
  sent += phone.sent;
  held += phone.held;
  return { sent, held, off, none: prepared.none };
}
