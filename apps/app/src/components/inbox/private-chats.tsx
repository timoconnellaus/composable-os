// Private chats between a person and whoever looks after them (stage 159, ADRs 2193 and 2194), on
// the person's own page: the reader's own chat with them, and for an admin the others', shut until
// opened for a reason both people are told. What people reported from one is at the top of the
// Inbox. The host decides all of it: who may have a chat with whom, and how long one stays open.
import { chatKey, formatClock, formatDay } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import {
  Chat,
  Conversation,
  type ConversationText,
} from "@composable-os/ui/components/conversation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldLabel, Form } from "@composable-os/ui/components/field";
import { MessageWriter } from "@composable-os/ui/components/message-writer";
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { Link, useRouteContext } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { formatDateTime } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

/** `own`: chats of their own with people they look after. `opens`: may open somebody else's. */
export function usePrivateChatAccess(): { own: boolean; opens: boolean } {
  const { navPermissions, packRole } = useRouteContext({ from: "/_app" });
  return {
    // A role's account is told of no core permission; the host answers for it.
    own: Boolean(packRole) || navPermissions.includes("chat:private"),
    opens: navPermissions.includes("chat:open"),
  };
}

const dayOf = (at: string) => formatDay(at, { weekday: "short", year: false });

function Part({ title, line, children }: { title: string; line?: string; children: ReactNode }) {
  return (
    <section className="grid gap-2" aria-label={title}>
      <h2 className="font-medium text-muted-foreground text-sm">{title}</h2>
      {line ? <p className="text-muted-foreground text-sm">{line}</p> : null}
      {children}
    </section>
  );
}

export function PersonPrivateChats({ personId, name }: { personId: string; name: string }) {
  const { own, opens } = usePrivateChatAccess();
  return (
    <>
      {own ? <OwnChat personId={personId} name={name} /> : null}
      {opens ? <OthersChats personId={personId} /> : null}
    </>
  );
}

