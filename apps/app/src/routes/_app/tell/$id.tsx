// One thing members were told (stage 188, ADRs 2480 and 2481): who has opened it, sending it again
// to the rest, and for a new price whose has changed, who is told later and who keeps theirs
// (`notice.get`). Kind: a record page, standard.
import { formatDay } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import {
  dayWords,
  type NoticeDetail,
  type NoticePerson,
  peopleWords,
  reasonWords,
  sentWords,
  tellTitle,
} from "#/components/notices/words";
import { useBusinessPlace } from "#/lib/business-place";
import { formatMoney } from "#/lib/money";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/tell/$id")({
  staticData: { pageWidth: "standard", skeleton: "record" },
  loader: (page) => opensWith(page, [read("notice.get", { id: page.params.id })]),
  component: ToldPage,
});

const READS = ["notice.", "subscription."];

function ToldPage() {
  const { id } = Route.useParams();
  const { zone } = useBusinessPlace();
  const notice = useOp("notice.get", { id });
  const again = useOpMutation("notice.again", { invalidates: READS });
  const [stopping, setStopping] = useState(false);
  const back = { to: "/tell", label: tellTitle() } as const;
  if (!notice.data) {
    return (
      <PageLayout title="Message" back={back}>
        {notice.isError ? (
          <ErrorState
            title="Could not load this message"
            error={notice.error}
            onRetry={() => void notice.refetch()}
          />
        ) : (
          <Skeleton className="h-64" />
        )}
      </PageLayout>
    );
  }
  const n = notice.data;
  const heard = n.told + n.sending;
  return (
    <PageLayout
      title={n.title}
      back={back}
      description={[n.who, sentWords(n, zone)].join(" · ")}
      actions={
        <>
          {n.canStop && (
            <Button variant="outline" onClick={() => setStopping(true)}>
              {n.price && n.state === "sent" ? "Call off the new price" : "Stop it"}
            </Button>
          )}
          {/* Once a day at most: the button is there once it can be pressed. */}
          {n.rest > 0 && n.againAt === null && (
            <Button
              disabled={again.isPending}
              onClick={() =>
                again.mutate(
                  { id },
                  {
                    onSuccess: ({ count }) => {
                      toast.success(`Sent again to ${peopleWords(count)}`);
                    },
                    onError: (error) => {
                      toast.error(errorMessage(error));
                    },
                  },
                )
              }
            >
              {`Send again to ${n.rest}`}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <People notice={n} />
        <Card>
          <CardHeader>
            <CardTitle>What it says</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {n.state === "sent" && (
              <p>
                <strong className="font-medium tabular-nums">{`Opened by ${n.opened} of ${heard}`}</strong>
                <br />
                <span className="text-muted-foreground">
                  Counted when they open it in the app or on your website. Reading the email isn't
                  counted.
                </span>
              </p>
            )}
            {n.calledOff && (
              <p>
                <strong className="font-medium">
                  {n.price ? "The new price was called off." : "The change was called off."}
                </strong>
                {n.price && (
                  <>
                    <br />
                    <span className="text-muted-foreground">
                      Everyone goes on paying what they pay now.
                    </span>
                  </>
                )}
              </p>
            )}
            {n.price && !n.calledOff && (
              <p>
                {`${n.price.plan} goes from ${formatMoney(n.price.from, n.price.currency)} to ${formatMoney(n.price.to, n.price.currency)}`}
                {n.startsOn ? ` from ${dayWords(n.startsOn)}` : ""}.
                {!n.price.started && (
                  <>
                    <br />
                    <span className="text-muted-foreground">
                      {`People who join before then pay ${formatMoney(n.price.from, n.price.currency)} and keep it.`}
                    </span>
                  </>
                )}
              </p>
            )}
            <p className="whitespace-pre-wrap">{n.words}</p>
            {!n.price && !n.calledOff && n.startsOn && (
              <p className="text-muted-foreground">{`Starts on ${dayWords(n.startsOn)}`}</p>
            )}
          </CardContent>
        </Card>
      </div>
      {stopping && <StopDialog notice={n} onClose={() => setStopping(false)} />}
    </PageLayout>
  );
}

const GROUPS: { title: string; of: (p: NoticePerson) => boolean }[] = [
  { title: "Told", of: (p) => p.state === "told" || p.state === "queued" },
  { title: "Told later", of: (p) => p.state === "waiting" },
  { title: "Not told", of: (p) => p.state === "not_told" },
  { title: "Left out", of: (p) => p.state === "left_out" || p.state === "stopped" },
];

function People({ notice }: { notice: NoticeDetail }) {
  const [keeping, setKeeping] = useState<NoticePerson | null>(null);
  if (!notice.people.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {notice.state === "scheduled"
          ? "The people are worked out when it goes, so someone who joins before then hears too."
          : "Nobody was told."}
      </p>
    );
  }
  return (
    <div className="grid gap-4">
      {GROUPS.map(({ title, of }) => {
        const people = notice.people.filter(of);
        if (!people.length) return null;
        return (
          <section key={title} className="grid gap-2">
            <h2 className="text-sm font-medium">{`${title} (${people.length})`}</h2>
            <ItemGroup className="gap-2" aria-label={title}>
              {people.map((p) => (
                <PersonRow
                  key={p.id}
                  person={p}
                  currency={notice.price?.currency ?? null}
                  onKeep={() => setKeeping(p)}
                />
              ))}
            </ItemGroup>
          </section>
        );
      })}
      {keeping && <KeepDialog person={keeping} onClose={() => setKeeping(null)} />}
    </div>
  );
}

function PersonRow({
  person: p,
  currency,
  onKeep,
}: {
  person: NoticePerson;
  currency: string | null;
  onKeep: () => void;
}) {
  const { zone } = useBusinessPlace();
  const day = (iso: string) =>
    formatDay(iso, { ...(zone ? { zone } : {}), weekday: "short", year: false });
  const price = p.price;
  const priceWords = () => {
    if (!price || !currency) return null;
    if (price.now === "changed")
      return `Pays ${formatMoney(price.to, currency)} since ${day(price.on)}`;
    if (price.now === "leaving") return "Leaving, so their price doesn't change";
    if (price.now === "coming")
      return `Pays ${formatMoney(price.to, currency)} from ${day(price.on)}`;
    return `Keeps ${formatMoney(price.from, currency)}`;
  };
  const facts = [
    p.about ? `About ${p.about}` : null,
    p.state === "waiting" && p.reason === "contract" && p.again
      ? `In a contract until ${day(p.again)}`
      : reasonWords(p.reason),
    priceWords(),
  ].filter(Boolean);
  const canKeep = price?.now === "coming" || p.state === "waiting";
  return (
    <Item variant="outline" size="sm" role="listitem" data-cos="row:notice.person">
      <ItemContent className="min-w-0">
        <ItemTitle>
          <Link
            to="/people/$id"
            params={{ id: p.personId }}
            className="hover:underline max-sm:flex max-sm:min-h-11 max-sm:items-center"
          >
            {p.name}
          </Link>
        </ItemTitle>
        {facts.length > 0 && (
          <ItemDescription className="line-clamp-none">{facts.join(" · ")}</ItemDescription>
        )}
      </ItemContent>
      <ItemActions className="max-sm:w-full max-sm:justify-between">
        {p.state === "queued" && <span className="text-sm text-muted-foreground">On its way</span>}
        {p.state === "told" && (
          <span className="text-sm text-muted-foreground">
            {p.openedAt ? `Opened ${day(p.openedAt)}` : "Not opened yet"}
          </span>
        )}
        {canKeep && (
          <Button
            variant="outline"
            size="sm"
            className="max-sm:h-11"
            aria-label={`Keep ${p.name}'s price`}
            onClick={onKeep}
          >
            Keep their price
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}

function KeepDialog({ person, onClose }: { person: NoticePerson; onClose: () => void }) {
  const keep = useOpMutation("notice.keepPrice", { invalidates: READS });
  return (
    <ReasonDialog
      title={`Keep ${person.name}'s price`}
      description={
        person.state === "told"
          ? "They go on paying what they pay now, and get a message saying so."
          : "They go on paying what they pay now, and aren't told of the new price."
      }
      action="Keep their price"
      busy={keep.isPending}
      error={keep.isError ? errorMessage(keep.error) : null}
      onClose={onClose}
      onDone={(reason) =>
        keep.mutate(
          { id: person.id, reason },
          {
            onSuccess: () => {
              toast.success(`${person.name} keeps their price`);
              onClose();
            },
          },
        )
      }
    />
  );
}

function StopDialog({ notice, onClose }: { notice: NoticeDetail; onClose: () => void }) {
  const stop = useOpMutation("notice.stop", { invalidates: READS });
  const price = notice.price && notice.state === "sent";
  return (
    <ReasonDialog
      title={price ? "Call off the new price?" : "Stop this?"}
      description={
        price
          ? "Everyone goes on paying what they pay now. Those you told get a message saying their price stays the same."
          : notice.state === "scheduled"
            ? "It won't be sent."
            : "The rule stays as it is. Nobody is told by itself, so send a new message if they need to know."
      }
      action={price ? "Call it off" : "Stop it"}
      busy={stop.isPending}
      error={stop.isError ? errorMessage(stop.error) : null}
      onClose={onClose}
      onDone={(reason) =>
        stop.mutate(
          { id: notice.id, reason },
          {
            onSuccess: () => {
              toast.success(price ? "The new price is called off" : "Stopped");
              onClose();
            },
          },
        )
      }
    />
  );
}

function ReasonDialog({
  title,
  description,
  action,
  busy,
  error,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  action: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onDone: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-cos="dialog:notice.reason">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onDone(reason.trim());
          }}
        >
          <Field need="required" missing="Say why" className="grid gap-2">
            <FieldLabel htmlFor="notice-reason">Why, for your records</FieldLabel>
            <Textarea
              id="notice-reason"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {action}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
