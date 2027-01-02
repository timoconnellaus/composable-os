// A pretend subscription moved on by a step (piece 51), a development and e2e route of the
// runner's (`/gatekeeper/fake/subscription`), beside the minute cron's: a test of somebody leaving,
// or owing, needs the day their next payment falls due to come.
import { paymentsTarget, stepPretendSubscription } from "@composable-os/core";
import { integrationRuntime } from "./runtime.ts";

const STEPS = ["renew", "fail", "retry_fail", "recover", "give_up", "pause_ends"] as const;

/**
 * Development and e2e only (cos-runner routes it only while the fake provider is on): POST
 * { subscriptionId, step }. The fake provider delivers what it would send, as for a real payment.
 * No authentication: it runs only while INTEGRATIONS_FAKE_PROVIDER is "true" (ADR 0749), and moves
 * nothing where the connected payment provider is a real one.
 */
export async function moveFakeSubscription(env: Env, request: Request): Promise<Response> {
  const body = (await request.json()) as { subscriptionId?: string; step?: string };
  const step = STEPS.find((one) => one === body.step);
  if (!step || !body.subscriptionId) {
    return Response.json(
      { error: `subscriptionId, and step: ${STEPS.join(", ")}` },
      { status: 400 },
    );
  }
  const row = await env.DB.query
    .selectFrom("core_subscription")
    .select("provider_ref")
    .where("id", "=", body.subscriptionId)
    .executeTakeFirst();
  if (!row?.provider_ref) return Response.json({ error: "no such subscription" }, { status: 404 });
  const moved = await stepPretendSubscription(
    integrationRuntime(env),
    await paymentsTarget(env.DB.query),
    row.provider_ref,
    step,
  );
  return Response.json({ moved });
}
