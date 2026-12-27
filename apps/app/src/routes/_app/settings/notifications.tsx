// Settings → Notifications (stage 6b, ADR 0172): your own preferences. For each notification type,
// whether it also reaches you by email, Slack DM or on your phone (in-app is always on), and the daily digest in
// the app (on by default) and by email (ADR 0206). A change saves at once. Channels an admin has
// not set up yet are shown but disabled. Admins also get links to the org's delivery settings and Slack channel routes.
// Mock-up of the Phone column: .kim/mockups/gym/phone-alerts/.
import type { CoreOutput } from "@composable-os/core";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { FieldLabel } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Switch } from "@composable-os/ui/components/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRightIcon, HashIcon, SendIcon } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { useAiOn } from "#/lib/ai";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/notifications")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => opensWith(page, [read("notification.preferences", {})]),
  component: NotificationSettingsPage,
});

type Preferences = CoreOutput<"notification.preferences">;
type TypeRow = Preferences["types"][number];
type Channel = TypeRow["channels"][number];

const CHANNELS: { id: Channel; label: string }[] = [
  { id: "email", label: "Email" },
  { id: "slack", label: "Slack DM" },
];

/**
 * Alerts on the staff member's own phone (stage 148): a column once this deployment sends them. Until
 * then nothing here can turn them on, so nothing is said of them.
 */
const PHONE = { id: "push", label: "Phone" } as const satisfies { id: Channel; label: string };

const CATEGORY_LABELS: Record<string, string> = {
  approvals: "Approvals",
  automations: "Automations",
  system: "Messages",
};

function NotificationSettingsPage() {
  const { isAdmin } = Route.useRouteContext();
  const prefs = useOp("notification.preferences", {});

  return (
    <PageLayout
      title="Notifications"
      back={{ to: "/settings", label: "Settings" }}
      description="Every notification shows in the app. Choose which also reach you another way, and whether you get a daily digest."
    >
      <div className="grid gap-6">
        {prefs.isPending ? (
          <Skeleton className="h-72" />
        ) : prefs.isError ? (
          <ErrorState
            title="Could not load your notification preferences"
            error={prefs.error}
            onRetry={() => void prefs.refetch()}
          />
        ) : (
          <>
            <PreferencesCard prefs={prefs.data} isAdmin={isAdmin} />
            <DigestCard prefs={prefs.data} />
          </>
        )}
        {isAdmin && <AdminLinks />}
      </div>
    </PageLayout>
  );
}

