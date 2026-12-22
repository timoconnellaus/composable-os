// A fleet's keys (stage 66 step 7, ADR 0618): made once by `cos fleet install` on AWS, which writes
// each into `/<name>/secret/` as a SecureString and prints none (aws.ts). Staging and live never
// share keys.
import { newHostKeys } from "@composable-os/db/registry-sealing";
import type { FleetKeys } from "@composable-os/release";

export const KEYS_FORMAT = "cos-fleet-keys/1";

export interface KeysFile extends FleetKeys {
  format: typeof KEYS_FORMAT;
  environment: "live" | "staging";
  /** Public: what the operator's command seals given secrets to. */
  secretsPublicKey: string;
  createdAt: string;
}

function randomKey(): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    // The host refuses a key of fewer than 16 distinct byte values (ADR 0616): draw again.
    if (new Set(bytes).size < 16) continue;
    return Buffer.from(bytes).toString("base64url");
  }
}

/** New keys for a fleet deployment (one environment's; staging and live never share). */
export async function newFleetKeys(environment: "live" | "staging"): Promise<KeysFile> {
  const host = await newHostKeys();
  const bindingKey = randomKey();
  let propsKey = randomKey();
  while (propsKey === bindingKey) propsKey = randomKey();
  return {
    format: KEYS_FORMAT,
    environment,
    rootKey: host.rootKey,
    secretsPrivateKey: host.secretsPrivateKey,
    secretsPublicKey: host.secretsPublicKey,
    bindingKey,
    propsKey,
    createdAt: new Date().toISOString(),
  };
}
