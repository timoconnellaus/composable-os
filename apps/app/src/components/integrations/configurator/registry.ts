// Which configurator spec renders the resource picker for a gatekeeper's resource type, as each
// gatekeeper module of the connections process names it (`packages/gatekeeper-*/src/configurator`);
// the specs are loaded lazily, each in its own chunk.
import type { ConfiguratorUISpec } from "@composable-os/gatekeeper-configurator-ui";

/** Specs by `<vendor>/<name>`; `configurator-spec:` is resolved by vite-plugin.ts. */
const SPECS = {
  "google/calendar": () => import("configurator-spec:google/calendar"),
  "microsoft/calendar": () => import("configurator-spec:microsoft/calendar"),
  "email/email": () => import("configurator-spec:email/email"),
  "email-send/sender": () => import("configurator-spec:email-send/sender"),
  "webhook/endpoint": () => import("configurator-spec:webhook/endpoint"),
} as const;

export type ConfiguratorSpecName = keyof typeof SPECS;

export type ConfiguratorEntry = {
  vendor: string;
  /**
   * The resource type's `urlPattern`. For a vendor whose patterns depend on its deployment (email's
   * base URL), an example; see `match`.
   */
  resourceUrlPattern: string;
  spec: ConfiguratorSpecName;
  /** How `resourceUrlPattern` is compared: exactly (the default), any pattern, or by its ending. */
  match?: "any" | "suffix";
  suffix?: string;
};

/** Every configurator the shipped gatekeepers use. */
export const CONFIGURATORS: readonly ConfiguratorEntry[] = [
  // gatekeeper-google and gatekeeper-microsoft (ours since stage 73 step 8): one calendar each.
  {
    vendor: "google",
    resourceUrlPattern: "https://calendar.google.com/calendar/:calendarId",
    spec: "google/calendar",
  },
  {
    vendor: "microsoft",
    resourceUrlPattern: "https://outlook.office.com/calendar/:calendarId",
    spec: "microsoft/calendar",
  },
  // gatekeeper-email: `${BASE_URL}/mailbox/:user`, its base URL set per deployment.
  {
    vendor: "email",
    resourceUrlPattern: "http://localhost:8787/gatekeeper/email/mailbox/:user",
    spec: "email/email",
    match: "suffix",
    suffix: "/mailbox/:user",
  },
  // gatekeeper-email-send (ours): sender.ts SENDER_URL_PATTERN.
  {
    vendor: "email-send",
    resourceUrlPattern: "email-send://sender/:address",
    spec: "email-send/sender",
  },
  // gatekeeper-webhook (ours): validate.ts ENDPOINT_URL_PATTERN.
  {
    vendor: "webhook",
    resourceUrlPattern: "webhook://endpoint/:endpointId",
    spec: "webhook/endpoint",
  },
];

/** The entry for a vendor's resource type, or null when it has no configurator. */
export function configuratorEntryFor(
  vendor: string,
  resourceUrlPattern: string,
): ConfiguratorEntry | null {
  const entries = CONFIGURATORS.filter((entry) => entry.vendor === vendor);
  return (
    entries.find((entry) => !entry.match && entry.resourceUrlPattern === resourceUrlPattern) ??
    entries.find(
      (entry) =>
        entry.match === "any" ||
        (entry.match === "suffix" &&
          entry.suffix !== undefined &&
          resourceUrlPattern.endsWith(entry.suffix)),
    ) ??
    null
  );
}

type SpecModule = {
  default: ConfiguratorUISpec<unknown>;
  createConfiguratorSpec?: () => ConfiguratorUISpec<unknown>;
};

/** Loads a spec by name, as a fresh instance (its module state starts afresh, as in a new frame). */
export async function loadConfiguratorSpec(
  name: ConfiguratorSpecName,
): Promise<ConfiguratorUISpec<unknown>> {
  const module = (await SPECS[name]()) as SpecModule;
  return module.createConfiguratorSpec ? module.createConfiguratorSpec() : module.default;
}

/**
 * The spec that renders the picker for `resourceUrlPattern` of `vendor`, or null when there is
 * none. Each call returns a fresh instance: load one per form you show, as upstream opens a frame.
 */
export async function configuratorSpecFor(
  vendor: string,
  resourceUrlPattern: string,
): Promise<ConfiguratorUISpec<unknown> | null> {
  const entry = configuratorEntryFor(vendor, resourceUrlPattern);
  return entry ? loadConfiguratorSpec(entry.spec) : null;
}
