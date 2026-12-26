// The interface a push provider implements (ADR 2080), and which one this deployment uses. The
// keys are the business's own, made in its own Apple and Google accounts and set by a person as
// settings of the connections process only: never in product.ts, never readable back, never in
// web or worker. One real provider (`direct`) reaches both phone platforms; a relay such as a
// phone framework's own service would be a second module in `PUSH_PROVIDERS` and one setting.

import { directPushProvider, directUnavailable } from "./direct.js";
import { fakePushProvider } from "./fake.js";
import type { PushOpen, PushOutcome } from "./types.js";

/** One alert to one phone. */
export interface PhoneAlert {
  platform: "ios" | "android";
  token: string;
  title: string;
  body: string;
  open: PushOpen | null;
  expiresAt: string | null;
}

/** What the provider did. `why` never holds the token, a key or the alert's words. */
export interface Sent {
  outcome: PushOutcome;
  why?: string;
}

export interface PushProvider {
  readonly name: string;
  /** Sends one alert to one phone. Never throws: what it cannot tell is `unknown`. */
  send(alert: PhoneAlert): Promise<Sent>;
}

/** The settings a provider module reads (the connections process's own). */
export type PushEnv = {
  PUSH_PROVIDER?: string | undefined;
  /** Apple: the .p8 key's text, its id, the team it belongs to, and the app's bundle id. */
  PUSH_APPLE_KEY?: string | undefined;
  PUSH_APPLE_KEY_ID?: string | undefined;
  PUSH_APPLE_TEAM_ID?: string | undefined;
  PUSH_APPLE_APP_ID?: string | undefined;
  /** `true` for an app built for testing on a phone, which Apple's test service reaches. */
  PUSH_APPLE_SANDBOX?: string | undefined;
  /** Google: the service account's key file, as JSON. */
  PUSH_GOOGLE_KEY?: string | undefined;
  BASE_URL?: string | undefined;
  /** Any value lets the fake run off this machine (a staging host): `PUSH_FAKE_SECRET`. */
  PUSH_FAKE_SECRET?: string | undefined;
};

export interface ProviderModule {
  title: string;
  /** Why it cannot be used here, if it cannot. Names the setting, never its value. */
  unavailable(env: PushEnv): string | undefined;
  open(env: PushEnv): PushProvider;
}

function local(env: PushEnv): boolean {
  try {
    const { protocol, hostname } = new URL(env.BASE_URL || "http://localhost:5173");
    return protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export const PUSH_PROVIDERS: Readonly<Record<string, ProviderModule>> = {
  direct: {
    title: "Apple and Google",
    unavailable: directUnavailable,
    open: (env) => directPushProvider(env),
  },
  fake: {
    title: "Fake provider (development)",
    unavailable: (env) =>
      env.PUSH_FAKE_SECRET || local(env)
        ? undefined
        : "The fake push provider runs only on localhost, or where PUSH_FAKE_SECRET is set on the " +
          "connections process.",
    open: () => fakePushProvider(),
  },
};

/** The provider PUSH_PROVIDER names, or why there is none to use. */
export function providerModule(
  env: PushEnv,
  modules: Readonly<Record<string, ProviderModule>> = PUSH_PROVIDERS,
): { name: string; module: ProviderModule } | { problem: string } {
  const name = env.PUSH_PROVIDER ?? "";
  if (!name) {
    return {
      problem:
        "Alerts to phones are not set up in this deployment: PUSH_PROVIDER names the provider, and " +
        "a person sets its keys as settings of the connections process.",
    };
  }
  const module = Object.hasOwn(modules, name) ? modules[name] : undefined;
  if (!module) return { problem: "PUSH_PROVIDER names no push provider of this release." };
  const why = module.unavailable(env);
  return why ? { problem: why } : { name, module };
}

/** The provider to send through, or an Error saying why there is none. */
export function providerFor(
  env: PushEnv,
  modules: Readonly<Record<string, ProviderModule>> = PUSH_PROVIDERS,
): PushProvider {
  const found = providerModule(env, modules);
  if ("problem" in found) throw new Error(found.problem);
  return found.module.open(env);
}
