// The resource-configurator spec for an Outlook calendar: the person picks one of the account's
// calendars and the connection binds it, read only.
import {
  Autocomplete,
  type ConfiguratorUISpec,
  Field,
  // biome-ignore lint/correctness/noUnusedImports: the JSX factory (tsconfig `jsxFactory: "h"`).
  h,
  Section,
} from "@composable-os/gatekeeper-configurator-ui";
import type {
  CalendarConfiguratorRpc,
  CalendarConfiguratorValues,
} from "./calendar-configurator-types.js";

export default {
  initial: {},

  isReady({ values }) {
    return typeof values.calendarId === "string" && values.calendarId.length > 0;
  },

  initialValuesFromResourceUrl({ resourceUrl }) {
    const id = decodeURIComponent(new URL(resourceUrl).pathname.split("/")[2] ?? "");
    return id ? { calendarId: id } : {};
  },

  resourceUrl({ values }) {
    return `https://outlook.office.com/calendar/${encodeURIComponent(values.calendarId ?? "")}`;
  },

  render({ values, setValues, ui }) {
    return (
      <Section>
        <Field label="Calendar" description="The calendar whose events sync to the CRM.">
          <Autocomplete
            name="calendarId"
            value={values.calendarId}
            placeholder="Search calendars..."
            loadOptions={(query) => ui.listCalendars(query)}
            onChange={(calendarId) => setValues({ calendarId })}
          />
        </Field>
      </Section>
    );
  },
} satisfies ConfiguratorUISpec<CalendarConfiguratorRpc, CalendarConfiguratorValues>;
