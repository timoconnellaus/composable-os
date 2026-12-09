declare global {
  namespace Cloudflare {
    interface Env {
      /** The company-web fixture Worker (stage 24). */
      COMPANY_WEB: Fetcher;
      /** cos-app's ClientApp entrypoint, as the company-web fixture holds it. */
      COMPANY_WEB_HOST: Fetcher;
    }
  }
}

export {};
