// The host's own mail (ADRs 0419, 0455, 0456), on the one connection a human admin chose for it
// (`customer.settings` `emailConnectionId`), sent by the system user, never by a staff member. With
// none chosen, on a host of many clients, the host's built-in mail: `no-reply@` the sender domain
// the operator verified for the client (ADR 0991), which the runner keeps.
//
// - Sign-in codes, staff and customer: `signInMailCall`, the host's `callAsHost` with purpose
//   `sign-in`, so the gatekeeper gives the send its sign-in kind. They are ready only while that
//   kind applies at once (`signInMailState`); otherwise sign-in by code says it is not set up.
// - The invite notice: an ordinary send (`hostMailCall`, origin `system.staff-mail`). It holds no
//   secret, may wait for review, and never holds back a code (the sign-in kind is independent).
import { identityProviderKind, type StaffCodes } from "@composable-os/auth";
import {
  CUSTOMER_MAIL_ORIGIN,
  customerCodeTarget,
  type HostMail,
  hostMailCall,
  hostMailSenderInUse,
  parseFloor,
  practitionerInviteEmail,
  STAFF_MAIL_ORIGIN,
  sendCustomerCode,
  sendEmail,
  signInMailCall,
  signInMailState,
  staffCodeEmail,
  staffInviteEmail,
} from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { perClientMissing } from "@composable-os/db/client-entries";
import { clientOf } from "@composable-os/db/client-environment";
import { productName } from "@composable-os/product";
import { product } from "@composable-os/products/active";
import { integrationRuntimeFor } from "./integrations.ts";
import type { OperationsEnv } from "./operations.ts";

type MailEnv = OperationsEnv & {
  IDENTITY_PROVIDER?: string;
  /** The business's web app (customer and practitioner sign-in), when it is set. */
  CUSTOMER_AUTH_URL?: string;
};

/** Null when sign-in codes go out at once now, or why not, for an admin to act on. */
export async function signInMailProblem(env: MailEnv): Promise<string | null> {
  const runtime = integrationRuntimeFor(env);
  if (!runtime) return "the integration host is not bound";
  const state = await signInMailState(
    createCrmDb(env.DB).query,
    parseFloor(env.APPROVAL_FLOOR),
    await hostMailSenderInUse(createCrmDb(env.DB).query, runtime),
  );
  return state.problem;
}

/**
 * Sends one sign-in code as the host, for a customer, a staff member or a practitioner. Throws
 * unless sent. A practitioner's code is the staff code's fixed template on the staff mail origin
 * (ADR 0581): the gatekeeper gives the sign-in kind only to that template, and the words name no
 * hat.
 */
export async function sendSignInCode(
  env: MailEnv,
  audience: "customer" | "staff" | "practitioner",
  message: { to: string; code: string },
): Promise<void> {
  const runtime = integrationRuntimeFor(env);
  if (!runtime) throw new Error("The integration host is not bound");
  const target = await customerCodeTarget(
    createCrmDb(env.DB).query,
    await hostMailSenderInUse(createCrmDb(env.DB).query, runtime),
  );
  if ("problem" in target) throw new Error(target.problem);
  const call = signInMailCall(
    runtime,
    audience === "customer" ? CUSTOMER_MAIL_ORIGIN.automationId : STAFF_MAIL_ORIGIN.automationId,
  );
  if (audience === "customer") {
    // Throws when the send was queued or failed: the code is then deleted (ADR 0455).
    await sendCustomerCode(call, target.target, message);
    return;
  }
  const outcome = await sendEmail(call, target.target, {
    to: message.to,
    ...staffCodeEmail(productName(product), message.code),
  });
  if (outcome.status !== "sent") throw new Error("The sign-in code was queued, not sent");
}

/** Staff sign-in codes for this env (packages/auth asks for them by env). */
export function staffCodesFor(env: MailEnv): StaffCodes {
  return {
    ready: () => signInMailProblem(env),
    send: (message) => sendSignInCode(env, "staff", message),
  };
}

/** A client's staff address from its environment, or undefined (said, in the logs). */
function staffAddress(env: object): string | undefined {
  const missing = perClientMissing(env, "APP_ORIGIN");
  if (missing) {
    console.error(`staff invite: ${missing}`);
    return undefined;
  }
  return String((env as { APP_ORIGIN?: string }).APP_ORIGIN).replace(/\/+$/, "");
}

/** The host's mail as a staff call sees it: the invite notice, with where to sign in. */
export function hostMailFor(env: MailEnv, requestOrigin: string | undefined): HostMail {
  // On a many-client host the invite's link is the client's own staff address, from its
  // environment (APP_ORIGIN, from its staff hostname, ADR 0616), never the request's; a client
  // with none gets no invite, and the log says why.
  const appOrigin = clientOf(env) === null ? requestOrigin : staffAddress(env);
  const staffSignIn = identityProviderKind(env) === "cloudflare-access" ? "access" : "code";
  return {
    staffSignIn,
    signInMailProblem: () => signInMailProblem(env),
    sendSignInCode: (message) => sendSignInCode(env, "staff", message),
    async sendPractitionerInvite({ to, invitedBy, discipline }) {
      try {
        const runtime = integrationRuntimeFor(env);
        if (!runtime) return "not_sent";
        const target = await customerCodeTarget(
          createCrmDb(env.DB).query,
          await hostMailSenderInUse(createCrmDb(env.DB).query, runtime),
        );
        if ("problem" in target) return "not_sent";
        const call = hostMailCall(
          runtime,
          `${invitedBy} invited a practitioner`,
          STAFF_MAIL_ORIGIN,
        );
        const outcome = await sendEmail(call, target.target, {
          to,
          ...practitionerInviteEmail(
            productName(product),
            invitedBy,
            discipline,
            env.CUSTOMER_AUTH_URL?.trim() || null,
          ),
        });
        return outcome.status === "sent" ? "sent" : "pending";
      } catch (error) {
        console.error(
          "practitioner invite email not sent",
          error instanceof Error ? error.message : error,
        );
        return "not_sent";
      }
    },
    async sendStaffInvite({ to, invitedBy }) {
      try {
        const runtime = integrationRuntimeFor(env);
        if (!runtime || !appOrigin) return "not_sent";
        const target = await customerCodeTarget(
          createCrmDb(env.DB).query,
          await hostMailSenderInUse(createCrmDb(env.DB).query, runtime),
        );
        if ("problem" in target) return "not_sent";
        const call = hostMailCall(
          runtime,
          `${invitedBy} invited a staff member`,
          STAFF_MAIL_ORIGIN,
        );
        const outcome = await sendEmail(call, target.target, {
          to,
          ...staffInviteEmail(productName(product), invitedBy, `${appOrigin}/sign-in`),
        });
        return outcome.status === "sent" ? "sent" : "pending";
      } catch (error) {
        console.error("invite email not sent", error instanceof Error ? error.message : error);
        return "not_sent";
      }
    },
  };
}