function OwnChat({ personId, name }: { personId: string; name: string }) {
  const list = useOp("chat.list", { personId }, { refetchInterval: 20_000 });
  const mine = list.data?.chats[0];
  const chatId = mine?.chatId ?? null;
  const chat = useOp(
    "chat.get",
    { chatId: chatId ?? "" },
    { enabled: chatId !== null, refetchInterval: 5_000 },
  );
  const send = useOpMutation("chat.send");
  const { mutate: markRead } = useOpMutation("chat.markRead");
  const [words, setWords] = useState("");
  // The host keeps a message once by this: pressed twice, or sent again after a failure.
  const key = useRef(chatKey());
  const messages = [...(chat.data?.messages ?? [])].reverse();
  const newest = messages.findLast((one) => !one.yours)?.id;
  useEffect(() => {
    if (chatId && newest) markRead({ chatId });
  }, [chatId, newest, markRead]);
  // Nobody they look after, or someone who can't have a chat.
  if (!mine) return null;
  const first = name.trim().split(/\s+/)[0] || name;

  async function go() {
    try {
      await send.mutateAsync({ to: personId, key: key.current, words: words.trim() });
      key.current = chatKey();
      setWords("");
      void list.refetch();
      void chat.refetch();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Part
      title="Private chat"
      line={`Between you and ${first}. An admin can open it for a reason, and you're both told.`}
    >
      <Chat className="h-96 overflow-hidden rounded-md border">
        {chatId && chat.isPending ? (
          <div className="flex-1 px-4">
            <PageSkeleton inPage shape="list" label="your private chat" />
          </div>
        ) : (
          <Conversation
            label={`Private chat with ${name}`}
            empty={`Nothing said yet. ${first} reads it in the app.`}
            texts={messages.map(
              (one): ConversationText => ({
                id: one.id,
                from: one.yours ? "us" : "them",
                text: one.words,
                day: dayOf(one.at),
                time: formatClock(one.at),
              }),
            )}
          />
        )}
        <MessageWriter
          value={words}
          onValueChange={(next) => {
            // Other words are another message.
            if (send.isError) {
              key.current = chatKey();
              send.reset();
            }
            setWords(next);
          }}
          label={`Message to ${first}`}
          placeholder={`Message ${first}`}
          onSend={() => void go()}
          sending={send.isPending}
          {...(chat.data && !chat.data.canWrite
            ? { blocked: { words: "This chat is closed. You can still read it." } }
            : {})}
        />
      </Chat>
    </Part>
  );
}

type Between = { chatId: string; with: string; lastAt: string | null; openUntil: string | null };

function OthersChats({ personId }: { personId: string }) {
  const between = useOp("chat.between", { personId });
  const [asking, setAsking] = useState<Between | null>(null);
  const others = (between.data?.chats ?? []).filter((one) => !one.yours);
  if (!others.length) return null;
  return (
    <Part title="Private chats with your team">
      <ul className="divide-y rounded-md border">
        {others.map((one) => (
          <li key={one.chatId} className="grid gap-3 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">
                {one.with}
                {one.lastAt ? (
                  <span className="text-muted-foreground"> · last message {dayOf(one.lastAt)}</span>
                ) : null}
              </span>
              {one.openUntil ? null : (
                <Button variant="outline" size="touch" onClick={() => setAsking(one)}>
                  Open to read
                </Button>
              )}
            </div>
            {one.openUntil ? <Opened chat={one} /> : null}
          </li>
        ))}
      </ul>
      {asking ? <WhyOpen chat={asking} onClose={() => setAsking(null)} /> : null}
    </Part>
  );
}

function WhyOpen({ chat, onClose }: { chat: Between; onClose: () => void }) {
  const open = useOpMutation("chat.open");
  const [reason, setReason] = useState("");
  async function go(event: FormEvent) {
    event.preventDefault();
    try {
      await open.mutateAsync({ chatId: chat.chatId, reason: reason.trim() });
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Open this private chat?</DialogTitle>
          <DialogDescription>
            Both people are told that you opened it, and why. You can read it for 24 hours.
          </DialogDescription>
        </DialogHeader>
        <Form onSubmit={go} className="grid gap-4">
          <Field need="required" missing="Say why, in a few words">
            <FieldLabel htmlFor="why-open">Why are you opening it?</FieldLabel>
            <Textarea
              id="why-open"
              rows={3}
              minLength={10}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="touch" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="touch" disabled={open.isPending}>
              Open and tell them
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function Opened({ chat }: { chat: Between }) {
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const cursor = cursors.at(-1);
  const page = useOp("chat.readOpened", { chatId: chat.chatId, ...(cursor ? { cursor } : {}) });
  const end = useOpMutation("chat.endOpening");
  const next = page.data?.nextCursor;
  return (
    <div className="grid gap-2">
      {page.isPending ? (
        <PageSkeleton inPage shape="list" label={`Private chat with ${chat.with}`} />
      ) : (
        <Conversation
          className="max-h-96 rounded-md border"
          label={`Private chat with ${chat.with}`}
          empty="Nothing said yet"
          texts={[...(page.data?.messages ?? [])].reverse().map(
            (one): ConversationText => ({
              id: one.id,
              from: one.name === chat.with ? "us" : "them",
              text: one.words,
              day: dayOf(one.at),
              time: formatClock(one.at),
              name: one.name,
              sentBy: { kind: "person", name: one.name },
            }),
          )}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {next ? (
          <Button
            variant="outline"
            size="touch"
            onClick={() => setCursors((all) => [...all, next])}
          >
            Earlier messages
          </Button>
        ) : null}
        {cursors.length ? (
          <Button
            variant="outline"
            size="touch"
            onClick={() => setCursors((all) => all.slice(0, -1))}
          >
            Later messages
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="touch"
          disabled={end.isPending}
          onClick={() =>
            end.mutate(
              { chatId: chat.chatId },
              { onError: (error) => toast.error(errorMessage(error)) },
            )
          }
        >
          Close it
        </Button>
        {chat.openUntil ? (
          <span className="text-muted-foreground text-xs">
            Open to you until {formatDateTime(chat.openUntil)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** What was reported from a private chat: the words the reporter chose to send, and no more. */
export function ChatReports() {
  const { opens } = usePrivateChatAccess();
  const reports = useOp("chat.reports", {}, { enabled: opens });
  const answer = useOpMutation("chat.answerReport");
  if (!reports.data?.reports.length) return null;
  return (
    <div className="mb-4 grid gap-3">
      {reports.data.reports.map((report) => (
        <Card key={report.id}>
          <CardHeader>
            <CardTitle className="text-base">
              {report.by === "person" ? report.person : report.staff} reported a private message
            </CardTitle>
            <p className="text-muted-foreground text-sm">
              From the chat between {report.person} and {report.staff}, {formatDateTime(report.at)}.
              {report.note ? ` They wrote: "${report.note}"` : ""}
            </p>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ul className="grid gap-2 rounded-md border p-3 text-sm">
              {report.messages.map((one) => (
                <li
                  key={`${one.at}-${one.words}`}
                  className={one.reported ? "font-medium" : undefined}
                >
                  <span className="block text-muted-foreground text-xs">
                    {one.from}, {formatDateTime(one.at)}
                    {one.reported ? " (reported)" : ""}
                  </span>
                  <span className="whitespace-pre-wrap break-words">{one.words}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                size="touch"
                disabled={answer.isPending}
                onClick={() =>
                  answer.mutate(
                    { reportId: report.id },
                    { onError: (error) => toast.error(errorMessage(error)) },
                  )
                }
              >
                Done
              </Button>
              <Button asChild size="touch" variant="outline">
                <Link to="/people/$id" params={{ id: report.personId }}>
                  Open {report.person}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