function PreferencesCard({ prefs, isAdmin }: { prefs: Preferences; isAdmin: boolean }) {
  const save = useOpMutation("notification.setPreferences");
  const shown = prefs.available.push ? [...CHANNELS, PHONE] : CHANNELS;
  const unavailable = CHANNELS.filter((c) => !prefs.available[c.id]);

  async function toggle(row: TypeRow, channel: Channel, on: boolean) {
    const channels = on
      ? [...new Set([...row.channels, channel])]
      : row.channels.filter((c) => c !== channel);
    try {
      await save.mutateAsync({ channels: { [row.type]: channels } });
      toast.success(
        `${row.label}: ${channels.length ? `in-app and ${channels.map(channelLabel).join(" and ")}` : "in-app only"}`,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const categories = [...new Set(prefs.types.map((t) => t.category))];
  return (
    <Card data-testid="notification-preferences">
      <CardHeader>
        <CardTitle>Where notifications reach you</CardTitle>
        <CardDescription>
          In-app is always on. Email and Slack messages go out through the org's connections.
          {prefs.available.push
            ? " Phone alerts go to each phone you are signed in on, and wait through quiet hours."
            : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {unavailable.length > 0 && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            {unavailable.map((c) => c.label).join(" and ")} {unavailable.length > 1 ? "are" : "is"}{" "}
            not set up yet
            {isAdmin ? (
              <>
                {" "}
                (
                <Link to="/settings/notification-delivery" className="underline">
                  set up delivery
                </Link>
                )
              </>
            ) : (
              ": an admin turns it on"
            )}
            . Your choices are kept and take effect then.
          </p>
        )}
        <div className="overflow-hidden rounded-lg border">
          <Table className="w-full text-sm">
            <TableHeader className="bg-muted/50 text-left text-muted-foreground">
              <TableRow>
                <TableHead scope="col" className="px-3 py-2 font-medium whitespace-normal">
                  Notification
                </TableHead>
                <TableHead
                  scope="col"
                  className="hidden w-20 px-2 py-2 text-center font-medium sm:table-cell whitespace-normal"
                >
                  In-app
                </TableHead>
                {shown.map((c) => (
                  <TableHead
                    key={c.id}
                    scope="col"
                    className="w-20 px-2 py-2 text-center font-medium whitespace-normal"
                  >
                    {c.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            {categories.map((category) => (
              <TableBody key={category} className="border-t">
                <TableRow>
                  <TableHead
                    scope="rowgroup"
                    colSpan={shown.length + 2}
                    className="bg-muted/20 px-3 pt-2 pb-1 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase whitespace-normal"
                  >
                    {CATEGORY_LABELS[category] ?? category}
                  </TableHead>
                </TableRow>
                {prefs.types
                  .filter((t) => t.category === category)
                  .map((row) => (
                    <TableRow key={row.type} data-testid="notification-type" data-type={row.type}>
                      <TableHead
                        scope="row"
                        className="px-3 py-2 text-left font-normal whitespace-normal"
                      >
                        {row.label}
                      </TableHead>
                      <TableCell className="hidden px-2 py-2 text-center sm:table-cell whitespace-normal">
                        <Checkbox checked disabled aria-label={`${row.label} in-app (always on)`} />
                      </TableCell>
                      {shown.map((c) => (
                        <TableCell key={c.id} className="px-2 py-2 text-center whitespace-normal">
                          <Checkbox
                            checked={row.channels.includes(c.id)}
                            disabled={save.isPending}
                            aria-label={`${row.label} by ${c.label}`}
                            onCheckedChange={(v) => void toggle(row, c.id, v === true)}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
              </TableBody>
            ))}
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function channelLabel(channel: Channel): string {
  return [...CHANNELS, PHONE].find((c) => c.id === channel)?.label.toLowerCase() ?? channel;
}

function DigestCard({ prefs }: { prefs: Preferences }) {
  const save = useOpMutation("notification.setPreferences");
  const aiOn = useAiOn();
  async function set(change: { digest?: boolean; digestInApp?: boolean }, message: string) {
    try {
      await save.mutateAsync(change);
      toast.success(message);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Card data-testid="notification-digest">
      <CardHeader>
        <CardTitle>Daily digest</CardTitle>
        <CardDescription>
          Once a day: changes others made to records you own or are assigned, your tasks due today
          or overdue, the approvals waiting for you and your unread notifications.
          {aiOn ? " When AI is set up it starts with a short overview, labelled AI-generated." : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex items-center gap-3">
          <Switch
            id="notification-digest-in-app"
            checked={prefs.digestInApp}
            disabled={save.isPending}
            onCheckedChange={(v) =>
              void set({ digestInApp: v }, v ? "In-app digest on" : "In-app digest off")
            }
          />
          <FieldLabel htmlFor="notification-digest-in-app" className="font-normal">
            Show a daily digest in my notifications
          </FieldLabel>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Switch
            id="notification-digest"
            checked={prefs.digest}
            disabled={save.isPending}
            onCheckedChange={(v) =>
              void set({ digest: v }, v ? "Email digest on" : "Email digest off")
            }
          />
          <FieldLabel htmlFor="notification-digest" className="font-normal">
            Email me a daily digest
          </FieldLabel>
          {!prefs.available.email && (
            <span className="text-xs text-muted-foreground">(email is not set up yet)</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function AdminLinks() {
  return (
    <section aria-labelledby="notification-admin" className="grid gap-3">
      <h2 id="notification-admin" className="text-sm font-medium text-muted-foreground">
        For the org (admins)
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <AdminLink
          to="/settings/notification-delivery"
          icon={<SendIcon className="size-5" />}
          title="Delivery"
          description="The org connections email and Slack go out through, escalation of unread approvals and the digest hour."
        />
        <AdminLink
          to="/settings/notification-routes"
          icon={<HashIcon className="size-5" />}
          title="Slack channel routes"
          description="Post record events to Slack channels, e.g. deals won → #sales."
        />
      </div>
    </section>
  );
}

function AdminLink({
  to,
  icon,
  title,
  description,
}: {
  to: "/settings/notification-delivery" | "/settings/notification-routes";
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Link
      to={to}
      className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Card className="h-full transition-colors hover:bg-accent/50">
        <CardHeader className="flex flex-row items-start gap-3">
          <div className="mt-0.5 text-muted-foreground">{icon}</div>
          <div className="grid flex-1 gap-1">
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
        </CardHeader>
      </Card>
    </Link>
  );
}
