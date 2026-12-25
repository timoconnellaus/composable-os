// Settings → Routine email (admins; ADR 0590): the fixed emails the shipped packs send members
// without a person's approval (a booking's confirmation, a class reminder), each kind with its
// switch and what it sent in the last week; the business's own site, the only place they link
// to; and the log of what went out on its own and what was held for a person. Changing a switch
// or the site is a human admin's only (routineMail.settings.update).
import { say } from "@composable-os/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Switch } from "@composable-os/ui/components/switch";
import { createFileRoute } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { formatDateTime } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/routine-email")({
  staticData: { pageWidth: "narrow" },
  component: RoutineEmailPage,
});

function RoutineEmailPage() {
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout
      title="Routine email"
      back={{ to: "/settings", label: "Settings" }}
      description={say(
        "The fixed emails your packs send {term:customers} on their own: confirmations, changes, cancellations and reminders.",
      )}
    >
      {isAdmin ? (
        <div className="grid gap-6">
          <PacksCard />
          <KindsCard />
          <SiteCard />
          <ReplyToCard />
          <LogCard />
        </div>
      ) : (
        <p
          className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm"
          role="note"
        >
          <LockIcon className="size-4" aria-hidden />
          Only admins can see routine email.
        </p>
      )}
    </PageLayout>
  );
}

const POLICY: Record<"auto" | "review" | "deny", string> = {
  auto: "Routine email goes out on its own. Everything else a pack or the assistant sends still waits for approval.",
  review:
    "Each routine email waits for approval now: your approval policy is Cautious, or this deployment's floor reviews outbound actions.",
  deny: "No routine email is sent: this deployment's floor refuses outbound actions.",
};

