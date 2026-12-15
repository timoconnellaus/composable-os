// Project-specific Env augmentation for Wrangler's generated types.

declare namespace Cloudflare {
  interface Env {
    // Secrets: the keys SES is called with (transport.ts). Not in the config: secrets never are.
    AWS_ACCESS_KEY_ID?: string;
    AWS_SECRET_ACCESS_KEY?: string;
    AWS_SESSION_TOKEN?: string;
    // Tests only, never in a deployment: SES's calls go to this fake (vitest.config.ts).
    SES_FETCHER?: Fetcher;
  }
}
