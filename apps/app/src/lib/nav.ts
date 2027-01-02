// The app's sections, for its search and the names of its pages.
import {
  ActivityIcon,
  ActivitySquareIcon,
  BellIcon,
  BotIcon,
  Building2Icon,
  CheckSquareIcon,
  ClockIcon,
  CopyIcon,
  DoorOpenIcon,
  GiftIcon,
  HandCoinsIcon,
  HeartPulseIcon,
  HomeIcon,
  IdCardIcon,
  InboxIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  MapPinIcon,
  MegaphoneIcon,
  MessagesSquareIcon,
  OctagonXIcon,
  PlugIcon,
  PlugZapIcon,
  PuzzleIcon,
  RepeatIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  SparklesIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UserCheckIcon,
  UserCogIcon,
  UserPlusIcon,
  UsersIcon,
  WorkflowIcon,
} from "lucide-react";
import type { NavPermission } from "./nav-permissions.ts";

export interface NavItem {
  to:
    | "/"
    | "/dashboards"
    | "/assistant"
    | "/inbox"
    | "/people"
    | "/organisations"
    | "/orders"
    | "/subscriptions"
    | "/owing"
    | "/tell"
    | "/tasks"
    | "/automations"
    | "/notifications"
    | "/activity"
    | "/approvals"
    | "/suggested-contacts"
    | "/duplicates"
    | "/proofs"
    | "/trash"
    | "/settings"
    | "/settings/approval-policy"
    | "/settings/users"
    | "/settings/audit"
    | "/settings/connected-apps"
    | "/settings/extensions"
    | "/settings/assignment-rules"
    | "/settings/automations"
    | "/settings/integrations"
    | "/settings/ai"
    | "/settings/duplicates"
    | "/settings/locations"
    | "/settings/opening-hours"
    | "/settings/getting-in"
    | "/settings/warnings"
    | "/settings/guests"
    | "/settings/rewards"
    | "/settings/health"
    | "/settings/notices"
    | "/settings/orders"
    | "/settings/inbox"
    | "/status";
  label: string;
  icon: LucideIcon;
  /** Extra words search matches on. */
  keywords?: string[];
  adminOnly?: boolean;
  /**
   * The permission the section's page reads with: the item is shown only to an account holding
   * it (the session's `navPermissions`), so nobody is offered a page the host would refuse.
   */
  permission?: NavPermission;
}

/** The item is for this account: its permission, if it names one, is among those it holds. */
export function navItemShown(item: NavItem, held: readonly string[]): boolean {
  return !item.permission || held.includes(item.permission);
}

export const MAIN_NAV: NavItem[] = [
  { to: "/", label: "Today", icon: HomeIcon, keywords: ["home", "start"] },
  {
    to: "/dashboards",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    keywords: ["charts", "reports", "widgets", "overview"],
  },
  {
    to: "/inbox",
    label: "Inbox",
    icon: MessagesSquareIcon,
    keywords: ["conversations", "email", "chat", "messages", "replies", "support", "help desk"],
    permission: "inbox:read",
  },
  { to: "/people", label: "People", icon: UsersIcon, keywords: ["contacts", "persons"] },
  { to: "/organisations", label: "Organisations", icon: Building2Icon, keywords: ["companies"] },
  {
    to: "/orders",
    label: "Orders",
    icon: ShoppingBagIcon,
    keywords: ["payments", "refunds", "checkout", "sales", "overdue", "paid late"],
  },
  {
    to: "/subscriptions",
    label: "Subscriptions",
    icon: RepeatIcon,
    keywords: ["members", "trials", "past due", "failing", "recurring", "plans", "cancel"],
  },
  {
    to: "/owing",
    label: "Owes money",
    icon: HandCoinsIcon,
    keywords: ["debt", "failed payment", "overdue", "unpaid", "arrears", "late"],
    permission: "subscriptions:manage",
  },
  { to: "/tasks", label: "Tasks", icon: CheckSquareIcon, keywords: ["todo"] },
  {
    to: "/assistant",
    label: "Assistant",
    icon: BotIcon,
    keywords: ["ai", "ask", "chat", "help", "conversations"],
  },
  {
    to: "/automations",
    label: "Automations",
    icon: WorkflowIcon,
    keywords: ["workflows", "triggers", "runs", "rules"],
  },
  {
    to: "/approvals",
    label: "Approvals",
    icon: InboxIcon,
    keywords: ["review", "pending", "change sets", "inbox", "approve"],
  },
  {
    to: "/suggested-contacts",
    label: "Suggested contacts",
    icon: UserPlusIcon,
    keywords: ["suggestions", "email", "senders", "job changes", "inbox", "add contacts"],
  },
  {
    to: "/duplicates",
    label: "Duplicates",
    icon: CopyIcon,
    keywords: ["merge", "dedupe", "same name", "possible duplicates", "clean up"],
  },
  {
    to: "/proofs",
    label: "Cards to check",
    icon: IdCardIcon,
    keywords: ["proof", "student", "senior", "concession", "price", "verify"],
    permission: "proof:check",
  },
  {
    to: "/tell",
    label: "Tell people",
    icon: MegaphoneIcon,
    // No "new": "new customer" is typed to add one, and would find this page first.
    keywords: [
      "announce",
      "notice",
      "hours change",
      "price rise",
      "raise price",
      "rules",
      "message",
    ],
    permission: "notices:send",
  },
  { to: "/activity", label: "Activity", icon: ActivityIcon, keywords: ["timeline", "notes"] },
  { to: "/trash", label: "Trash", icon: Trash2Icon, keywords: ["deleted", "restore"] },
];

