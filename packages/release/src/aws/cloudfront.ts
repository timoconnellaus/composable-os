// A client's own domain on CloudFront (stage 70 step 7, ADR 1310 decision 35): a distribution
// tenant per domain on the fleet's multi-tenant distribution (contract's `cloudfront.clients`),
// with a CloudFront-managed certificate for that one name. The domain's owner points a CNAME at the
// connection group's routing endpoint; CloudFront then serves the certificate's HTTP validation
// token itself (`ValidationTokenHost` cloudfront) and ACM issues it. Each tenant is named for the
// fleet and the domain and tagged with the fleet, which the deployer role may change only so
// tagged. The API is REST and XML (2020-05-31), global, signed in us-east-1.
import { AwsApiError, type AwsApiOptions, awsCall, xmlEscape, xmlValue, xmlValues } from "./api.ts";
import { FLEET_TAG } from "./ses.ts";

const XMLNS = "http://cloudfront.amazonaws.com/doc/2020-05-31/";
const ORIGIN = "https://cloudfront.amazonaws.com";

export interface TenantState {
  id: string;
  name: string;
  enabled: boolean;
  /** The tenant's own status (Deployed, InProgress). */
  status: string;
  domains: string[];
  /** Its fleet tag, when the answer carries one. */
  fleet: string | null;
  distributionId: string;
  connectionGroupId: string;
  /** The certificate it serves (`Customizations`), null until one is attached. */
  certificateArn: string | null;
  etag: string;
}

export interface CertificateState {
  /** pending-validation, issued, inactive, expired, validation-timed-out, revoked, failed. */
  status: string;
  /** The ACM certificate's ARN, once requested. */
  arn: string | null;
}

/** The tenant's name for a client's domain: `<fleet>-<domain>`, as CloudFront allows. */
export function tenantName(fleet: string, domain: string): string {
  const name = `${fleet}-${domain}`.replace(/[^a-zA-Z0-9.-]/g, "-");
  if (name.length > 128) throw new Error(`${domain} makes a tenant name longer than 128`);
  return name;
}

function tenantOf(xml: string, etag: string): TenantState {
  const tags = xmlValues(xml, "Tag");
  const fleetTag = tags.find((t) => xmlValue(t, "Key") === FLEET_TAG);
  return {
    id: xmlValue(xml, "Id") ?? "",
    name: xmlValue(xml, "Name") ?? "",
    enabled: xmlValue(xml, "Enabled") === "true",
    status: xmlValues(xml, "Status").at(-1) ?? "",
    domains: xmlValues(xml, "Domain"),
    fleet: fleetTag ? (xmlValue(fleetTag, "Value") ?? null) : null,
    distributionId: xmlValue(xml, "DistributionId") ?? "",
    connectionGroupId: xmlValue(xml, "ConnectionGroupId") ?? "",
    certificateArn: (() => {
      const customizations = xmlValue(xml, "Customizations");
      const certificate = customizations ? xmlValue(customizations, "Certificate") : null;
      return certificate ? xmlValue(certificate, "Arn") : null;
    })(),
    etag,
  };
}

export class CloudFrontClient {
  readonly options: AwsApiOptions;
  constructor(options: AwsApiOptions) {
    this.options = options;
  }

