// The gatekeepers this release ships (ADR 0007, ADR 0050): each a module of the connections process
// (stage 73), offered where its provider's settings are set; an admin enables them per deployment.
// The catalogue is static so Settings → Integrations can list them without reaching the process.
// The gatekeepers no product used (Slack, Slack posting, MCP, ZoomInfo, web search, accounting and
// the booking system) were deleted in stage 73 step 9 (ADR 1310 decision 29); one comes back, ported
// onto the connections process, when a product needs it. The accounting contract and its fake books
// came back that way for the trades product (ADR 1660); no real accounting system ships yet.

export type ConnectKind = "oauth" | "auto";
export type SyncKind = "mail" | "calendar";

export interface CatalogueEntry {
  /** The vendor name: the connections process's module, `/gatekeeper/<vendor>/*` routes. */
  vendor: string;
  title: string;
  description: string;
  /** OAuth popup flow, or an auto-provisioned account (`createAccount()`). */
  connect: ConnectKind;
  /** Who may create connections: personal (any member) and/or org (admins). */
  scopes: readonly ("personal" | "org")[];
  /** An auto-provisioned singleton exposed to every actor (ADR 0050 amendment; none ships now). */
  singleton?: boolean;
  /** Resource kinds the sync service reads, by urlPattern prefix. */
  sync?: Partial<Record<SyncKind, readonly string[]>>;
  /** Another gatekeeper connected in the same flow and connection (none ships now). */
  companion?: string;
  /** Only offered in development and tests (the fake OAuth provider). */
  devOnly?: boolean;
  /**
   * A contract the gatekeeper serves, beyond the gatekeeper interface: `accounting`, the
   * accounting session (stage 61, ADR 0880); `booking-system`, the read-only booking-system
   * session (stage 65, ADR 0920). Only the fake books implement `accounting` (development and
   * tests, ADR 1660), so a released host's accounting sync has no books to post to until a real
   * system's gatekeeper ships (stage 61 step 8); the booking-system copy reads files.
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
      "Send routine texts and checking codes from the business's own number, through " +
      "its own text provider account. Keys stay in the gatekeeper; nothing but the host's " +
      "routine messages can send a text.",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "doors",
    title: "Doors",
    description:
      "Let people in at your own doors by phone, card, fob or code, with your own key to your lock " +
      "company. Only a person or your own rules open a door: never an extension or an AI.",
    connect: "auto",
    scopes: ["org"],
  },
  {
    vendor: "push",
    title: "Phone alerts",
    description:
      "Send alerts to the phones people are signed in to your app on, with your own Apple and " +
      "Google keys. Keys stay in the gatekeeper; nothing but the host's own messages can send one.",
    connect: "auto",
    scopes: ["org"],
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
  {
    vendor: "accounting-fake",
    title: "Fake books (development)",
    description:
      "Books with invented accounts, tax rates and contacts, for development and tests. Nothing " +
      "leaves this machine.",
    connect: "auto",
    scopes: ["org"],
    devOnly: true,
    implements: "accounting",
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

/** Which sync kind a resource URL feeds, for a vendor, if any. */
export function syncKindOf(vendor: string, url: string): SyncKind | null {
  const entry = catalogueEntry(vendor);
  // Calendar first: a mailbox prefix can be a prefix of the calendar one (Outlook).
  for (const kind of ["calendar", "mail"] as const) {
    if (entry?.sync?.[kind]?.some((prefix) => url.startsWith(prefix))) return kind;
  }
  return null;
}
