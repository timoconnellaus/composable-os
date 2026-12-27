// Handing one alert to the push gatekeeper (ADR 2080), for a customer's routine push and a staff
// member's notice alike: to every phone the account is signed in on, under one key, so a phone is
// never told twice however often the host asks again. A phone whose app is gone is forgotten.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { forgetPhones, type Phone } from "./devices.ts";

/** What pressing the alert opens: a screen of the app, and the record it is about. */
export interface PushOpen {
  screen: string;
  object?: string;
  id?: string;
}

/**
 * `sent`: at least one phone's platform took it. `later`: one is worth another try with the same
 * key, whether or not another was told. `gone`: no phone has the app any more. `failed`: not sent, or not known.
 */
export type PushAnswer =
  | { status: "sent" }
  /** `told`: another of their phones has it already. */
  | { status: "later"; why: string; told?: boolean }
  | { status: "gone" | "failed" | "denied"; why: string };

/** A push asked for by host code and not taken is tried again for this long. */
export const PUSH_RETRY_MS = 10 * 60_000;

export async function sendPush(
  deps: { db: Kysely<CoreDatabase>; integrations: IntegrationRuntime | undefined },
  target: { connectionId: string; resource: string },
  input: {
    purpose: "push" | "staff-push";
    phones: Phone[];
    title: string;
    body: string;
    open: PushOpen | null;
    expiresAt: string | null;
    key: string;
  },
): Promise<PushAnswer> {
  const call = deps.integrations?.callAsHost;
  if (!call) return { status: "later", why: "alerts cannot be sent from here" };
  if (!input.phones.length) return { status: "gone", why: "not signed in on the app" };
  let value: unknown;
  try {
    ({ value } = await call({
      ...target,
      method: "send",
      args: [
        {
          phones: input.phones,
          title: input.title,
          body: input.body,
          open: input.open,
          expiresAt: input.expiresAt,
          idempotencyKey: input.key,
        },
      ],
      purpose: input.purpose,
    }));
  } catch (error) {
    // The gatekeeper's own errors name the field or the setting, never what it held.
    const why = (error instanceof Error ? error.message : String(error)).slice(0, 300);
    if (why.includes("Refused:")) return { status: "denied", why };
    if (why.includes("Invalid alert")) return { status: "failed", why };
    return { status: "later", why };
  }
  const answer = value as { phones?: { id?: unknown; outcome?: unknown }[]; why?: unknown } | null;
  const phones = Array.isArray(answer?.phones) ? answer.phones : [];
  const had = (outcome: string) => phones.filter((p) => p.outcome === outcome);
  const dead = new Set(had("dead").map((p) => p.id));
  await forgetPhones(
    deps.db,
    input.phones.filter((p) => dead.has(p.id)),
  );
  const why = typeof answer?.why === "string" ? answer.why.slice(0, 300) : "no phone was reached";
  if (had("later").length) return { status: "later", why, told: had("sent").length > 0 };
  if (had("sent").length) return { status: "sent" };
  if (phones.length && dead.size === phones.length) return { status: "gone", why };
  return { status: "failed", why };
}
