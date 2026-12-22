// The configurator capability (`ui`) the calendar picker calls: the gatekeeper's `configure()`.
import type { ConfiguratorUIOption } from "@composable-os/gatekeeper-configurator-ui";

export type CalendarConfiguratorValues = { calendarId?: string | null };

export interface CalendarConfiguratorRpc {
  /** The account's calendars whose name or id holds `query`, its own first. */
  listCalendars(query: string): Promise<ConfiguratorUIOption[]>;
}
