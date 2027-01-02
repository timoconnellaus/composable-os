// Settings → Messages (admins; ADRs 0590, 0670, 2082): what the shipped packs send members without
// a person's approval (a booking's confirmation, a class reminder), each kind with the ways it goes
// (app, email, text) and what it emailed in the last week; quiet hours; the business's own site, the
// only place they link to; and the log of what went out on its own and what was held for a person.
// Changing any of it is a human admin's only (routineMail.settings.update).
// Mock-up: .kim/mockups/gym/phone-alerts/ (Settings, Messages).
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
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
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
import { createFileRoute } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { MailToConnect } from "#/components/settings/mail-to-connect";
import { formatDateTime } from "#/lib/format";
import {
  goesBy,
  MESSAGE_WAYS,
  type MessageKind,
  type MessageWay,
  wayChange,
} from "#/lib/message-ways";
import { opensWith, read } from "#/lib/page-reads";
import { useSettingName } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/routine-email")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      page.context.isAdmin && read("routineMail.get", {}),
      page.context.isAdmin && read("settings.get", {}),
      page.context.isAdmin && read("routineMail.log", { limit: 50 }),
    ]),
  component: RoutineEmailPage,
});

function RoutineEmailPage() {
  const title = useSettingName("/settings/routine-email", "Messages");
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout
      title={title}
      back={{ to: "/settings", label: "Settings" }}
      description={say(
        "What {term:customers} are sent without anyone pressing send: confirmations, changes, cancellations and reminders.",
      )}
    >
      {isAdmin ? (
        <div className="grid gap-6">
          <MailToConnect />
          <PacksCard />
          <KindsCard />
          <QuietHoursCard />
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
          Only admins can see these settings.
        </p>
      )}
    </PageLayout>
  );
}

const POLICY: Record<"auto" | "review" | "deny", string> = {
  auto: "What you turned on above goes out on its own. A message with anything unusual in it (a link in a name, words an AI wrote) waits in Approvals instead.",
  review: "Each of these waits for approval now, because your approval policy is Cautious.",
  deny: "Nothing is sent: sending is switched off here.",
};

