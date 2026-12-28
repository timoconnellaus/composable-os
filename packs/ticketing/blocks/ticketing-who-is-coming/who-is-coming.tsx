// Everybody coming to an event, on its page (stage 183): a tick for each as they arrive, who is still
// to sign, one line to everyone going, and calling it off. Drawn in .kim/mockups/gym/events/
// (whos-coming), from the shared parts, as a class's list is. Who may see and do each is the host's.
import { formatClock } from "@composable-os/client";
import type { TicketingHooks } from "@composable-os/pack-ticketing/client";
import { shortMoment } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { type FormEvent, useId, useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

/** As many letters as the host sends (events.ts). */
const MESSAGE_MAX = 300;

type Hooks = Pick<
  TicketingHooks,
  "useWhoIsComing" | "useCheckIn" | "useUndoCheckIn" | "useMessageEveryone" | "useCallOff"
>;
type Answer = NonNullable<ReturnType<Hooks["useWhoIsComing"]>["data"]>;
type Going = Answer["people"][number];

export function WhoIsComing({ ticketing, eventId }: { ticketing: Hooks; eventId: string }) {
  const read = ticketing.useWhoIsComing(eventId);
  const message = ticketing.useMessageEveryone();
  const callOff = ticketing.useCallOff();
  const [asking, setAsking] = useState<"message" | "off" | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  if (read.isPending) return <PageSkeleton inPage shape="list" label={t("staff.who")} />;
  if (read.error || !read.data) return <FieldError>{t("event.notLoaded")}</FieldError>;
  const { event, people, waiting, more } = read.data;
  const onSale = event.status === "on_sale";
  // Which ticket each has, where there is more than one kind.
  const kinds = new Set(people.map((one) => one.ticketType)).size > 1;
  const here = people.filter((one) => one.cameAt !== null).length;
  const done = (words: string) => {
    setAsking(null);
    setSaid(words);
    void read.refetch?.();
  };
  return (
    <section className="grid gap-4" aria-label={t("staff.who")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">
          {people.length ? t("staff.count", { in: here, all: people.length }) : t("staff.empty")}
        </h2>
        {onSale ? (
          <div className="flex flex-wrap gap-2">
            {people.length ? (
              <Button
                variant="outline"
                className="max-md:h-11"
                onClick={() => {
                  setSaid(null);
                  setAsking("message");
                }}
              >
                {t("staff.message")}
              </Button>
            ) : null}
            <Button
              variant="outline"
              className="max-md:h-11"
              onClick={() => {
                setSaid(null);
                setAsking("off");
              }}
            >
              {t("staff.callOff")}
            </Button>
          </div>
        ) : null}
      </div>
      {said ? <p role="status">{said}</p> : null}
      {event.message ? (
        <p className="text-sm text-muted-foreground">
          {t("staff.lastTold", {
            when: shortMoment(event.messageAt, event.timeZone),
            message: event.message,
          })}
        </p>
      ) : null}
      {waiting ? <p className="text-sm">{t("staff.waiting", { count: waiting })}</p> : null}
      {people.length ? (
        <ul className="divide-y rounded-md border">
          {people.map((one) => (
            <Arrives
              key={one.ticketId}
              ticketing={ticketing}
              one={one}
              ticketType={kinds ? one.ticketType : null}
              zone={event.timeZone}
              onChanged={() => void read.refetch?.()}
            />
          ))}
        </ul>
      ) : null}
      {more ? (
        <p className="text-sm text-muted-foreground">{t("staff.more", { count: people.length })}</p>
      ) : null}
      {asking === "message" ? (
        <Words
          title={t("staff.message")}
          line={t("staff.messageLine")}
          label={t("staff.messageWhat")}
          missing={t("staff.messageMissing")}
          action={t("staff.messageSend")}
          cancel="Cancel"
          busy={message.isPending}
          onClose={() => setAsking(null)}
          onSend={async (words) => {
            await message.mutateAsync({ eventId, message: words });
            done(t("staff.messageSent"));
          }}
        />
      ) : null}
      {asking === "off" ? (
        <Words
          title={t("staff.callOffTitle", { name: event.name ?? "" })}
          line={t("staff.callOffLine")}
          label={t("staff.why")}
          missing={t("staff.whyMissing")}
          action={t("staff.callOff")}
          cancel={t("staff.keepOn")}
          destructive
          busy={callOff.isPending}
          onClose={() => setAsking(null)}
          onSend={async (reason) => {
            await callOff.mutateAsync({ eventId, reason });
            done(t("staff.calledOff"));
          }}
        />
      ) : null}
    </section>
  );
}

/** One person, ticked in as they arrive; ticking again takes it back. */
function Arrives({
  ticketing,
  one,
  ticketType,
  zone,
  onChanged,
}: {
  ticketing: Pick<Hooks, "useCheckIn" | "useUndoCheckIn">;
  one: Going;
  ticketType: string | null;
  zone: string | null;
  onChanged: () => void;
}) {
  const id = useId();
  const come = ticketing.useCheckIn();
  const undo = ticketing.useUndoCheckIn();
  // What was just pressed, until the list is read again: a tick never waits for the network.
  const [pressed, setPressed] = useState<{ on: boolean; over: string | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const now = pressed && pressed.over === one.cameAt ? pressed.on : one.cameAt !== null;

  async function tick(on: boolean) {
    setProblem(null);
    setPressed({ on, over: one.cameAt });
    try {
      const answer = on
        ? await come.mutateAsync({ ticketId: one.ticketId })
        : await undo.mutateAsync({ ticketId: one.ticketId });
      const refused = "accepted" in answer ? !answer.accepted : !answer.undone;
      if (refused) {
        setPressed(null);
        setProblem(answer.message);
      } else if ("balanceOwing" in answer && answer.balanceOwing) setProblem(answer.message);
    } catch {
      setPressed(null);
      setProblem(t("staff.noAnswer"));
    }
    onChanged();
  }

  return (
    <li className="px-3 py-1">
      <Field orientation="horizontal" className="min-h-11">
        <Checkbox
          id={id}
          size="touch"
          checked={now}
          disabled={come.isPending || undo.isPending}
          onCheckedChange={(on) => void tick(on === true)}
        />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <FieldLabel htmlFor={id}>{one.name}</FieldLabel>
          <FieldDescription>
            {[
              ticketType,
              one.cameAt ? t("staff.cameAt", { time: formatClock(one.cameAt, zone) }) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </FieldDescription>
        </div>
        {one.toSign ? <Badge variant="warning">{t("staff.toSign")}</Badge> : null}
      </Field>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </li>
  );
}

/** One line of words to people going, asked for before it goes. */
function Words({
  title,
  line,
  label,
  missing,
  action,
  cancel,
  destructive = false,
  busy,
  onSend,
  onClose,
}: {
  title: string;
  line: string;
  label: string;
  missing: string;
  action: string;
  cancel: string;
  destructive?: boolean;
  busy: boolean;
  onSend: (words: string) => Promise<void>;
  onClose: () => void;
}) {
  const id = useId();
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{line}</DialogDescription>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!words.trim() || busy) return;
            setProblem(null);
            onSend(words.trim()).catch((error: unknown) => {
              const { code, message } = (error ?? {}) as { code?: string; message?: string };
              setProblem(code && message ? message : t("staff.noAnswer"));
            });
          }}
        >
          <Field need="required" missing={missing} className="gap-1">
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <Textarea
              id={id}
              maxLength={MESSAGE_MAX}
              value={words}
              onChange={(e) => setWords(e.target.value)}
            />
          </Field>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="max-md:h-11"
              disabled={busy}
              onClick={onClose}
            >
              {cancel}
            </Button>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
              className="max-md:h-11"
              disabled={busy}
            >
              {action}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