  #call(method: string, path: string, body?: string, headers: Record<string, string> = {}) {
    return awsCall(this.options, {
      service: "cloudfront",
      region: "us-east-1",
      origin: ORIGIN,
      method,
      path: `/2020-05-31${path}`,
      headers: { ...(body ? { "content-type": "text/xml" } : {}), ...headers },
      ...(body ? { body } : {}),
    });
  }

  /** The connection group's routing endpoint: where a client domain's CNAME points. */
  async routingEndpoint(connectionGroupId: string): Promise<string> {
    const got = await this.#call(
      "GET",
      `/connection-group/${encodeURIComponent(connectionGroupId)}`,
    );
    const endpoint = xmlValue(got.text, "RoutingEndpoint");
    if (!endpoint) throw new Error(`connection group ${connectionGroupId} has no routing endpoint`);
    return endpoint;
  }

  /** A tenant by its id or name; null when there is none. */
  async getTenant(identifier: string): Promise<TenantState | null> {
    try {
      const got = await this.#call("GET", `/distribution-tenant/${encodeURIComponent(identifier)}`);
      return tenantOf(got.text, got.headers.get("etag") ?? "");
    } catch (error) {
      if (error instanceof AwsApiError && error.status === 404) return null;
      throw error;
    }
  }

  /** The tenant serving a domain, whoever's it is; null when none does. */
  async tenantByDomain(domain: string): Promise<TenantState | null> {
    try {
      const got = await this.#call(
        "GET",
        `/distribution-tenant?domain=${encodeURIComponent(domain)}`,
      );
      return tenantOf(got.text, got.headers.get("etag") ?? "");
    } catch (error) {
      if (error instanceof AwsApiError && error.status === 404) return null;
      throw error;
    }
  }

  /** Makes a tenant for one domain, with a CloudFront-managed certificate for it. */
  async createTenant(input: {
    name: string;
    distributionId: string;
    connectionGroupId: string;
    domain: string;
    fleet: string;
  }): Promise<TenantState> {
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<CreateDistributionTenantRequest xmlns="${XMLNS}">
  <DistributionId>${xmlEscape(input.distributionId)}</DistributionId>
  <Name>${xmlEscape(input.name)}</Name>
  <Domains><DomainItem><Domain>${xmlEscape(input.domain)}</Domain></DomainItem></Domains>
  <ConnectionGroupId>${xmlEscape(input.connectionGroupId)}</ConnectionGroupId>
  <Enabled>true</Enabled>
  <ManagedCertificateRequest>
    <ValidationTokenHost>cloudfront</ValidationTokenHost>
    <PrimaryDomainName>${xmlEscape(input.domain)}</PrimaryDomainName>
    <CertificateTransparencyLoggingPreference>enabled</CertificateTransparencyLoggingPreference>
  </ManagedCertificateRequest>
  <Tags><Items><Tag><Key>${FLEET_TAG}</Key><Value>${xmlEscape(input.fleet)}</Value></Tag></Items></Tags>
</CreateDistributionTenantRequest>`;
    const made = await this.#call("POST", "/distribution-tenant", body);
    return tenantOf(made.text, made.headers.get("etag") ?? "");
  }

  /** The tenant's managed certificate's state; null when it has none yet. */
  async certificate(identifier: string): Promise<CertificateState | null> {
    try {
      const got = await this.#call("GET", `/managed-certificate/${encodeURIComponent(identifier)}`);
      return {
        status: xmlValue(got.text, "CertificateStatus") ?? "unknown",
        arn: xmlValue(got.text, "CertificateArn"),
      };
    } catch (error) {
      if (error instanceof AwsApiError && error.status === 404) return null;
      throw error;
    }
  }

  /**
   * Puts an issued managed certificate on its tenant. CloudFront issues it but serves the domain
   * with it only once the tenant names it (staging, 2026-12-15: a handshake failure until then).
   */
  async attachCertificate(tenant: TenantState, arn: string): Promise<TenantState> {
    const domains = tenant.domains
      .map((d) => `<DomainItem><Domain>${xmlEscape(d)}</Domain></DomainItem>`)
      .join("");
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<UpdateDistributionTenantRequest xmlns="${XMLNS}">
  <DistributionId>${xmlEscape(tenant.distributionId)}</DistributionId>
  <Domains>${domains}</Domains>
  <Customizations><Certificate><Arn>${xmlEscape(arn)}</Arn></Certificate></Customizations>
  <ConnectionGroupId>${xmlEscape(tenant.connectionGroupId)}</ConnectionGroupId>
  <Enabled>${tenant.enabled}</Enabled>
</UpdateDistributionTenantRequest>`;
    const put = await this.#call(
      "PUT",
      `/distribution-tenant/${encodeURIComponent(tenant.id)}`,
      body,
      { "if-match": tenant.etag },
    );
    return tenantOf(put.text, put.headers.get("etag") ?? "");
  }

  /**
   * Deletes a tenant: disabled first (CloudFront deletes only a disabled one), then deleted with
   * its latest ETag. A disabled tenant still deploying is waited for. What was done.
   */
  async deleteTenant(
    id: string,
    options: { pollMs?: number; attempts?: number } = {},
  ): Promise<string> {
    let tenant = await this.getTenant(id);
    if (!tenant) return "no tenant";
    if (tenant.enabled) {
      const domains = tenant.domains
        .map((d) => `<DomainItem><Domain>${xmlEscape(d)}</Domain></DomainItem>`)
        .join("");
      const body = `<?xml version="1.0" encoding="UTF-8"?>
<UpdateDistributionTenantRequest xmlns="${XMLNS}">
  <Domains>${domains}</Domains>
  <Enabled>false</Enabled>
</UpdateDistributionTenantRequest>`;
      await this.#call("PUT", `/distribution-tenant/${encodeURIComponent(id)}`, body, {
        "if-match": tenant.etag,
      });
    }
    for (let i = 0; ; i++) {
      tenant = await this.getTenant(id);
      if (!tenant) return "tenant gone";
      try {
        await this.#call("DELETE", `/distribution-tenant/${encodeURIComponent(id)}`, undefined, {
          "if-match": tenant.etag,
        });
        return `tenant ${tenant.name} deleted`;
      } catch (error) {
        const waiting =
          error instanceof AwsApiError &&
          (error.type === "ResourceNotDisabled" || error.type === "PreconditionFailed");
        if (!waiting || i >= (options.attempts ?? 60)) throw error;
        const ms = options.pollMs ?? 10_000;
        if (ms > 0) await new Promise((r) => setTimeout(r, ms));
      }
    }
  }
}
