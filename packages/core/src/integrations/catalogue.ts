// The gatekeepers this release ships (ADR 0007, ADR 0050). Each is a Worker bound to cos-runner as
// `GATEKEEPER_<NAME>` (entrypoint `GatekeeperVendor`); an admin enables them per deployment. The
// catalogue is static so Settings → Integrations can list them without waking any gatekeeper.

export type ConnectKind = "oauth" | "auto";
export type SyncKind = "mail" | "calendar";

export interface CatalogueEntry {
  /** The vendor name: `GATEKEEPER_<UPPER_SNAKE>` binding, `/gatekeeper/<vendor>/*` routes. */
  vendor: string;
  title: string;
  description: string;
  /** OAuth popup flow, or an auto-provisioned account (`createAccount()`). */
  connect: ConnectKind;
  /** Who may create connections: personal (any member) and/or org (admins). */
  scopes: readonly ("personal" | "org")[];
  /** An auto-provisioned singleton exposed to every actor (web search, ADR 0050 amendment). */
  singleton?: boolean;
  /** Resource kinds the sync service reads, by urlPattern prefix. */
  sync?: Partial<Record<SyncKind, readonly string[]>>;
  /** Another gatekeeper connected in the same flow and connection (Slack posting). */
  companion?: string;
  /** Only offered in development and tests (the fake OAuth provider). */
  devOnly?: boolean;
  /**
   * A contract the gatekeeper serves, beyond the gatekeeper interface: `accounting`, the
   * accounting session (`packages/gatekeeper-accounting`, stage 61, ADR 0880); `booking-system`,
   * the read-only booking-system session (`packages/gatekeeper-booking-system`, stage 65, ADR 0920).
   */
  implements?: "accounting" | "booking-system";
}

export const CATALOGUE: readonly CatalogueEntry[] = [
  {
    vendor: "google",
    title: "Google Calendar",
    description: "Your Google calendar, read only. Syncs meetings onto timelines.",
    connect: "oauth",
    scopes: ["personal", "org"],
    sync: { calendar: ["https://calendar.google.com/"] },
  },
  {
    vendor: "microsoft",
    title: "Outlook calendar",
    description: "Your Microsoft 365 calendar, read only. Syncs meetings onto timelines.",
    connect: "oauth",
    scopes: ["personal", "org"],
    sync: { calendar: ["https://outlook.office.com/calendar/"] },
  },
  {
    vendor: "slack",
    title: "Slack",
    description:
      "Read channels and threads, and post messages and DMs (with the Slack posting gatekeeper, " +
      "through the same Slack app).",
    connect: "oauth",
    scopes: ["personal", "org"],
    companion: "slack-post",
  },
  {
    vendor: "slack-post",
    title: "Slack (post messages)",
    description: "Post to channels and send DMs as your Slack bot.",
    connect: "oauth",
    scopes: ["org"],
  },
  {
    vendor: "mcp",
    title: "MCP server",
    description: "Connect any remote MCP server and use its tools through a gatekeeper.",
    connect: "oauth",
    scopes: ["personal", "org"],
  },
  {
    vendor: "email",
    title: "Inbound email",
    description: "Receive mail at an address of yours (Amazon SES receiving).",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "email-send",
    title: "Email sending",
    description: "Send email from your own addresses.",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "zoominfo",
    title: "ZoomInfo",
    description: "Manual, approved 'Enrich now' on people and organisations. No polling.",
    connect: "oauth",
    scopes: ["org"],
  },
  {
    vendor: "websearch",
    title: "Web search",
    description: "Search the public web (Cloudflare Web Search). Searches are observations.",
    connect: "auto",
    scopes: ["personal", "org"],
    singleton: true,
  },
  {
    vendor: "webhook",
    title: "Inbound webhooks",
    description:
      "External systems post signed events here. Bad signatures are rejected; good ones " +
      "become typed events for automations.",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "payments",
    title: "Payments",
    description:
      "Take payment for orders on the provider's own page (Stripe), into your own account. Keys " +
      "stay in the gatekeeper; card details never reach the host.",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "text",
    title: "Text messages",
    description:
      "Send members' routine texts and checking codes from the business's own number, through " +
      "its own text provider account. Keys stay in the gatekeeper; nothing but the host's " +
      "routine messages can send a text.",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "accounting-fake",
    title: "Fake books (development)",
    description:
      "Fake accounting books with invented accounts, tax rates and contacts, for development and tests.",
    connect: "auto",
    scopes: ["org"],
    devOnly: true,
    implements: "accounting",
  },
  {
    vendor: "booking-system-fake",
    title: "Fake booking system (development)",
    description:
      "A fake booking system with invented people, memberships, classes and bookings, read only, for development and tests.",
    connect: "auto",
    scopes: ["org"],
    devOnly: true,
    implements: "booking-system",
  },
  {
    vendor: "fake",
    title: "Fake provider (development)",
    description: "A fake OAuth provider with a mailbox and calendar, for development and tests.",
    connect: "oauth",
    scopes: ["personal", "org"],
    sync: { mail: ["fake://mailbox/"], calendar: ["fake://calendar/"] },
    devOnly: true,
  },
];

export function catalogueEntry(vendor: string): CatalogueEntry | undefined {
  return CATALOGUE.find((entry) => entry.vendor === vendor);
}

/**
 * The host-only rule (stage 61, ADR 0881): a connection whose gatekeeper implements accounting
 * writes the business's books, so only the host's own accounting call (`callAsHost`, purpose
 * `accounting`) reaches it. `integration.call`, Code Mode and an extension's gatekeeper call are
 * refused with this rule, whoever the caller is.
 */
export const ACCOUNTING_HOST_ONLY = "accounting_host_only";

/** Whether a vendor's gatekeeper keeps books (implements the accounting contract). */
export function keepsBooks(vendor: string): boolean {
  return catalogueEntry(vendor)?.implements === "accounting";
}

/**
 * Why extension code may not use `codemode:<vendor>` here (stage 73 step 7): the gatekeeper is
 * not offered to this business (the host has none, or its provider's settings are not set). The
 * same words at install and at the call.
 */
export function gatekeeperNotOffered(vendor: string): string {
  const title = catalogueEntry(vendor)?.title ?? vendor;
  return `codemode:${vendor} is not available: the ${title} gatekeeper is not offered on this host`;
}

/** `GATEKEEPER_<NAME>`: the cos-runner service binding of a vendor. */
export function vendorBinding(vendor: string): string {
  return `GATEKEEPER_${vendor.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
}

/** Which sync kind a resource URL feeds, for a vendor, if any. */
export function syncKindOf(vendor: string, url: string): SyncKind | null {
  const entry = catalogueEntry(vendor);
  // Calendar first: a mailbox prefix can be a prefix of the calendar one (Outlook).
  for (const kind of ["calendar", "mail"] as const) {
    if (entry?.sync?.[kind]?.some((prefix) => url.startsWith(prefix))) return kind;
  }
  return null;
}
