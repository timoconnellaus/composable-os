// The host's sign-in mail (ADR 0456): a customer's or a staff member's sign-in code, sent by the
// host itself through the connection chosen for the host's mail, as its own outbound kind.
//
// - The gatekeeper gives a send the sign-in kind only when the integration host says the call is
//   the host's sign-in mail (a queue only `callAsHost` with purpose `sign-in` opens) and the
//   message is exactly the fixed code template. Every other caller, and any other message, gets
//   the ordinary kind, which is reviewed.
// - The kind is auto-approvable, never auto-approved by default: a human admin turns it on, as for
//   any kind (outbound.setAutoApprove). Until the gate would apply it at once, sign-in by code says
//   it is not set up, and no code is made.
// - One exception (ADR 0991): through the host's built-in mail on a host of many clients, the
//   operator's verified sender domain stands for that switch until a human admin sets it either
//   way. The approval policy and the deploy-time floor still decide, as for any kind.
import { type CoreDatabase, flag } from "@composable-os/db";
import type { Kysely } from "kysely";
import { evaluateGate, type GateFloor } from "../gate.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { type CallIntegration, resolveChannelTarget } from "../notifications/channels.ts";
import { loadApprovalPolicy } from "../settings.ts";
import type { HostMailSender } from "./host-mail.ts";
import { loadCustomerEmailConnection } from "./settings.ts";

/** The sign-in kind each email-sending vendor declares, by vendor. */
export const SIGN_IN_MAIL_KINDS: Readonly<Record<string, { tag: string; label: string }>> = {
  "email-send": { tag: "email.signin", label: "Send sign-in codes" },
  fake: { tag: "fake.signin", label: "Send sign-in codes" },
};

/** Who sends sign-in mail: the host, for a customer's code or a staff member's. */
export const SIGN_IN_MAIL_ORIGINS = ["system.customer-mail", "system.staff-mail"] as const;
export type SignInMailOrigin = (typeof SIGN_IN_MAIL_ORIGINS)[number];

export interface SignInMailState {
  /** The chosen connection's sign-in kind, or null when there is none to send through. */
  kind: { tag: string; label: string } | null;
  /** Whether the kind applies without review: a human admin's switch, or the host's default. */
  autoApproved: boolean;
  /**
   * True when it applies only by the host's default (ADR 0991): the built-in mail of a host of
   * many clients, whose switch no human admin has set yet.
   */
  byHost: boolean;
  /** Whether a code would go out at once now. */
  ready: boolean;
  /** Why not, in words an admin can act on; null when ready. */
  problem: string | null;
}

/** The sign-in kinds' tags (`email.signin`, `fake.signin`). */
export const SIGN_IN_MAIL_TAGS: ReadonlySet<string> = new Set(
  Object.values(SIGN_IN_MAIL_KINDS).map((kind) => kind.tag),
);

/**
 * Whether a sign-in kind applies without review before the policy and the floor (ADR 0456, 0991):
 * a human admin turned it on (`outbound.setAutoApprove`); or, through the host's built-in mail,
 * no human admin has set it either way (its row's `updated_by` is unset, as migration 0491 and
 * the gatekeeper's first sight leave it), so the operator's verified domain stands for the switch.
 * An admin who turns it off is obeyed there too. A kind the gatekeeper does not mark
 * auto-approvable never applies.
 */
export function signInKindApplies(
  row: { auto_approve: number; auto_approvable: number; updated_by: string | null } | undefined,
  builtIn: boolean,
): { enabled: boolean; byHost: boolean } {
  if (row && !flag(row.auto_approvable)) return { enabled: false, byHost: false };
  if (flag(row?.auto_approve)) return { enabled: true, byHost: false };
  if (builtIn && (row?.updated_by ?? null) === null) return { enabled: true, byHost: true };
  return { enabled: false, byHost: false };
}

/**
 * Whether sign-in codes can go out now through the host's mail connection: chosen, able to send,
 * of a vendor with a sign-in kind, and that kind applying at once under the policy and the floor.
 */
