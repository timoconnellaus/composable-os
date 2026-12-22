// The RPC surface cos-app calls over the RUNNER service binding. Kept free of the Worker's Env so
// cos-app can import the types without type-checking runner source against its own Env.
import type {
  AutomationHost,
  ExtensionHost,
  IntegrationRuntime,
  ShippedInstallResult,
} from "@composable-os/core";

export interface PingResult {
  ok: true;
  worker: "cos-runner";
  time: string;
}

/**
 * The runner's methods: liveness and the extension host (ADR 0025), its source in the client's
 * schema.
 */
export interface RunnerRpc extends ExtensionHost, AutomationHost {
  /** Liveness check, shown on cos-app's /api/health. */
  ping(): Promise<PingResult>;
  /** Installs or upgrades the shipped extensions bundled with this release, via extension.install. */
  installShipped(): Promise<ShippedInstallResult[]>;
  /** The IntegrationRuntime port (stage 6a, ADR 0110), one method at a time. */
  integration<K extends keyof IntegrationRuntime>(
    method: K,
    input: Parameters<NonNullable<IntegrationRuntime[K]>>[0],
  ): ReturnType<NonNullable<IntegrationRuntime[K]>>;
  /** Proxies a public /gatekeeper/<vendor>/* request to that gatekeeper. */
  gatekeeperFetch(vendor: string, request: Request): Promise<Response>;
}
