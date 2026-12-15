// A fleet's hostnames on AWS (stage 70 step 7, ADR 1310 decision 35): the `FleetEdge` the client
// commands call, over CloudFront.
//
// - **The fleet's own hostnames** (a client's staff, desk and preview hostnames, the callback
//   hostname) are under the fleet's domain, which the fleet distribution serves whole (`<domain>`
//   and `*.<domain>`, one wildcard certificate, the module's): nothing is attached or detached per
//   client, and the web process decides the client from the registry.
// - **A client's own domain** is a distribution tenant of the fleet's multi-tenant distribution
//   (`cloudfront.clients` in the contract), with a CloudFront-managed certificate for that one
//   name. The client adds a CNAME to the connection group's routing endpoint, which lets CloudFront
//   answer the certificate's HTTP validation itself, and the `_cos-client` TXT that names it. Each
//   tenant is tagged with the fleet; the deployer role can change only its own fleet's. The
//   registry keeps the tenant's id where it kept a Cloudflare custom hostname's
//   (`customHostnameId`). There are no routes: the web process applies the front rules to a
//   verified web hostname and serves a staff or desk one as the app (apps/app src/node/front.ts).
import {
  AwsApiError,
  type AwsApiOptions,
  CloudFrontClient,
  type Deployment,
  type TenantState,
  tenantName,
} from "@composable-os/release";
import { type CustomHostnameState, type FleetEdge, NotOursError } from "./hostnames.ts";

export interface AwsEdgeInput {
  api: AwsApiOptions;
  /** The fleet's name (`composable-staging`): its tenants' tag and their names' start. */
  name: string;
  deployment: Deployment;
  /** The connection group's routing endpoint, read once by the caller (null: no client domains). */
  target: string | null;
  /** Between tries while a disabled tenant finishes deploying (tests: 0). */
  pollMs?: number;
}

/** The connection group's routing endpoint, or null when the fleet offers no client domains. */
export async function clientDomainTarget(
  api: AwsApiOptions,
  deployment: Deployment,
): Promise<string | null> {
  const clients = deployment.cloudfront.clients;
  if (!clients) return null;
  return new CloudFrontClient(api).routingEndpoint(clients.connectionGroupId);
}

/** CloudFront's refusal of a tenant for a domain that does not point at it yet. */
export function waitsForDns(error: unknown): boolean {
  return (
    error instanceof AwsApiError &&
    error.status === 400 &&
    error.type === "InvalidArgument" &&
    /not pointing to a valid CloudFront resource|Could not verify Domain Name ownership/i.test(
      error.message,
    )
  );
}

function stateOf(tenant: TenantState, certificate: string): CustomHostnameState {
  return {
    status: tenant.enabled ? tenant.status || "unknown" : "disabled",
    certificate,
    active: tenant.enabled && certificate === "issued",
  };
}

/** The fleet's edge on CloudFront. */
export function awsEdge(input: AwsEdgeInput): FleetEdge {
  const cloudfront = new CloudFrontClient(input.api);
  const clients = input.deployment.cloudfront.clients;
  const fleetHostname = (hostname: string) =>
    `${hostname}: served by the fleet's distribution (its wildcard), nothing to attach`;
  const refuseOther = (hostname: string, tenant: TenantState | null): never => {
    throw new NotOursError(
      `${hostname} is already a tenant of CloudFront${tenant?.fleet ? ` (${tenant.fleet}'s)` : ""} that this fleet did not make: it is not taken over`,
    );
  };
  /** The tenant serving `hostname`, whoever's; an AccessDenied is another fleet's. */
  const tenantServing = async (hostname: string): Promise<TenantState | null | "other"> => {
    try {
      return await cloudfront.tenantByDomain(hostname);
    } catch (error) {
      if (error instanceof AwsApiError && (error.status === 403 || error.type === "AccessDenied")) {
        return "other";
      }
      throw error;
    }
  };
  return {
    target: input.target,
    clientDomains: clients !== null,
    ...(clients
      ? {}
      : {
          noClientDomains: `this fleet offers no client domains (/${input.name}/deployment's cloudfront.clients is null)`,
        }),
    async attachFleetHostname(hostname) {
      return fleetHostname(hostname);
    },
    async detachFleetHostname(hostname) {
      return `${hostname}: served by the fleet's distribution, nothing to detach`;
    },
    async addCustomHostname(hostname, ours, adopt = false) {
      if (!clients) throw new Error("this fleet offers no client domains (cloudfront.clients)");
      if (ours) {
        const mine = await cloudfront.getTenant(ours);
        if (mine && mine.domains.includes(hostname)) {
          const certificate = (await cloudfront.certificate(mine.id))?.status ?? "none";
          return { id: mine.id, state: stateOf(mine, certificate) };
        }
      }
      const serving = await tenantServing(hostname);
      if (serving === "other") return refuseOther(hostname, null);
      if (serving) {
        if (serving.fleet !== input.name || !adopt) return refuseOther(hostname, serving);
        const certificate = (await cloudfront.certificate(serving.id))?.status ?? "none";
        return { id: serving.id, state: stateOf(serving, certificate) };
      }
      let made: TenantState;
      try {
        made = await cloudfront.createTenant({
          name: tenantName(input.name, hostname),
          distributionId: clients.distributionId,
          connectionGroupId: clients.connectionGroupId,
          domain: hostname,
          fleet: input.name,
        });
      } catch (error) {
        if (
          error instanceof AwsApiError &&
          (error.type === "CNAMEAlreadyExists" || error.type === "EntityAlreadyExists")
        ) {
          return refuseOther(hostname, null);
        }
        // CloudFront makes a tenant with a CloudFront-validated certificate only for a domain
        // that already points at it (staging, 2026-12-15): until the client's CNAME is in place
        // nothing is made, and `verify` makes it.
        if (waitsForDns(error)) {
          return {
            id: null,
            state: { status: "waiting for its CNAME", certificate: "none", active: false },
          };
        }
        throw error;
      }
      return { id: made.id, state: stateOf(made, "pending-validation") };
    },
    async customHostnameState(hostname, ours) {
      const tenant = await cloudfront.getTenant(ours);
      if (!tenant) return null;
      if (!tenant.domains.includes(hostname)) {
        throw new NotOursError(
          `the tenant ${ours} serves ${tenant.domains.join(", ")}, not ${hostname}`,
        );
      }
      const certificate = await cloudfront.certificate(tenant.id);
      // Issued but not yet on the tenant: put on it, so CloudFront serves the domain with it.
      if (
        certificate?.status === "issued" &&
        certificate.arn &&
        tenant.certificateArn !== certificate.arn
      ) {
        return stateOf(await cloudfront.attachCertificate(tenant, certificate.arn), "issued");
      }
      return stateOf(tenant, certificate?.status ?? "none");
    },
    // No routes on AWS: the web process serves a verified hostname by its surface.
    async routeToFront() {},
    async routeToApp() {},
    async removeCustomHostname(hostname, ours) {
      if (!ours) return `${hostname}: no tenant this fleet made`;
      const done = await cloudfront.deleteTenant(ours, {
        ...(input.pollMs !== undefined ? { pollMs: input.pollMs } : {}),
      });
      return `${hostname}: ${done}`;
    },
    async otherRouteWorker(hostname) {
      const serving = await tenantServing(hostname);
      if (serving === "other") return "another fleet's tenant";
      if (serving && serving.fleet !== input.name) return `${serving.fleet ?? "no fleet"}'s tenant`;
      return null;
    },
    async repairFallbackOrigin() {
      return null;
    },
  };
}
