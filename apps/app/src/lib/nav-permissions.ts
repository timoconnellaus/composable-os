// The permissions the app's shell is gated on: its nav items (lib/nav.ts) and the inbox's
// controls (components/inbox/access.tsx). The session (server/session.public.ts) returns the ones
// the signed-in account holds, as the host decides them. No imports, so the server function does
// not pull in the nav's icons.
//
// - `inbox:read`: the Inbox in the nav, and its pages.
// - `inbox:work`: the inbox's controls (take, assign, file, notes, the reply box, saved replies).
// - `texts:read`: the Inbox's Texts (a person's texts, stage 98, ADR 1320).
// - `texts:send`: the box under a person's texts, and saved messages.
export const NAV_PERMISSIONS = ["inbox:read", "inbox:work", "texts:read", "texts:send"] as const;
export type NavPermission = (typeof NAV_PERMISSIONS)[number];
