// The iCalendar writer, for the host's own code (ADRs 0571 and 0628). It is written in the SDK
// (`packages/sdk/src/calendar-file.ts`), so a client app's screens make the same file a calendar
// feed and a booking email do (stage 142, ADR 2020).
export * from "@composable-os/sdk/calendar-file";
