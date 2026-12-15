// A host of many clients' hostnames (stage 66 step 8, ADR 0619; on AWS since stage 70 step 7,
// aws-edge.ts): what the client commands need of the edge, and the DNS records a client's own
// domain needs.
//
// - **The fleet's own hostnames** (each client's staff, desk and preview hostnames, and the
//   callback hostname, all under the fleet's domain) reach the web process, which decides the
//   client from the registry (ADR 0615).
// - **A client's own domain** (its web hostname, or a staff or desk hostname on its own domain,
//   stage 67 step 13) is made known to the edge by `cos client hostname add`, served once
//   `verify` finds its certificate issued and its `_cos-client` TXT naming the client
//   (`recordsFor`): a web hostname through the front rules in the web process, a staff or desk
//   one as the app.
//
// Every call here finds before it makes, so a re-run of any command converges.

/** What the client adds to its DNS for its own domain, line by line. */
export interface DnsRecordLine {
  type: "TXT" | "CNAME";
  name: string;
  value: string;
  why: string;
}

/** Which Worker a hostname on a client's own domain is routed to: cos-front (web) or cos-app. */
export type OwnDomainWorker = "front" | "app";

/** The Worker a surface's hostname on the client's own domain is routed to. */
export function ownDomainWorker(surface: string): OwnDomainWorker {
  return surface === "web" ? "front" : "app";
}

/** A client's own domain as Cloudflare sees it. */
export interface CustomHostnameState {
  status: string;
  certificate: string;
  /** Hostname and certificate both active at Cloudflare. */
  active: boolean;
}

/**
 * A custom hostname on the zone that this deployment did not make (another deployment's on the
 * same zone, live beside staging, or someone's own): never adopted, re-pointed or deleted.
 */
export class NotOursError extends Error {
  override name = "NotOursError";
}

/**
 * What the commands need of Cloudflare for hostnames. A client's own domain is this deployment's
 * only by the custom hostname id its registry recorded when it made it (registry migration 0799;
 * custom metadata, which could carry an owner, is Enterprise only), and its route only while the
 * route's Worker is this deployment's cos-front.
 */
export interface FleetEdge {
  /** Whether the zone serves clients' own domains (Cloudflare for SaaS set up, `clientDomains`). */
  readonly clientDomains: boolean;
  /**
   * Where a client domain's CNAME points, when not `clients.<domain>` (AWS: the connection
   * group's routing endpoint, stage 70 step 7).
   */
  readonly target?: string | null;
  /** Why the fleet takes no client domains, when `clientDomains` is false and it is not SaaS's. */
  readonly noClientDomains?: string;
  /** A hostname on the fleet's domain, to cos-app. */
  attachFleetHostname(hostname: string): Promise<string>;
  /** Detaches it, only from this deployment's cos-app. */
  detachFleetHostname(hostname: string): Promise<string>;
  /**
   * A client's own domain as a custom hostname: made, or the one `ours` names. One already on the
   * zone that is not `ours` is refused (`NotOursError`), unless `adopt` (the operator's word that
   * this deployment made it and lost its id to a crash). A null id: nothing made yet, because the
   * domain does not point at the fleet yet (CloudFront, stage 70 step 7); `verify` makes it.
   */
  addCustomHostname(
    hostname: string,
    ours: string | null,
    adopt?: boolean,
  ): Promise<{ id: string | null; state: CustomHostnameState }>;
  /** Its state, when the zone's custom hostname is `ours`; null when there is none. */
  customHostnameState(hostname: string, ours: string): Promise<CustomHostnameState | null>;
  /** Its route to cos-front, made once; another Worker's route of it is refused (`NotOursError`). */
  routeToFront(hostname: string): Promise<void>;
  /**
   * A staff or desk hostname on the client's own domain: its route to cos-app, made once; another
   * Worker's route of it is refused (`NotOursError`). Stage 67 step 13.
   */
  routeToApp(hostname: string): Promise<void>;
  /**
   * Its route (when this deployment's `worker`'s: cos-front for a web hostname, cos-app for a
   * staff or desk one) and its custom hostname (when `ours`) gone: what was done.
   */
  removeCustomHostname(
    hostname: string,
    ours: string | null,
    worker?: OwnDomainWorker,
  ): Promise<string>;
  /**
   * The Worker of a route of `<hostname>/*` on the zone when it is not this deployment's `worker`
   * (cos-front by default; another deployment's, or someone's own), else null.
   */
  otherRouteWorker(hostname: string, worker?: OwnDomainWorker): Promise<string | null>;
  /**
   * Sets the zone's fallback origin to `clients.<domain>` when the zone has none (a throwaway run's
   * teardown can leave it so): what was done, or null when there was nothing to do.
   */
  repairFallbackOrigin(): Promise<string | null>;
}

