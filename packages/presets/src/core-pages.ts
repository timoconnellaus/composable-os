// The host's own pages a preset may put in a place (stage 79, ADR 1000): the pages of the admin
// that no pack declares. A preset names one by its id; the app keeps each id's route and icon, and
// the host gates each by the permission its page reads with (`places.mine`, step 5).
//
// `label` is the page's name where no preset or client gives it another.

export const CORE_PAGES = {
  today: { label: "Today" },
  tasks: { label: "Tasks" },
  approvals: { label: "Approvals" },
  people: { label: "People" },
  organisations: { label: "Organisations" },
  suggestedContacts: { label: "Suggested contacts" },
  duplicates: { label: "Duplicates" },
  activity: { label: "Activity" },
  inbox: { label: "Inbox" },
  orders: { label: "Orders" },
  subscriptions: { label: "Subscriptions" },
  dashboards: { label: "Dashboards" },
  settings: { label: "Settings" },
  // The machinery (ADR 1000 decision 1): pages a preset puts in no menu. They are reached from
  // Settings → Platform (step 11), and the Assistant from the "Ask AI" button on every page.
  assistant: { label: "Assistant" },
  automations: { label: "Automations" },
  trash: { label: "Trash" },
  status: { label: "System status" },
} as const satisfies Record<string, { label: string }>;

export type CorePageId = keyof typeof CORE_PAGES;

/** Core's own roles (`packages/core/src/principals.ts`); a pack role is named by its key. */
export const CORE_ROLE_KEYS = ["admin", "member", "viewer"] as const;

/** The pack whose screens are core's own (`CORE_SCREEN_PACK`): `core/desk`. */
export const CORE_SCREEN_PACK = "core";

/** Core's own staff screens (`CORE_SCREENS` in core), by key: a preset holds one as `core/<key>`. */
export const CORE_SCREEN_KEYS = ["desk"] as const;
