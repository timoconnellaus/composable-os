// How money, clock times, dates and durations read (issue #577) are defined once, in the SDK's
// dependency-free `display` entry, so the host, routine mail and extension code say them as every
// screen does. The client re-exports them for the app, the blocks and client apps.
export * from "@composable-os/sdk/display";
