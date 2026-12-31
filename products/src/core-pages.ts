// The host's own pages a menu may put in a place (stage 79, ADR 1000): the pages of the admin
// that no pack declares. A menu names one by its id; the app keeps each id's route and icon, and
// the host gates each by the permission its page reads with (`places.mine`, step 5).
//
// `label` is the page's name where no menu gives it another.

export const CORE_PAGES = {
  today: { label: "Today" },
  tasks: { label: "Tasks" },
  approvals: { label: "Approvals" },
  people: { label: "People" },
  organisations: { label: "Organisations" },
  suggestedContacts: { label: "Suggested contacts" },
  duplicates: { label: "Duplicates" },
  // The proof people send for a price (ADR 2301). Offered only where something can ask for it.
  proofs: { label: "Cards to check" },
  activity: { label: "Activity" },
  inbox: { label: "Inbox" },
  orders: { label: "Orders" },
  subscriptions: { label: "Subscriptions" },
  owing: { label: "Owes money" },
  // What people were told of a change (ADR 2480). Offered only where people join something.
  tell: { label: "Tell people" },
  dashboards: { label: "Dashboards" },
  settings: { label: "Settings" },
  // The machinery (ADR 1000 decision 1): pages a product puts in no menu. They are reached from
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

/** Core's own staff screens (`CORE_SCREENS` in core), by key: a menu holds one as `core/<key>`. */
export const CORE_SCREEN_KEYS = ["desk", "door"] as const;

/**
 * One of core's own sections of a record page (stage 79 step 9, ADR 1000): what the host itself
 * shows, in the tab its key names, beside the sections packs add. The app draws each by its `id`.
 */
export interface CoreRecordSection {
  id: string;
  /** The tab key it is a section of. */
  tab: string;
  /** Its heading inside the tab. */
  label: string;
  /** Its place among the tab's sections (lower first); a pack's default is 100. */
  order: number;
  /**
   * Only on a host where some object books a person (`personRules`, ADR 2060). Its tab is the
   * packs' own, so a product with no bookings has no tab to order for it.
   */
  needs?: "bookings";
}

/**
 * Core's sections of a person's and an organisation's page, and of any pack record's page
 * (`record`). On a person (the member's page of ADR 1000): the summary and what needs attention
 * open the page; notes, calls and conversations are its messages; agreements and the history of
 * changes its paperwork.
 */
export const CORE_RECORD_SECTIONS = {
  person: [
    { id: "summary", tab: "overview", label: "Summary", order: 0 },
    { id: "attention", tab: "overview", label: "Needs attention", order: 80 },
    {
      id: "booking-rules",
      tab: "bookings",
      label: "What they can book",
      order: 5,
      needs: "bookings",
    },
    // Whether they could come in now, and when they came (ADR 2290).
    { id: "getting-in", tab: "bookings", label: "Getting in", order: 6, needs: "bookings" },
    // Which house rules they broke and what followed (ADR 2400).
    { id: "warnings", tab: "overview", label: "Warnings", order: 85, needs: "bookings" },
    { id: "timeline", tab: "messages", label: "Notes and calls", order: 10 },
    { id: "conversations", tab: "messages", label: "Conversations", order: 20 },
    { id: "subscriptions", tab: "payments", label: "Recurring payments", order: 90 },
    { id: "agreements", tab: "paperwork", label: "Agreements", order: 10 },
    { id: "history", tab: "paperwork", label: "Changes to this page", order: 90 },
  ],
  organisation: [
    { id: "summary", tab: "overview", label: "Summary", order: 0 },
    { id: "attention", tab: "overview", label: "Needs attention", order: 80 },
    { id: "timeline", tab: "messages", label: "Notes and calls", order: 10 },
    { id: "people", tab: "people", label: "People", order: 10 },
    { id: "history", tab: "history", label: "Changes to this page", order: 90 },
  ],
  record: [
    { id: "fields", tab: "overview", label: "Details", order: 0 },
    { id: "timeline", tab: "timeline", label: "Timeline", order: 900 },
    { id: "history", tab: "history", label: "History", order: 950 },
  ],
} as const satisfies Record<string, readonly CoreRecordSection[]>;

/** Core's sections of `object`'s page: a person's, an organisation's, a pack record's, or none. */
export function coreRecordSections(object: string): readonly CoreRecordSection[] {
  if (object === "person" || object === "organisation") return CORE_RECORD_SECTIONS[object];
  return object.includes(".") ? CORE_RECORD_SECTIONS.record : [];
}

/** The part of an object's `recordPage` (ADR 1880) that says which tab holds core's sections. */
export type RecordPageTabs = readonly {
  key: string;
  holds?: Readonly<Record<string, string | undefined>> | undefined;
}[];

/**
 * Core's sections of `object`'s page, each in the tab its pack's `recordPage` puts it in and with
 * the heading it gives it there (ADR 1880); one it does not name keeps its own.
 */
export function placedRecordSections(
  object: string,
  tabs: RecordPageTabs | undefined,
): readonly CoreRecordSection[] {
  const sections = coreRecordSections(object);
  if (!tabs) return sections;
  return sections.map((section) => {
    const tab = tabs.find((t) => t.holds?.[section.id]);
    const label = tab?.holds?.[section.id];
    return tab && label ? { ...section, tab: tab.key, label } : section;
  });
}
