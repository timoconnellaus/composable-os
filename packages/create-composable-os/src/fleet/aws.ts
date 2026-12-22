// `cos fleet install` and `cos fleet upgrade` on AWS (stage 70 step 4, ADR 1310): a release on a
// fleet's box, through the engine in @composable-os/release (aws/engine.ts). The fleet is
// `<host id>-<env>` (`composable-staging`); its infrastructure is the private repository's module,
// read from `/<name>/deployment`. The caller's AWS credentials are the deployer role's, from the
// environment (AWS_ACCESS_KEY_ID and the rest, as GitHub's OIDC action or `aws configure
// export-credentials` gives them): no SDK, no profile file.
import { awsCredentialProvider } from "@composable-os/aws";
import {
  awsApiOptions,
  FLEET_SECRETS,
  FleetDeployError,
  type FleetDeployResult,
  installFleet,
  type RegistryAccess,
  upgradeFleet,
} from "@composable-os/release";
import {
  CliError,
  type Deps,
  type Flags,
  latestVersion,
  productOf,
  releaseSource,
  str,
  verified,
} from "../main.ts";
import { canonicalDomain } from "./clients.ts";
import { newFleetKeys } from "./keys.ts";

/** The region a fleet is in when neither `--region` nor AWS_REGION says. */
export const DEFAULT_REGION = "ap-southeast-2";

function environmentOf(flags: Flags): "live" | "staging" {
  const env = str(flags, "env");
  if (env !== "live" && env !== "staging") throw new CliError("--env live|staging is needed");
  return env;
}

function randomSecret(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

/** The engine's context from the CLI's environment: credentials, region, registries. */
export function awsContextOf(flags: Flags, deps: Deps) {
  const { env } = deps;
  const region = str(flags, "region") ?? env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? DEFAULT_REGION;
  for (const key of ["AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"] as const) {
    if (env[key]) deps.redactor.add(env[key] as string);
  }
  const credentials = awsCredentialProvider({
    env: {
      AWS_ACCESS_KEY_ID: env.AWS_ACCESS_KEY_ID,
      AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY,
      AWS_SESSION_TOKEN: env.AWS_SESSION_TOKEN,
    },
    // Where cos runs is not the box: no instance role, so missing keys are said at once.
    instanceRole: false,
  });
  // The release's image registry (GHCR): read with a token that may read its packages, when it is
  // private (the release workflow's GITHUB_TOKEN; COS_IMAGE_TOKEN when another).
  const imageToken = env.COS_IMAGE_TOKEN || env.GITHUB_TOKEN || env.GH_TOKEN || "";
  if (imageToken) deps.redactor.add(imageToken);
  const source = (registry: string): RegistryAccess => ({
    origin: env.COS_IMAGE_REGISTRY_ORIGIN || `https://${registry}`,
    ...(imageToken ? { basic: `cos:${imageToken}` } : {}),
  });
  return {
    api: awsApiOptions({
      region,
      credentials,
      // Tests and the install test on a box in CI: every AWS service at one address.
      ...(env.COS_AWS_ENDPOINT ? { endpoint: env.COS_AWS_ENDPOINT } : {}),
      ...(deps.fetch ? { fetch: deps.fetch } : {}),
    }),
    log: (line: string) => deps.io.out(line),
    source,
    ...(deps.fetch ? { smokeFetch: deps.fetch } : {}),
    ...(env.COS_HEALTH_ORIGIN ? { smokeOrigin: env.COS_HEALTH_ORIGIN } : {}),
    ...(env.COS_BOX_LOGS === "local" ? { boxLogs: "local" as const } : {}),
    ...(deps.smokeDelayMs !== undefined ? { pollMs: deps.smokeDelayMs } : {}),
  };
}

function report(deps: Deps, done: FleetDeployResult): number {
  deps.io.out(
    `Done: ${done.name} runs ${done.version}${done.previous ? ` (it ran ${done.previous})` : ""}.`,
  );
  deps.io.out(`  image ${done.image}`);
  deps.io.out(`  health ${done.smoke}`);
  if (done.sandboxMissing.length) {
    deps.io.out(
      `  no sandbox function yet for ${done.sandboxMissing.join(", ")}: their extension runs wait for it`,
    );
  }
  if (done.failedClients.length) {
    deps.io.err(
      `  migration FAILED for ${done.failedClients.join(", ")}: their schemas were left as they were; fix and run cos fleet upgrade --again`,
    );
    return 1;
  }
  return 0;
}

async function bundleFor(flags: Flags, deps: Deps) {
  const product = productOf(flags, deps);
  const source = releaseSource(flags, deps, product);
  const version = str(flags, "version") ?? (await latestVersion(source, "stable"));
  const { bundle } = await verified(source, version, deps);
  return { product, bundle };
}

/** `cos fleet install --env <e> --domain <d> --callback-hostname <h> [--version] [--region]`. */
export async function fleetInstallAws(flags: Flags, deps: Deps): Promise<number> {
  const environment = environmentOf(flags);
  const domain = canonicalDomain(str(flags, "domain") ?? "");
  const callbackHostname = canonicalDomain(str(flags, "callback-hostname") ?? "");
  if (!domain || !callbackHostname) {
    throw new CliError("--domain <d> and --callback-hostname <h> are needed for a fleet");
  }
  const { product, bundle } = await bundleFor(flags, deps);
  const name = `${product.id}-${environment}`;
  try {
    const done = await installFleet(awsContextOf(flags, deps), {
      name,
      bundle,
      settings: { environment, domain, callbackHostname },
      newSecrets: async () => {
        const keys = await newFleetKeys(environment);
        const secrets: Record<string, string> = {
          COS_ROOT_KEY: keys.rootKey,
          COS_SECRETS_PRIVATE_KEY: keys.secretsPrivateKey,
          COS_BINDING_KEY: keys.bindingKey,
          COS_PROPS_KEY: keys.propsKey,
          BETTER_AUTH_SECRET: randomSecret(),
          CONNECTIONS_KEY: randomSecret(),
        };
        for (const value of Object.values(secrets)) deps.redactor.add(value);
        const unknown = FLEET_SECRETS.filter((s) => !secrets[s]);
        if (unknown.length) throw new CliError(`no value is made for ${unknown.join(", ")}`);
        return { secrets, secretsPublicKey: keys.secretsPublicKey };
      },
    });
    return report(deps, done);
  } catch (error) {
    if (error instanceof FleetDeployError) throw new CliError(error.message);
    throw error;
  }
}

/** `cos fleet upgrade --env <e> [--version] [--again] [--region]`. */
export async function fleetUpgradeAws(flags: Flags, deps: Deps): Promise<number> {
  const environment = environmentOf(flags);
  const { product, bundle } = await bundleFor(flags, deps);
  const name = `${product.id}-${environment}`;
  try {
    const done = await upgradeFleet(awsContextOf(flags, deps), {
      name,
      bundle,
      again: Boolean(flags.again),
    });
    return report(deps, done);
  } catch (error) {
    if (error instanceof FleetDeployError) throw new CliError(error.message);
    throw error;
  }
}