function KindsCard() {
  const state = useOp("routineMail.get", {});
  const update = useOpMutation("routineMail.settings.update");
  if (state.isPending) return <Skeleton className="h-48" />;
  if (state.isError) {
    return (
      <ErrorState
        title="Could not load routine email"
        error={state.error}
        onRetry={() => void state.refetch()}
      />
    );
  }
  const { kinds, sendsOnItsOwn } = state.data;

  async function toggle(id: string, on: boolean) {
    try {
      await update.mutateAsync({ kinds: { [id]: on } });
      toast.success(on ? "Turned on" : "Turned off: it is not sent, and not queued");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>What is sent on its own</CardTitle>
        <CardDescription>
          Each email's words are fixed by its pack, and it goes only to the person the record is
          about (and their parents or guardians), or to the address an order was paid from. It is
          sent on its own only when a person stands behind everything it shows: what an AI wrote or
          changed is held. Turning a kind off means it is not sent at all, not even for approval.
          One with anything unusual in it (a link in a name, more than 20 to one person in a day, a
          change an AI wrote that nobody approved, more than the organisation's daily limit) waits
          in Approvals instead.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p
          className="rounded-md border bg-muted/50 px-3 py-2 text-sm"
          role="note"
          data-testid="routine-policy"
        >
          {POLICY[sendsOnItsOwn]}
        </p>
        {kinds.length === 0 ? (
          <p className="text-sm text-muted-foreground">No installed pack sends routine email.</p>
        ) : (
          <ul className="grid gap-3">
            {kinds.map((kind) => (
              <li
                key={kind.id}
                className="flex items-start justify-between gap-4 rounded-md border p-3"
                data-testid={`routine-kind-${kind.id}`}
              >
                <div className="grid gap-1">
                  <Field orientation="horizontal" className="flex flex-wrap items-center gap-2">
                    <FieldLabel htmlFor={`routine-${kind.id}`} className="font-medium">
                      {kind.label}
                    </FieldLabel>
                    <Badge variant="secondary">{kind.extensionLabel}</Badge>
                    {!kind.on && <Badge variant="outline">Off: not sent, not queued</Badge>}
                  </Field>
                  <p className="text-sm text-muted-foreground">{kind.description}</p>
                  <p className="text-xs text-muted-foreground">
                    Last 7 days: {kind.lastWeek.sent} sent, {kind.lastWeek.waiting} waiting for
                    approval, {kind.lastWeek.off} not sent while off
                    {kind.lastWeek.other ? `, ${kind.lastWeek.other} refused or failed` : ""}.
                  </p>
                </div>
                <Switch
                  id={`routine-${kind.id}`}
                  checked={kind.on}
                  disabled={update.isPending}
                  onCheckedChange={(on) => void toggle(kind.id, on)}
                  aria-label={`Send ${kind.label}`}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function PacksCard() {
  const state = useOp("routineMail.get", {});
  const update = useOpMutation("routineMail.settings.update");
  if (!state.data) return null;
  const { packs, orgDailyCap, retentionMonths } = state.data;

  async function toggle(id: string, label: string, on: boolean) {
    try {
      await update.mutateAsync({ packs: { [id]: on } });
      toast.success(
        on
          ? `${label}'s routine email now goes out on its own`
          : `${label}'s emails wait for approval again`,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Turn routine email on</CardTitle>
        <CardDescription>
          Off until you turn it on. When it is on, each kind below is sent without anyone approving
          it, to the person the record belongs to (and their parents or guardians), or to the
          address that paid an order. Until then each of these emails waits for approval, as before.
          At most {orgDailyCap.toLocaleString()} go out on their own in a day; the log is kept for{" "}
          {retentionMonths} months.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {packs.map((pack) => (
          <Field
            orientation="horizontal"
            key={pack.id}
            className="flex items-center justify-between gap-4 rounded-md border p-3"
            data-testid={`routine-pack-${pack.id}`}
          >
            <FieldLabel htmlFor={`routine-pack-${pack.id}`} className="font-medium">
              {pack.label}: {pack.on ? "sent on its own" : "off, each waits for approval"}
            </FieldLabel>
            <Switch
              id={`routine-pack-${pack.id}`}
              checked={pack.on}
              disabled={update.isPending}
              onCheckedChange={(on) => void toggle(pack.id, pack.label, on)}
              aria-label={`Send ${pack.label}'s routine email without approval`}
            />
          </Field>
        ))}
      </CardContent>
    </Card>
  );
}

function SiteCard() {
  const state = useOp("routineMail.get", {});
  const update = useOpMutation("routineMail.settings.update");
  const site = state.data?.siteOrigin;
  const page = state.data?.bookingPage;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = String(form.get("siteOrigin") ?? "").trim();
    const page = String(form.get("bookingPage") ?? "").trim();
    try {
      await update.mutateAsync({ siteOrigin: value || null, bookingPage: page || null });
      toast.success(value ? "Saved. Routine email links only there." : "Removed: no links");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your site</CardTitle>
        <CardDescription>
          The only place routine email links to (a pack's "your bookings" page must be on it).
          Empty: the emails carry no link and say to sign in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {state.isPending ? (
          <Skeleton className="h-10" />
        ) : (
          <form
            onSubmit={onSubmit}
            className="flex flex-wrap items-end gap-2"
            key={`${site} ${page}`}
          >
            <Field className="grid flex-1 basis-64 gap-2">
              <FieldLabel htmlFor="routine-site">Site address</FieldLabel>
              <Input
                id="routine-site"
                name="siteOrigin"
                type="url"
                placeholder="https://www.example.com"
                defaultValue={site ?? ""}
              />
            </Field>
            <Field need="optional" className="grid flex-1 basis-40 gap-2">
              <FieldLabel htmlFor="routine-booking-page">Booking page</FieldLabel>
              <Input
                id="routine-booking-page"
                name="bookingPage"
                placeholder="/book"
                defaultValue={page ?? ""}
              />
            </Field>
            <Button type="submit" variant="outline" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The business's own reply address (stage 66 step 9): routine email's Reply-To, so a member's
 * reply reaches the business. Only this address keeps routine email going on its own.
 */
function ReplyToCard() {
  const state = useOp("routineMail.get", {});
  const update = useOpMutation("routineMail.settings.update");
  const replyTo = state.data?.replyTo;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("replyTo") ?? "").trim();
    try {
      await update.mutateAsync({ replyTo: value || null });
      toast.success(value ? "Saved. Replies to routine email go there." : "Removed: no Reply-To");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Replies</CardTitle>
        <CardDescription>
          {say(
            "Where a {term:customer}'s reply to a routine email goes. Empty: the emails carry no reply address. Sign-in codes never carry one.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {state.isPending ? (
          <Skeleton className="h-10" />
        ) : (
          <form onSubmit={onSubmit} className="flex items-end gap-2" key={replyTo ?? ""}>
            <Field className="grid flex-1 gap-2">
              <FieldLabel htmlFor="routine-reply-to">Reply address</FieldLabel>
              <Input
                id="routine-reply-to"
                name="replyTo"
                type="email"
                placeholder="hello@example.com"
                defaultValue={replyTo ?? ""}
              />
            </Field>
            <Button type="submit" variant="outline" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

const STATUS: Record<string, string> = {
  sent: "Sent",
  waiting: "Waiting for approval",
  off: "Not sent (off)",
  denied: "Refused",
  failed: "Failed",
  ready: "Sending",
  sending: "Sending",
};
const RULE: Record<string, string> = {
  person: "their own",
  guardian: "a parent or guardian",
  order: "the order's address",
};

function LogCard() {
  const log = useOp("routineMail.log", { limit: 50 });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recently</CardTitle>
        <CardDescription>
          Every routine email asked for: the record it is about, who it went to and why, what
          started it, and what became of it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {log.isPending ? (
          <Skeleton className="h-24" />
        ) : log.isError ? (
          <FieldError>{errorMessage(log.error)}</FieldError>
        ) : log.data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="grid gap-2 text-sm" data-testid="routine-log">
            {log.data.items.map((item) => (
              <li key={item.id} className="grid gap-0.5 border-b pb-2 last:border-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{item.kind}</span>
                  <span className="text-muted-foreground">{item.message}</span>
                  <Badge variant={item.status === "sent" ? "secondary" : "outline"}>
                    {STATUS[item.status] ?? item.status}
                  </Badge>
                  {!item.routine && item.status !== "off" && <Badge variant="outline">Held</Badge>}
                </div>
                <span className="text-muted-foreground">
                  {formatDateTime(item.at)} · to {item.recipient} ({RULE[item.recipientRule]}) ·
                  about {item.object} {item.recordId} · started by {item.trigger}
                  {item.triggeredBy ? ` (${item.triggeredBy.actor})` : ""}
                </span>
                {item.heldReason && (
                  <span className="text-muted-foreground">Held: {item.heldReason}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