export async function signInMailState(
  db: Kysely<CoreDatabase>,
  floor: GateFloor = {},
  builtIn: HostMailSender | null = null,
): Promise<SignInMailState> {
  const none = { kind: null, autoApproved: false, byHost: false, ready: false } as const;
  const chosen = await loadCustomerEmailConnection(db);
  // No admin's choice: the built-in mail of a host of many clients, when it has one (ADR 0991).
  const usingBuiltIn = !chosen && builtIn != null;
  let vendor: string | null;
  if (usingBuiltIn) {
    if (builtIn.address === null) return { ...none, problem: builtIn.problem };
    vendor = "email-send";
  } else if (!chosen) {
    return {
      ...none,
      problem:
        "no email connection is chosen for the host's mail (an admin chooses it on Settings → Users)",
    };
  } else {
    const target = await resolveChannelTarget(db, "email", chosen);
    if ("problem" in target) return { ...none, problem: target.problem };
    const connection = await db
      .selectFrom("core_integration_connection")
      .select("vendor")
      .where("id", "=", chosen)
      .executeTakeFirst();
    vendor = connection?.vendor ?? null;
  }
  const kind = vendor ? (SIGN_IN_MAIL_KINDS[vendor] ?? null) : null;
  if (!kind) {
    return {
      ...none,
      problem: "the host's mail connection cannot send sign-in codes (use an Email sending one)",
    };
  }
  const row = await db
    .selectFrom("core_outbound_kind")
    .select(["auto_approve", "auto_approvable", "updated_by"])
    .where("tag", "=", kind.tag)
    .executeTakeFirst();
  const { enabled, byHost } = signInKindApplies(row, usingBuiltIn);
  const policy = await loadApprovalPolicy(db);
  const gate = evaluateGate(
    { actor: "automation", risk: "outbound", outbound: { autoApprovable: true, enabled } },
    policy,
    floor,
  );
  if (gate.decision === "auto") {
    return { kind, autoApproved: enabled, byHost, ready: true, problem: null };
  }
  const problem = !enabled
    ? usingBuiltIn
      ? `sign-in codes would wait for review: an admin turns on "${kind.label}" on Settings → Users`
      : `sign-in codes would wait for review: an admin turns on "${kind.label}" (${kind.tag}) on ` +
        "Settings → Users, or its auto-approval on Settings → Integrations"
    : gate.policyDecision !== "auto"
      ? `sign-in codes would wait for review under the ${policy.preset} approval policy: ` +
        `"${kind.label}" applies without review only under Balanced`
      : usingBuiltIn
        ? "sign-in codes would wait for review: your host reviews automatic emails (ask your provider)"
        : "sign-in codes would wait for review: the deployment's approval floor (APPROVAL_FLOOR) " +
          "reviews automations' outbound sends";
  return { kind, autoApproved: enabled, byHost, ready: false, problem };
}

/** The statement that makes a vendor's sign-in kind known (auto-approvable, not auto-approved). */
export function signInKindStatement(db: Kysely<CoreDatabase>, vendor: string, now: string) {
  const kind = SIGN_IN_MAIL_KINDS[vendor];
  if (!kind) return null;
  return db
    .insertInto("core_outbound_kind")
    .values({
      tag: kind.tag,
      vendor,
      label: kind.label,
      auto_approvable: 1,
      auto_approve: 0,
      first_seen_at: now,
      updated_at: now,
    })
    .onConflict((oc) => oc.column("tag").doNothing());
}

/**
 * Sends sign-in mail as the host (ADR 0456): `callAsHost` with purpose `sign-in`, which only the
 * host's own code reaches. The integration host opens a queue that tells the gatekeeper so.
 */
export function signInMailCall(
  runtime: Pick<IntegrationRuntime, "callAsHost">,
  origin: SignInMailOrigin,
): CallIntegration {
  return async (input) => {
    if (!runtime.callAsHost) throw new Error("The integration host cannot send as the host");
    const result = await runtime.callAsHost({
      connectionId: input.connectionId,
      resource: input.resource,
      method: input.method,
      args: input.args,
      purpose: "sign-in",
      origin,
    });
    return { value: result.value, pending: result.pending, applied: result.applied };
  };
}
