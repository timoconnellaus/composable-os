// @composable-os/client: the typed client's runtime (stage 23, ADR 0403, ADR 0418).

// The product's words (ADR 1400): the generated client tells the app them, and a block says them.
export { type Glossary, glossaryInForce, say, setGlossary } from "@composable-os/sdk/messages";
export * from "./account.ts";
export * from "./ages.ts";
export * from "./agreements.ts";
export * from "./binding.ts";
export * from "./calendar.ts";
export * from "./care.ts";
export * from "./chats.ts";
export * from "./client.ts";
export * from "./credit.ts";
export * from "./display.ts";
export * from "./door.ts";
export * from "./errors.ts";
export * from "./family.ts";
export * from "./files.ts";
export * from "./friends.ts";
export * from "./guests.ts";
export * from "./health.ts";
export * from "./hooks.ts";
export * from "./hours.ts";
export * from "./keep.ts";
export * from "./live.ts";
export * from "./locations.ts";
export * from "./names.ts";
export * from "./notes.ts";
export * from "./outbox.ts";
export * from "./owner.ts";
export * from "./pay-in-app.ts";
export * from "./photos.ts";
export * from "./screens.ts";
export * from "./session.ts";
export * from "./texts.ts";
export type * from "./types.ts";
export * from "./warnings.ts";
export * from "./who.ts";
