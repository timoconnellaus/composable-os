// SES for a client's own sending domain (stage 71 step 5, with stage 70 step 5's client commands):
// `cos client sender add` makes an SES identity for the domain in the fleet's region, tagged with
// the fleet (the host role may send only through identities so tagged, so staging never sends as
// live), with Easy DKIM and a custom MAIL FROM; `verify` asks SES whether it has seen the DKIM
// records; `remove` deletes it. The fleet's own mail domain is the module's identity, never made
// or deleted here. SES v2, REST and JSON at email.<region>.amazonaws.com, signed as `ses`.
import { AwsApiError, type AwsApiOptions, awsCall } from "./api.ts";

/** The tag every identity of a fleet carries, which the fleet's host role may send through. */
export const FLEET_TAG = "cos-fleet";

/** A record the domain's owner adds at its DNS host. */
export interface DnsRecord {
  type: "CNAME" | "MX" | "TXT";
  name: string;
  value: string;
  why: string;
}

export interface IdentityState {
  /** Whether SES lets the identity send (its DKIM records seen). */
  verified: boolean;
  dkim: string;
  mailFrom: string;
  /** The identity's fleet tag, or null for one without it (not this fleet's to change). */
  fleet: string | null;
  tokens: string[];
}

/** The MAIL FROM subdomain of a sending domain. */
export function mailFromDomain(domain: string): string {
  return `mail.${domain}`;
}

/** The records a domain needs for its identity: three DKIM CNAMEs, then MAIL FROM's MX and SPF. */
export function identityRecords(domain: string, tokens: string[], region: string): DnsRecord[] {
  return [
    ...tokens.map((t) => ({
      type: "CNAME" as const,
      name: `${t}._domainkey.${domain}`,
      value: `${t}.dkim.amazonses.com`,
      why: "DKIM: SES signs the mail with it",
    })),
    {
      type: "MX",
      name: mailFromDomain(domain),
      value: `10 feedback-smtp.${region}.amazonses.com`,
      why: "MAIL FROM: where bounces come back",
    },
    {
      type: "TXT",
      name: mailFromDomain(domain),
      value: '"v=spf1 include:amazonses.com ~all"',
      why: "MAIL FROM: SPF",
    },
  ];
}

export class SesClient {
  readonly options: AwsApiOptions;
  constructor(options: AwsApiOptions) {
    this.options = options;
  }

  async #call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const answer = await awsCall(this.options, {
      service: "ses",
      endpointService: "email",
      method,
      path,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return (answer.text ? JSON.parse(answer.text) : {}) as T;
  }

  /** The identity's state; null when SES has none for the domain. */
  async getIdentity(domain: string): Promise<IdentityState | null> {
    try {
      const got = await this.#call<{
        VerifiedForSendingStatus?: boolean;
        DkimAttributes?: { Status?: string; Tokens?: string[] };
        MailFromAttributes?: { MailFromDomainStatus?: string };
        Tags?: { Key: string; Value: string }[];
      }>("GET", `/v2/email/identities/${encodeURIComponent(domain)}`);
      return {
        verified: got.VerifiedForSendingStatus === true,
        dkim: got.DkimAttributes?.Status ?? "NOT_STARTED",
        mailFrom: got.MailFromAttributes?.MailFromDomainStatus ?? "NOT_STARTED",
        fleet: got.Tags?.find((t) => t.Key === FLEET_TAG)?.Value ?? null,
        tokens: got.DkimAttributes?.Tokens ?? [],
      };
    } catch (error) {
      if (error instanceof AwsApiError && error.status === 404) return null;
      throw error;
    }
  }

  /**
   * Makes the domain's identity for `fleet` (Easy DKIM, MAIL FROM `mail.<domain>`), or takes the
   * one this fleet made before; one that is another fleet's, or no fleet's, is refused.
   */
  async ensureIdentity(domain: string, fleet: string): Promise<IdentityState> {
    const had = await this.getIdentity(domain);
    if (had && had.fleet !== fleet) {
      throw new Error(
        `SES already has ${domain} as an identity${had.fleet ? ` of ${had.fleet}` : " of no fleet"}: not this fleet's to use`,
      );
    }
    if (!had) {
      await this.#call("POST", "/v2/email/identities", {
        EmailIdentity: domain,
        DkimSigningAttributes: { NextSigningKeyLength: "RSA_2048_BIT" },
        Tags: [{ Key: FLEET_TAG, Value: fleet }],
      });
    }
    await this.#call("PUT", `/v2/email/identities/${encodeURIComponent(domain)}/mail-from`, {
      MailFromDomain: mailFromDomain(domain),
      BehaviorOnMxFailure: "USE_DEFAULT_VALUE",
    });
    const now = await this.getIdentity(domain);
    if (!now) throw new Error(`SES did not keep the identity ${domain}`);
    return now;
  }

  /** Deletes the domain's identity when it is this fleet's; what was done. */
  async deleteIdentity(domain: string, fleet: string): Promise<string> {
    const had = await this.getIdentity(domain);
    if (!had) return `${domain}: no SES identity`;
    if (had.fleet !== fleet) return `${domain}: its SES identity is not ${fleet}'s, left as it is`;
    await this.#call("DELETE", `/v2/email/identities/${encodeURIComponent(domain)}`);
    return `${domain}: its SES identity deleted`;
  }

  /** Whether the account may send beyond SES's sandbox, and whether sending is on. */
  async account(): Promise<{ production: boolean; sending: boolean }> {
    const got = await this.#call<{ ProductionAccessEnabled?: boolean; SendingEnabled?: boolean }>(
      "GET",
      "/v2/email/account",
    );
    return {
      production: got.ProductionAccessEnabled === true,
      sending: got.SendingEnabled !== false,
    };
  }
}
