// The permissions the app's shell is gated on: its nav items (lib/nav.ts), the inbox's controls
// (components/inbox/access.tsx) and a hold on someone's bookings. The session (server/session.public.ts) returns the ones
// the signed-in account holds, as the host decides them. No imports, so the server function does
// not pull in the nav's icons.
//
// - `inbox:read`: the Inbox in the nav, and its pages.
// - `inbox:work`: the inbox's controls (take, assign, file, notes, the reply box, saved replies).
// - `texts:read`: the Inbox's Texts (a person's texts, stage 98, ADR 1320).
// - `texts:send`: the box under a person's texts, and saved messages.
// - `people:hold`: putting someone on hold and what they can book, on their page (stage 146,
//   components/people/hold-access.tsx).
// - `subscriptions:manage`: pausing their payments while they are on hold.
export const NAV_PERMISSIONS = [
  "inbox:read",
  "inbox:work",
  "texts:read",
  "texts:send",
  "people:hold",
  "subscriptions:manage",
] as const;
export type NavPermission = (typeof NAV_PERMISSIONS)[number];
