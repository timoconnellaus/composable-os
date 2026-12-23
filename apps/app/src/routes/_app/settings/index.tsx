// Settings (stage 79 step 11, ADR 1000 decision 7, U15, U25): three sections, in this order.
// - Your business: what the business runs on, grouped like the menu. Each group is a place of the
//   menu (Classes, Members) holding its packs' settings and set-up lists, exactly as `places.mine`
//   files them; a group opens on its own page (`/settings/business/<place>`).
// - People and access: who signs in, their roles, what AI may do without review, devices.
// - Platform: the machinery, for admins only (U14): Installed features, Automations, Trash, System
//   status, integrations, AI, storage, updates and the rest. The business's own rules the host
//   keeps (agreements, checklists, kinds of note, order rules) are in Your business, under the
//   place each is about, as `places.mine` files them.
// A person's own preferences (notifications, voice, the assistant's memory, routines, theme, their
// own connections) are in the account menu, not here. Every page keeps its URL.
import { Card, CardDescription, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link, type LinkProps } from "@tanstack/react-router";
import {
  ActivityIcon,
  BotIcon,
  ChevronRightIcon,
  type CoinsIcon,
  CreditCardIcon,
  DatabaseIcon,
  DownloadCloudIcon,
  GavelIcon,
  LifeBuoyIcon,
  PlugIcon,
  PlugZapIcon,
  PuzzleIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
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
import { useAiOn } from "#/lib/ai";
import { placeIcon, readMyPlaces, useMyPlaces } from "#/lib/places";

export const Route = createFileRoute("/_app/settings/")({
  staticData: { pageWidth: "narrow" },
  // Your business is the menu's places (`places.mine`, cached; ADR 1250): read before the page
  // opens, in the browser, so it opens whole.
  loader: async ({ context }) => {
    if (typeof window === "undefined") return;
    await readMyPlaces(context.queryClient, context.user.id).catch(() => undefined);
  },
  component: SettingsPage,
});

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

/**
 * The icons a Platform page may name (`PLATFORM_PAGES`, ADR 1430), held here so the build carries
 * only these. A name not here draws the default.
 */
const PLATFORM_ICONS: Readonly<Record<string, typeof CoinsIcon>> = {
  activity: ActivityIcon,
  bot: BotIcon,
  "credit-card": CreditCardIcon,
  database: DatabaseIcon,
  "download-cloud": DownloadCloudIcon,
  gavel: GavelIcon,
  "plug-zap": PlugZapIcon,
  puzzle: PuzzleIcon,
  "scroll-text": ScrollTextIcon,
  sparkles: SparklesIcon,
  "trash-2": Trash2Icon,
  workflow: WorkflowIcon,
  zap: ZapIcon,
};

const platformDescription = (ai: boolean) =>
  `How the system runs: what is installed, automations, ${ai ? "AI, " : ""}storage and updates.`;

/**
 * Platform: the machinery, for admins (U14, U15). The pages are the product's, as `places.mine`
 * gives them (`menu.platform`, ADR 1430): nothing here decides which there are, or their words.
 */
function Platform() {
  const places = useMyPlaces();
  const aiOn = useAiOn();
  const pages = places.data?.platform ?? [];
  if (places.isPending) {
    return (
      <SettingsSection title="Platform" description={platformDescription(aiOn)}>
        <Skeleton className="h-24" />
      </SettingsSection>
    );
  }
  // A product that shows none has no Platform section.
  if (!pages.length) return null;
  return (
    <SettingsSection title="Platform" description={platformDescription(aiOn)}>
      {pages.map((page) => (
        <EntryCard
          key={page.id}
          entry={{
            icon: icon(PLATFORM_ICONS[page.icon] ?? SettingsIcon),
            title: page.label,
            description: page.description,
            // An address the admin has today, given by the host as a tab's route is.
            to: page.route as LinkProps["to"],
            testId: `settings-platform-${page.id}`,
          }}
        />
      ))}
    </SettingsSection>
  );
}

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
    <PageLayout title="Settings">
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
        {isAdmin && <Platform />}
      </div>
    </PageLayout>
  );
}
