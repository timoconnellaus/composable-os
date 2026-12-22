// Settings → Platform as configuration (ADR 1430): the pages of the machinery an admin reaches
// from Settings (ADR 1000 decision 7, U14), written once here. A product's menu names the ones its
// admins see, in its order (`menu.platform`); left out, it shows them all, in this order. The host
// answers with them (`places.mine`) and the app draws that answer, as it does Your business.
//
// A page a product leaves out is not shown in Settings or offered by search. It is not removed:
// its address still opens for an admin, and every operation behind it keeps its own permission.
// Leaving one out tidies a product's Settings; it is never how a right is taken away.

/** One page of Settings → Platform. */
export interface PlatformPage {
  /** The card's title. */
  label: string;
  /** One sentence under the title: what an admin does there. */
  description: string;
  /** The page's address in the staff app. */
  route: string;
  /** A lucide icon name: `puzzle`. */
  icon: string;
}

export const PLATFORM_PAGES = {
  installedFeatures: {
    label: "Installed features",
    description: "What is installed, its permissions, runs and versions, and each one's switch.",
    route: "/settings/extensions",
    icon: "puzzle",
  },
  automations: {
    label: "Automations",
    description: "What runs on its own when something happens, and every run.",
    route: "/automations",
    icon: "zap",
  },
  automationSettings: {
    label: "Automation settings",
    description: "The kill switch, the schedule timezone and the debounce window.",
    route: "/settings/automations",
    icon: "workflow",
  },
  trash: {
    label: "Trash",
    description: "Deleted records, restorable for 30 days.",
    route: "/trash",
    icon: "trash-2",
  },
  status: {
    label: "System status",
    description: "Whether every part of the system is working.",
    route: "/status",
    icon: "activity",
  },
  integrations: {
    label: "Integrations",
    description:
      "Connect mailboxes, calendars and other services, choose what syncs, and enable integrations.",
    route: "/settings/integrations",
    icon: "plug-zap",
  },
  agents: {
    label: "Agents",
    description: "The kinds of agent the assistant can start, and the limits on them.",
    route: "/settings/agents",
    icon: "bot",
  },
  ai: {
    label: "AI",
    description: "Which model each AI feature uses, provider keys, usage and semantic search.",
    route: "/settings/ai",
    icon: "sparkles",
  },
  adjudicator: {
    label: "Policy adjudicator",
    description:
      "An AI reviewer for changes waiting for approval: your written policy, shadow mode and its agreement rate.",
    route: "/settings/adjudicator",
    icon: "gavel",
  },
  audit: {
    label: "Audit log",
    description: "Every change, who made it and how.",
    route: "/settings/audit",
    icon: "scroll-text",
  },
  storage: {
    label: "Storage",
    description: "Database size against its 10 GB limit, and how long history is kept.",
    route: "/settings/storage",
    icon: "database",
  },
  updates: {
    label: "Updates",
    description: "The installed version, new releases and their changelogs, update and roll back.",
    route: "/settings/updates",
    icon: "download-cloud",
  },
  plan: {
    label: "Plan",
    description: "Your plan's limits on users, records and AI, and how much you use.",
    route: "/settings/plan",
    icon: "credit-card",
  },
} as const satisfies Record<string, PlatformPage>;

export type PlatformPageId = keyof typeof PLATFORM_PAGES;

/** Every Platform page's id, in the order Settings shows them when a product names none. */
export const PLATFORM_PAGE_IDS = Object.keys(PLATFORM_PAGES) as PlatformPageId[];

/** Whether a value names a Platform page. */
export function isPlatformPageId(value: unknown): value is PlatformPageId {
  return typeof value === "string" && Object.hasOwn(PLATFORM_PAGES, value);
}

/**
 * The Platform pages a menu shows, in its order: `menu.platform`, or every page when it names
 * none (and with no product). An id that is not a page, or a second mention of one, is dropped:
 * the check refuses both in a product, and a bespoke product read from storage is held the same.
 */
export function platformPagesOf(
  menu: { platform?: readonly string[] } | null | undefined,
): PlatformPageId[] {
  if (!menu?.platform) return [...PLATFORM_PAGE_IDS];
  return [...new Set(menu.platform.filter(isPlatformPageId))];
}

/** What is wrong with a menu's `platform`, one message each; none when it is left out. */
export function platformProblems(platform: unknown): string[] {
  if (platform === undefined) return [];
  if (!Array.isArray(platform)) return ["it is a list of Platform page ids"];
  const problems: string[] = [];
  const seen = new Set<unknown>();
  for (const id of platform) {
    if (!isPlatformPageId(id)) {
      problems.push(
        `"${String(id)}" is not a Platform page (${PLATFORM_PAGE_IDS.join(", ")})`,
      );
    } else if (seen.has(id)) problems.push(`"${id}" is named twice`);
    seen.add(id);
  }
  return problems;
}
