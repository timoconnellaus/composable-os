// Settings (stage 79 step 11, ADR 1000 decision 7, U15, U25): three sections, in this order.
// - Your business: what the business runs on, grouped like the menu. Each group is a place of the
//   menu (Classes, Members) holding its packs' settings and set-up lists, exactly as `places.mine`
//   files them; a group opens on its own page (`/settings/business/<place>`).
// - People and access: who signs in, their roles, what AI may do without review, devices.
// - Platform: the machinery, for admins only (U14): Installed features, Automations, Trash, System
//   status, AI, storage, updates and the rest.
// A person's own preferences (notifications, voice, the assistant's memory, routines, theme, their
// own connections) are in the account menu, not here. Every page keeps its URL.
import { Card, CardDescription, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link, type LinkProps } from "@tanstack/react-router";
import {
  ActivityIcon,
  BotIcon,
  ChevronRightIcon,
  CoinsIcon,
  CopyIcon,
  CreditCardIcon,
  DatabaseIcon,
  DownloadCloudIcon,
  FileSignatureIcon,
  GavelIcon,
  LifeBuoyIcon,
  ListChecksIcon,
  MailCheckIcon,
  MessagesSquareIcon,
  NotebookPenIcon,
  PlugIcon,
  PlugZapIcon,
  PuzzleIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  SparklesIcon,
  TabletSmartphoneIcon,
  Trash2Icon,
  UserCheckIcon,
  UsersIcon,
  WorkflowIcon,
  ZapIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { placeIcon, useMyPlaces } from "#/lib/places";

export const Route = createFileRoute("/_app/settings/")({ component: SettingsPage });

interface Entry {
  icon: ReactNode;
  title: string;
  description: string;
  to: LinkProps["to"];
  params?: LinkProps["params"];
  adminOnly?: boolean;
  testId?: string;
}

function EntryCard({ entry }: { entry: Entry }) {
  return (
    <Link
      to={entry.to}
      params={entry.params}
      className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      data-testid={entry.testId}
    >
      <Card className="h-full transition-colors hover:bg-accent/50">
        <CardHeader className="flex flex-row items-start gap-3">
          <div className="mt-0.5 text-muted-foreground">{entry.icon}</div>
          <div className="grid flex-1 gap-1">
            <CardTitle className="text-base">{entry.title}</CardTitle>
            <CardDescription>{entry.description}</CardDescription>
          </div>
          <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
        </CardHeader>
      </Card>
    </Link>
  );
}

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="grid gap-3">
      <div className="grid gap-0.5">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const icon = (Icon: typeof CoinsIcon) => <Icon className="size-5" />;

/** People and access: who signs in and what they, and the AI, may do. */
function peopleAndAccess(isAdmin: boolean): Entry[] {
  return [
    {
      icon: icon(UsersIcon),
      title: "Users and roles",
      description: isAdmin
        ? "See who can sign in and set their roles."
        : "See who can sign in and their roles.",
      to: "/settings/users",
    },
    {
      icon: icon(ShieldCheckIcon),
      title: "Approval policy",
      description: isAdmin
        ? "Choose how much AI and automations may do without review."
        : "See how much AI and automations may do without review.",
      to: "/settings/approval-policy",
    },
    {
      icon: icon(UserCheckIcon),
      title: "Assignment rules",
      description:
        "Who owns new people, organisations, leads and deals: round-robin or by field values, with a fallback owner.",
      to: "/settings/assignment-rules",
    },
    {
      icon: icon(TabletSmartphoneIcon),
      title: "Devices",
      description:
        "The business's own tablets: enrol one for signing at the desk, see when each was last seen, and revoke a lost one.",
      to: "/settings/devices",
      adminOnly: true,
    },
    {
      icon: icon(PlugIcon),
      title: "Connected apps",
      description: "AI apps connected over MCP, everyone's, with revoke.",
      to: "/settings/connected-apps",
      adminOnly: true,
    },
    {
      icon: icon(LifeBuoyIcon),
      title: "Support access",
      description: "Approve, deny or revoke our support team's time-limited access.",
      to: "/settings/support-access",
      adminOnly: true,
    },
  ].filter((e) => isAdmin || !e.adminOnly) as Entry[];
}

/** Platform: the machinery, for admins (U14, U15). */
const PLATFORM: Entry[] = [
  {
    icon: icon(CoinsIcon),
    title: "General",
    description: "Organisation name, logo, timezone and base currency; setup and sample data.",
    to: "/settings/general",
  },
  {
    icon: icon(PuzzleIcon),
    title: "Installed features",
    description: "What is installed, its permissions, runs and versions, and each one's switch.",
    to: "/settings/extensions",
    testId: "settings-installed-features",
  },
  {
    icon: icon(ZapIcon),
    title: "Automations",
    description: "What runs on its own when something happens, and every run.",
    to: "/automations",
  },
  {
    icon: icon(WorkflowIcon),
    title: "Automation settings",
    description: "The kill switch, the schedule timezone and the debounce window.",
    to: "/settings/automations",
  },
  {
    icon: icon(Trash2Icon),
    title: "Trash",
    description: "Deleted records, restorable for 30 days.",
    to: "/trash",
  },
  {
    icon: icon(ActivityIcon),
    title: "System status",
    description: "Whether every part of the system is working.",
    to: "/status",
  },
  {
    icon: icon(FileSignatureIcon),
    title: "Agreements",
    description:
      "The documents people agree to (terms, a waiver, health questions, a parent's consent), their versions, and where each is needed.",
    to: "/settings/agreements",
  },
  {
    icon: icon(ListChecksIcon),
    title: "Checklists",
    description:
      "Lists of steps staff tick off on a duty (a close-down clean, opening up), and which are in use.",
    to: "/settings/checklists",
  },
  {
    icon: icon(NotebookPenIcon),
    title: "Notes",
    description:
      "The kinds of note staff write about a client, their templates, and who reads each.",
    to: "/settings/notes",
  },
  {
    icon: icon(ShoppingBagIcon),
    title: "Orders",
    description:
      "The order currency, how long an unpaid order lasts, part payments and where buyers come back to.",
    to: "/settings/orders",
  },
  {
    icon: icon(MessagesSquareIcon),
    title: "Inbox",
    description: "The categories the shared inbox files its conversations under.",
    to: "/settings/inbox",
  },
  {
    icon: icon(MailCheckIcon),
    title: "Routine email",
    description:
      "The fixed emails sent to members on their own, each kind's switch, and what was sent.",
    to: "/settings/routine-email",
  },
  {
    icon: icon(CopyIcon),
    title: "Duplicates",
    description: "Scan for duplicates now, and when a shared phone number stops counting.",
    to: "/settings/duplicates",
  },
  {
    icon: icon(PlugZapIcon),
    title: "Integrations",
    description:
      "Connect mailboxes, calendars and other services, choose what syncs, and enable integrations.",
    to: "/settings/integrations",
  },
  {
    icon: icon(BotIcon),
    title: "Agents",
    description: "The kinds of agent the assistant can start, and the limits on them.",
    to: "/settings/agents",
  },
  {
    icon: icon(SparklesIcon),
    title: "AI",
    description: "Which model each AI feature uses, provider keys, usage and semantic search.",
    to: "/settings/ai",
  },
  {
    icon: icon(GavelIcon),
    title: "Policy adjudicator",
    description:
      "An AI reviewer for changes waiting for approval: your written policy, shadow mode and its agreement rate.",
    to: "/settings/adjudicator",
  },
  {
    icon: icon(ScrollTextIcon),
    title: "Audit log",
    description: "Every change, who made it and how.",
    to: "/settings/audit",
  },
  {
    icon: icon(DatabaseIcon),
    title: "Storage",
    description: "Database size against its 10 GB limit, and how long history is kept.",
    to: "/settings/storage",
  },
  {
    icon: icon(DownloadCloudIcon),
    title: "Updates",
    description: "The installed version, new releases and their changelogs, update and roll back.",
    to: "/settings/updates",
  },
  {
    icon: icon(CreditCardIcon),
    title: "Plan",
    description: "Your plan's limits on users, records and AI, and how much you use.",
    to: "/settings/plan",
  },
];

/** Your business: one group per place of the menu, as `places.mine` files the set-up. */
function YourBusiness() {
  const places = useMyPlaces();
  if (places.isPending) return <Skeleton className="h-24" />;
  const groups = places.data?.settings ?? [];
  const icons = new Map((places.data?.places ?? []).map((p) => [p.key, p.icon]));
  if (!groups.length) {
    return (
      <EmptyState
        title="Nothing to set up yet"
        description="What the business offers and its rules appear here, under the part of the menu they are about, as features are installed."
        className="py-6"
      />
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="settings-your-business">
      {groups.map((group) => {
        const Icon = placeIcon(icons.get(group.place) ?? null);
        return (
          <EntryCard
            key={group.place}
            entry={{
              icon: <Icon className="size-5" />,
              title: group.label,
              description: group.entries.map((e) => e.label).join(", "),
              to: "/settings/business/$place",
              params: { place: group.place },
              testId: `settings-place-${group.place}`,
            }}
          />
        );
      })}
    </div>
  );
}

function SettingsPage() {
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout title="Settings" width="md">
      <div className="grid gap-8">
        <section aria-label="Your business" className="grid gap-3">
          <div className="grid gap-0.5">
            <h2 className="text-base font-semibold">Your business</h2>
            <p className="text-sm text-muted-foreground">
              What the business offers and how it runs, under the part of the menu each is about.
            </p>
          </div>
          <YourBusiness />
        </section>
        <SettingsSection
          title="People and access"
          description="Who can sign in, their roles, and what AI may do without review."
        >
          {peopleAndAccess(isAdmin).map((entry) => (
            <EntryCard key={entry.title} entry={entry} />
          ))}
        </SettingsSection>
        {isAdmin && (
          <SettingsSection
            title="Platform"
            description="How the system runs: what is installed, automations, AI, storage and updates."
          >
            {PLATFORM.map((entry) => (
              <EntryCard key={entry.title} entry={entry} />
            ))}
          </SettingsSection>
        )}
      </div>
    </PageLayout>
  );
}
