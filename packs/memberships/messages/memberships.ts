// The app's own words over the memberships pack's (stage 86 Part H): a block imports this as
// `../../messages/memberships.ts`, beside its pack's English (`messages` from the pack's client). In a
// client app `cos add` writes this file there, empty, and a key the app sets replaces the
// pack's words; in the platform it sets none.
import type { Translation } from "@composable-os/sdk";
import type en from "./en.ts";

const words: Translation<typeof en> = {};

export default words;