export const SETTINGS_NAV: NavItem[] = [
  { to: "/settings", label: "Settings", icon: SettingsIcon },
  {
    to: "/settings/connected-apps",
    label: "Connected apps",
    icon: PlugIcon,
    keywords: ["mcp", "claude", "oauth", "revoke", "settings"],
  },
  {
    to: "/settings/integrations",
    label: "Integrations",
    icon: PlugZapIcon,
    keywords: [
      "connections",
      "google",
      "outlook",
      "microsoft",
      "payments",
      "webhook",
      "sync",
      "mailbox",
      "calendar",
      "gatekeeper",
      "settings",
    ],
  },
  {
    to: "/settings/approval-policy",
    label: "Approval policy",
    icon: ShieldCheckIcon,
    keywords: ["preset", "gate", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/users",
    label: "Users and roles",
    icon: UserCogIcon,
    keywords: ["members", "permissions", "admin", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/audit",
    label: "Audit log",
    icon: ScrollTextIcon,
    keywords: ["history", "changes", "log", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/extensions",
    label: "Installed features",
    icon: PuzzleIcon,
    // Found by the name it had before (ADR 1000 decision 5).
    keywords: ["extensions", "objects", "fields", "tools", "quarantine", "rollback", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/assignment-rules",
    label: "Assignment rules",
    icon: UserCheckIcon,
    keywords: ["owner", "round-robin", "territory", "fallback", "leads", "settings"],
  },
  {
    to: "/settings/automations",
    label: "Automation settings",
    icon: OctagonXIcon,
    keywords: ["kill switch", "timezone", "debounce", "schedule", "settings"],
  },
  {
    to: "/settings/ai",
    label: "AI settings",
    icon: SparklesIcon,
    keywords: ["models", "model roles", "providers", "api keys", "usage", "embeddings"],
    adminOnly: true,
  },
  {
    to: "/settings/duplicates",
    label: "Duplicate settings",
    icon: CopyIcon,
    keywords: ["merge", "dedupe", "scan", "phone", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/locations",
    label: "Locations",
    icon: MapPinIcon,
    keywords: ["branch", "studio", "address", "second location", "home location", "settings"],
  },
  {
    to: "/settings/opening-hours",
    label: "Opening hours",
    icon: ClockIcon,
    keywords: ["staffed", "public holidays", "special days", "closed", "rooms", "settings"],
  },
  {
    to: "/settings/getting-in",
    label: "Getting in",
    icon: DoorOpenIcon,
    keywords: [
      "door",
      "door code",
      "linked doors",
      "cards",
      "fobs",
      "access",
      "after hours",
      "check in",
      "off-peak",
      "settings",
    ],
  },
  {
    to: "/settings/warnings",
    label: "Warnings and fees",
    icon: TriangleAlertIcon,
    keywords: ["suspend", "suspension", "house rules", "fines", "set fees", "ban", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/guests",
    label: "Guests",
    icon: UserPlusIcon,
    keywords: ["bring a friend", "bring someone", "visitors", "guest pass", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/rewards",
    label: "Rewards",
    icon: GiftIcon,
    keywords: ["referral", "refer a friend", "milestones", "shout-outs", "perks", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/health",
    label: "Health and waivers",
    icon: HeartPulseIcon,
    keywords: ["health questions", "doctor's letter", "medical", "injury", "pregnant", "settings"],
  },
  {
    to: "/settings/notices",
    label: "Telling people",
    icon: MegaphoneIcon,
    keywords: ["price rise", "notice", "price change", "leave with no fee", "settings"],
    adminOnly: true,
  },
  {
    to: "/settings/orders",
    label: "Order settings",
    icon: ShoppingBagIcon,
    keywords: [
      "currency",
      "payments",
      "failed payment",
      "late",
      "owed",
      "expiry",
      "part payment",
      "return sites",
      "settings",
    ],
    adminOnly: true,
  },
  {
    to: "/settings/inbox",
    label: "Inbox settings",
    icon: MessagesSquareIcon,
    keywords: ["categories", "conversations", "shared inbox", "settings"],
    adminOnly: true,
  },
];

/**
 * In no menu (stage 79 step 6, U14): found by search.
 */
export const STATUS_NAV: NavItem = {
  to: "/status",
  label: "System status",
  icon: ActivitySquareIcon,
  keywords: ["health", "uptime", "version", "platform"],
};

/** Not in the menu (the header bell opens it), but found by search. */
export const NOTIFICATIONS_NAV: NavItem = {
  to: "/notifications",
  label: "Notifications",
  icon: BellIcon,
  keywords: ["inbox", "unread", "bell", "alerts"],
};