/** The name of the TXT record that says which client a hostname is for. */
export function clientTxtName(hostname: string): string {
  return `_cos-client.${hostname}`;
}

/**
 * The value of that record for a client of one environment: `cos-client=<environment>:<client>`,
 * the client's stamp (packages/db `clientStamp`). The environment is in it because live and
 * staging are two registries with the same client ids, and a staging verify must never pass on
 * live's record (review of #543, M1).
 */
export function clientTxtValue(environment: string, client: string): string {
  return `cos-client=${environment}:${client}`;
}

/**
 * The DNS records a client's own domain needs, in its own DNS (ADR 0619):
 * - a CNAME to the fleet's target, DNS only: with it Cloudflare validates the hostname in real
 *   time and issues its certificate over HTTP (pre-validation by TXT is not supported for a
 *   hostname whose zone is on Cloudflare, and a proxied CNAME, Orange-to-Orange, puts the client's
 *   zone settings first and carries no WebSockets);
 * - a TXT `_cos-client.<hostname>` naming the client, which `cos client hostname verify` reads
 *   itself: Cloudflare's validation proves the hostname points at the fleet, not which client it
 *   is for, so without this a hostname another client's DNS already points at the target could be
 *   claimed for the wrong client.
 */
export function recordsFor(
  hostname: string,
  target: string,
  environment: string,
  client: string,
): DnsRecordLine[] {
  return [
    {
      type: "CNAME",
      name: hostname,
      value: target,
      why: "sends its visitors to the host; DNS only (grey cloud), not proxied",
    },
    {
      type: "TXT",
      name: clientTxtName(hostname),
      value: clientTxtValue(environment, client),
      why: "says which client of the host, and which environment, the domain is for",
    },
  ];
}

/** A TXT lookup: every TXT value at `name` (strings of one record joined), or []. */
export type TxtLookup = (name: string) => Promise<string[]>;

/** TXT records over DNS over HTTPS (Cloudflare's public resolver, JSON). */
export function dohTxt(fetchImpl: typeof fetch = fetch): TxtLookup {
  return async (name) => {
    const response = await fetchImpl(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`,
      { headers: { accept: "application/dns-json" } },
    );
    if (!response.ok) throw new Error(`DNS lookup of ${name} failed (HTTP ${response.status})`);
    const body = (await response.json()) as { Answer?: { type: number; data: string }[] };
    return (body.Answer ?? [])
      .filter((a) => a.type === 16)
      .map((a) => [...a.data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join(""));
  };
}

/**
 * Waits until `https://<hostname>/` answers over HTTPS (any HTTP status: DNS and the certificate
 * work) `times` times running, polling every `intervalMs` for up to `timeoutMs`. One answer is not
 * enough: in the staging check's third run a new staff hostname answered its sign-in page and then
 * failed (no answer at all) on a later request, as its DNS and certificate reached Cloudflare's
 * edges one by one.
 */
export async function reachable(
  hostname: string,
  options: {
    fetch?: typeof fetch;
    timeoutMs?: number;
    intervalMs?: number;
    times?: number;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
  } = {},
): Promise<{ ok: boolean; seconds: number; last: string }> {
  const fetchImpl = options.fetch ?? fetch;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const times = options.times ?? 3;
  const start = now();
  let streak = 0;
  let last = "no answer yet";
  for (;;) {
    try {
      const response = await fetchImpl(`https://${hostname}/`, {
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
      });
      await response.body?.cancel();
      streak += 1;
      last = `HTTP ${response.status}`;
    } catch (error) {
      streak = 0;
      last = (error as { cause?: { code?: string } }).cause?.code ?? (error as Error).message;
    }
    const seconds = (now() - start) / 1000;
    if (streak >= times) return { ok: true, seconds, last };
    // Time runs out only while it does not answer: a run of answers is let finish.
    if (streak === 0 && now() - start >= (options.timeoutMs ?? 15 * 60 * 1000)) {
      return { ok: false, seconds, last };
    }
    await sleep(streak ? 3_000 : (options.intervalMs ?? 10_000));
  }
}
