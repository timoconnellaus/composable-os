// The push gatekeeper as a module of the connections process (stage 148, ADR 2080). Alerts go to
// the phones people are signed in on, with the business's own Apple and Google keys. One resource,
// the app (`push://app`), and only the host's own alerts may use its session: a routine message
// to a customer (`push`) and a notice to a member of staff (`staff-push`). Every other caller is
// refused, not reviewed: an alert has no free path. What may be sent, to whom and when is decided
// by the host before it comes here (packages/core/src/routine-mail/pushes.ts and
// notifications/push.ts).
//
// Once per phone and key: `done:<key>:<phone>` is written before the platform is called and
// settled after. Asked again, a phone that was told is skipped; one whose mark was left by a
// process that stopped may have been told, so it is `unknown` and never sent again.
//
// Nothing here holds a token, a title or a body: the marks name the host's ids, and the record of
// each send says how many phones it went to. The provider code (the interface, Apple's and
// Google's, the fake) is packages/gatekeeper-push's.

import { clientOf } from "@composable-os/db/client-environment";
import { parseMessage } from "../../../../../packages/gatekeeper-push/src/message.ts";
import {
  type PushEnv,
  type PushProvider,
  providerFor,
  providerModule,
} from "../../../../../packages/gatekeeper-push/src/provider.ts";
import { isHostAlerts, REFUSED } from "../../../../../packages/gatekeeper-push/src/queue-class.ts";
import type {
  PushMessage,
  PushOutcome,
  PushPhone,
  PushResult,
} from "../../../../../packages/gatekeeper-push/src/types.js";
import TYPES_CODE from "../../../../../packages/gatekeeper-push/src/types.txt";
import type { AccountContext, Gatekeeper, ResourceContext, Session } from "../gatekeeper.ts";

/** The app: the one resource, matching `PUSH_APP_URL` in packages/core/src/push/devices.ts. */
const APP_URL = "push://app";
const DAY_MS = 24 * 60 * 60 * 1000;
/** A phone's mark is kept this long (the host tries again for minutes). */
const MARK_KEEP_MS = 30 * DAY_MS;

type Mark = { at: number; outcome: PushOutcome | "busy" };

/**
 * The process's push settings a client may read: on a host of one business, its own; on a host of
 * many, none, so no alert goes on the operator's keys (as texts, ADR 0616).
 */
function pushEnv(account: AccountContext): PushEnv {
  const vars = clientOf(account.vars) === null ? account.vars : {};
  return {
    PUSH_PROVIDER: vars.PUSH_PROVIDER,
    PUSH_APPLE_KEY: vars.PUSH_APPLE_KEY,
    PUSH_APPLE_KEY_ID: vars.PUSH_APPLE_KEY_ID,
    PUSH_APPLE_TEAM_ID: vars.PUSH_APPLE_TEAM_ID,
    PUSH_APPLE_APP_ID: vars.PUSH_APPLE_APP_ID,
    PUSH_APPLE_SANDBOX: vars.PUSH_APPLE_SANDBOX,
    PUSH_GOOGLE_KEY: vars.PUSH_GOOGLE_KEY,
    PUSH_FAKE_SECRET: vars.PUSH_FAKE_SECRET,
    BASE_URL: account.baseUrl,
  };
}

/** Drops marks past their use: one sweep a day, so a send never reads the whole set. */
async function sweep(resource: ResourceContext): Promise<void> {
  const last = await resource.state.get<number>("swept");
  if (last !== null && Date.now() - last < DAY_MS) return;
  await resource.state.put("swept", Date.now());
  for (const [key, mark] of await resource.state.list<Mark>("done:")) {
    if (Date.now() - mark.at > MARK_KEEP_MS) await resource.state.delete(key);
  }
}

async function toPhone(
  resource: ResourceContext,
  provider: PushProvider,
  message: PushMessage,
  phone: PushPhone,
): Promise<{ outcome: PushOutcome; why?: string }> {
  const slot = `done:${message.idempotencyKey}:${phone.id}`;
  const mark = await resource.state.get<Mark>(slot);
  if (mark) {
    return mark.outcome === "busy"
      ? { outcome: "unknown", why: "an earlier try was cut off, so it may have gone" }
      : { outcome: mark.outcome };
  }
  await resource.state.put(slot, { at: Date.now(), outcome: "busy" } satisfies Mark);
  const answer = await provider.send({
    platform: phone.platform,
    token: phone.token,
    title: message.title,
    body: message.body,
    open: message.open,
    expiresAt: message.expiresAt ?? null,
  });
  if (answer.outcome === "later") await resource.state.delete(slot);
  else {
    await resource.state.put(slot, { at: Date.now(), outcome: answer.outcome } satisfies Mark);
  }
  return answer;
}

export const pushGatekeeper: Gatekeeper = {
  vendor: "push",

  describe() {
    return { displayName: "Phone alerts", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: the provider and its keys are the deployment's settings.
  },

  async describeAccount() {
    return { label: "Phone alerts" };
  },

  /** Nothing to revoke: the account holds no credentials; the keys belong to the deployment. */
  async revoke() {},

  async supportedResources() {
    return [
      {
        urlPattern: APP_URL,
        title: "The app",
        description:
          "Send the host's own alerts to the phones people are signed in on, with the " +
          "business's own Apple and Google keys. Nothing else can send one.",
        grantable: false,
      },
    ];
  },

  /** The app, once this deployment has a provider set up with its keys. */
  async bind(account, url) {
    if (url !== APP_URL) throw new Error(`Not a push resource: ${String(url).slice(0, 200)}`);
    const found = providerModule(pushEnv(account));
    if ("problem" in found) throw new Error(found.problem);
    return {
      url: APP_URL,
      pattern: APP_URL,
      title: "Alerts to the app",
      tsType: "PushSession",
      bindingName: "PUSH",
    };
  },

  session(context) {
    const session = {
      /** Sends one alert to each phone named, once per phone and key: the host's alerts only. */
      async send(input: PushMessage): Promise<PushResult> {
        if (!(await isHostAlerts(context.queue))) throw new Error(REFUSED);
        const message = parseMessage(input);
        const provider = providerFor(pushEnv(context));
        const count = message.phones.length;
        await context.queue.authorizeObservation({
          title: "Send an alert",
          description: `The host sent an alert to ${count} ${count === 1 ? "phone" : "phones"}.`,
        } as never);
        const answers = await Promise.all(
          message.phones.map(async (phone) => ({
            id: phone.id,
            ...(await toPhone(context, provider, message, phone)),
          })),
        );
        await sweep(context);
        const why = answers.find((a) => a.why)?.why;
        return {
          phones: answers.map(({ id, outcome }) => ({ id, outcome })),
          ...(why ? { why } : {}),
        };
      },
    };
    return session as unknown as Session;
  },

  /** An alert is never queued for a person, so there is nothing to apply. */
  async apply(_context, action) {
    throw new Error(`Unknown pending action: ${action}`);
  },

  async reject() {
    return undefined;
  },
};