function KindsCard() {
  const state = useOp("routineMail.get", {});
  const settings = useOp("settings.get", {});
  const update = useOpMutation("routineMail.settings.update");
  if (state.isPending) return <Skeleton className="h-48" />;
  if (state.isError) {
    return (
      <ErrorState
        title="Could not load messages"
        error={state.error}
        onRetry={() => void state.refetch()}
      />
    );
  }
  const { kinds, sendsOnItsOwn, alertsReady, quietZone } = state.data;
  const textsReady = Boolean(
    state.data.senderName &&
      state.data.textLimitMinor > 0 &&
      state.data.textSegmentPriceMinor &&
      state.data.textCountries.length,
  );
  const ready: Record<MessageWay, boolean> = {
    email: true,
    push: alertsReady,
    text: textsReady,
  };

  // Never a guess: until the business's own zone is known, a way that needs it can't be turned on.
  const zoneKnown = Boolean(quietZone ?? settings.data?.timezone);

  async function toggle(kind: MessageKind, way: MessageWay, on: boolean) {
    const change = wayChange(kind, way, on);
    try {
      await update.mutateAsync({
        ...change,
        // Quiet hours are read in a zone an admin set: the first tick sets the business's own.
        ...(on && way !== "email" && !quietZone && settings.data
          ? { quietZone: settings.data.timezone }
          : {}),
      });
      const off = change.kinds?.[kind.id] === false;
      toast.success(off ? `${kind.label}: not sent at all` : "Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>What we send</CardTitle>
        <CardDescription>
          {say(
            "Messages about bookings and payments are always emailed while they are on. {Term:customers} can turn off texts and app alerts for themselves.",
          )}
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
          <p className="text-sm text-muted-foreground">Nothing is sent on its own here.</p>
        ) : (
          <Table className="w-full text-sm">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="whitespace-normal">
                  Message
                </TableHead>
                {MESSAGE_WAYS.map(({ way, label }) => (
                  <TableHead key={way} scope="col" className="w-14 px-0 text-center">
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {kinds.map((kind) => (
                <TableRow key={kind.id} data-testid={`routine-kind-${kind.id}`}>
                  <TableHead scope="row" className="py-2 text-left font-normal whitespace-normal">
                    <span className="block font-medium text-foreground">{kind.label}</span>
                    {/* On a phone the name says enough, as the drawing has it. */}
                    <span className="hidden text-muted-foreground sm:block">
                      {kind.description}
                    </span>
                    {(kind.lastWeek.sent > 0 ||
                      kind.lastWeek.waiting > 0 ||
                      kind.lastWeek.other > 0) && (
                      <span className="block text-xs text-muted-foreground">
                        Emails in the last 7 days: {kind.lastWeek.sent} sent,{" "}
                        {kind.lastWeek.waiting} waiting for approval
                        {kind.lastWeek.other ? `, ${kind.lastWeek.other} refused or failed` : ""}.
                      </span>
                    )}
                  </TableHead>
                  {MESSAGE_WAYS.map(({ way, label }) => {
                    const on = goesBy(kind, way);
                    return (
                      <TableCell key={way} className="px-0 text-center align-top">
                        {on === null ? null : (
                          <span className="relative mx-auto grid size-11 place-items-center">
                            <Checkbox
                              className="after:absolute after:inset-0"
                              checked={on}
                              // One already on can be turned off, whatever is set up.
                              disabled={
                                update.isPending ||
                                (!on && (!ready[way] || (way !== "email" && !zoneKnown)))
                              }
                              onCheckedChange={(v) => void toggle(kind, way, v === true)}
                              aria-label={`${kind.label} by ${label.toLowerCase()}`}
                            />
                          </span>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {(!alertsReady || !textsReady) && (
          <p className="text-sm text-muted-foreground">
            {!alertsReady && !textsReady
              ? "App alerts and texts are"
              : alertsReady
                ? "Texts are"
                : "App alerts are"}{" "}
            not set up here yet.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** When texts and app alerts wait (ADR 0676); what cannot wait, a cancelled class, goes anyway. */
function QuietHoursCard() {
  const state = useOp("routineMail.get", {});
  const settings = useOp("settings.get", {});
  const update = useOpMutation("routineMail.settings.update");
  const quiet = state.data?.quietHours;
  const zone = state.data?.quietZone ?? settings.data?.timezone;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await update.mutateAsync({
        quietHours: { start: String(form.get("start")), end: String(form.get("end")) },
        quietZone: zone,
      });
      toast.success("Quiet hours saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quiet hours</CardTitle>
        <CardDescription>
          {say(
            "App alerts and texts wait until quiet hours end. A cancellation or a place that came free goes at once by the app, and email is never held. The same time twice means no quiet hours.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!quiet || !zone ? (
          <Skeleton className="h-10" />
        ) : (
          <Form
            onSubmit={onSubmit}
            className="flex flex-wrap items-end gap-2"
            key={`${quiet.start} ${quiet.end}`}
          >
            <Field need="required" missing="Add a time" className="grid w-36 gap-2">
              <FieldLabel htmlFor="quiet-start">From</FieldLabel>
              <Input id="quiet-start" name="start" type="time" defaultValue={quiet.start} />
            </Field>
            <Field need="required" missing="Add a time" className="grid w-36 gap-2">
              <FieldLabel htmlFor="quiet-end">To</FieldLabel>
              <Input id="quiet-end" name="end" type="time" defaultValue={quiet.end} />
            </Field>
            <Button type="submit" variant="outline" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
            {zone && (
              <p className="basis-full text-sm text-muted-foreground">
                In {zone.replaceAll("_", " ")} time.
              </p>
            )}
          </Form>
        )}
      </CardContent>
    </Card>
  );
}

function PacksCard() {
  const state = useOp("routineMail.get", {});
  const settings = useOp("settings.get", {});
  const update = useOpMutation("routineMail.settings.update");
  if (!state.data) return null;
  const { packs, orgDailyCap, retentionMonths, quietZone } = state.data;

  async function toggle(id: string, label: string, on: boolean) {
    try {
      await update.mutateAsync({
        packs: { [id]: on },
        // The app starts beside email, and its quiet hours need the business's zone.
        ...(on && !quietZone && settings.data ? { quietZone: settings.data.timezone } : {}),
      });
      toast.success(
        on
          ? `Messages from ${label} now go out on their own`
          : `Messages from ${label} wait for approval again`,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Send without approval</CardTitle>
        <CardDescription>
          While this is off, each message waits in Approvals for someone to send it. While it is on,
          it goes straight to the person it is about (and a child's parents or guardians), or to the
          address that paid an order. At most {orgDailyCap.toLocaleString()} emails go out this way
          in a day, and the list of what was sent is kept for {retentionMonths} months.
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
              aria-label={`Send messages from ${pack.label} without approval`}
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
      toast.success(value ? "Saved. Messages link only there." : "Removed: no links");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your site</CardTitle>
        <CardDescription>
          The only place these messages link to. Left empty, they carry no link and say to sign in.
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
      toast.success(value ? "Saved. Replies go there." : "Removed: no reply address");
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
            "Where a {term:customer}'s reply to one of these emails goes. Empty: the emails carry no reply address. Sign-in codes never carry one.",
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
  delivered: "Delivered",
  waiting: "Waiting for approval",
  held: "Not sent",
  stopped: "They turned it off",
  expired: "Too late to send",
  over_limit: "Over the limit",
  no_channel: "No way to reach them",
  off: "Not sent (off)",
  denied: "Refused",
  failed: "Failed",
  ready: "Sending",
  sending: "Sending",
};
const WAY: Record<string, string> = { email: "Email", text: "Text", push: "App alert" };

/** What became of one: an alert or a text that waits is waiting for quiet hours, not a person. */
function statusWords(item: { channel: string; status: string }): string {
  if (item.status === "waiting" && item.channel !== "email") return "Waiting";
  return STATUS[item.status] ?? item.status;
}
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
          Every message asked for: the record it is about, who it went to and why, what started it,
          and what became of it.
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
                  <Badge variant="outline">{WAY[item.channel] ?? item.channel}</Badge>
                  <Badge variant={item.status === "sent" ? "secondary" : "outline"}>
                    {statusWords(item)}
                  </Badge>
                  {!item.routine && item.status !== "off" && <Badge variant="outline">Held</Badge>}
                </div>
                <span className="text-muted-foreground">
                  {formatDateTime(item.at)} · to{" "}
                  {item.recipient
                    ? `${item.recipient} (${RULE[item.recipientRule]})`
                    : RULE[item.recipientRule]}{" "}
                  · about {item.object} {item.recordId} · started by {item.trigger}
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
