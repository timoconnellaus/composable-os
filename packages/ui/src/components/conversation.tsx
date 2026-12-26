"use client";

// The conversation (stage 98, ADR 1320 decision 14): every text to and from one person, oldest
// first. Theirs on the left, ours on the right, a quiet line for each new day. Who sent ours is
// told apart by the bubble: one a person wrote is filled, with their name under it; one an
// automation or a campaign sent is outlined, with a mark and its name. Where a text stands is
// shown on the last of ours only; one that did not go is outlined in the destructive colour with
// why. A text still being written can be shown in its place at the end.
//
// It draws what it is given and holds no rule: the host says what was sent, by what and whether it
// went. Days and times arrive as words, written by the caller with the display helpers.
import { cn } from "@composable-os/ui/lib/utils";
import { MegaphoneIcon, ZapIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";

export interface ConversationText {
  id: string;
  from: "us" | "them";
  text: string;
  /** The day it was sent, as words ("Today", "Thu 3 Dec"): a line is drawn when it changes. */
  day: string;
  /** The time, as words ("4:12 pm"). */
  time: string;
  /** Ours: what sent it. A person's is filled; the others are outlined with a mark. */
  sentBy?: { kind: "person" | "automatic" | "campaign"; name: string };
  /** Where it stands, as words ("Delivered"): shown on the last of ours, or when it did not go. */
  state?: string;
  /** It did not go. */
  failed?: boolean;
  /** Why it did not go, as words. */
  why?: string;
  /** Theirs, where several people write: who wrote it. */
  name?: string;
  /** What it answers: drawn over the words. */
  answers?: { name: string; text: string };
  /** A picture sent with it, or in place of words. */
  picture?: ReactNode;
  /** A few words after the time ("3 likes"). */
  note?: string;
  /** A control after the time. */
  action?: ReactNode;
  /** A line in its place: whoever wrote it took it back. */
  instead?: string;
}

export interface MessageBubbleProps extends Omit<ComponentProps<"div">, "children"> {
  from: "us" | "them";
  text: string;
  /** `made`: sent by an automation or a campaign. `draft`: not sent yet. */
  look?: "written" | "made" | "draft" | "failed";
  meta?: ReactNode;
  why?: string;
  answers?: { name: string; text: string };
  picture?: ReactNode;
}

/** One text. Drawn by `Conversation`, so a text is never shown outside its history. */
export function MessageBubble({
  from,
  text,
  look = "written",
  meta,
  why,
  answers,
  picture,
  className,
  ...props
}: MessageBubbleProps) {
  return (
    <div
      data-slot="message-bubble"
      data-from={from}
      data-look={look}
      className={cn(
        "flex max-w-[min(86%,30rem)] flex-col gap-0.5 md:max-w-[min(78%,30rem)]",
        from === "us" ? "items-end self-end" : "items-start self-start",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "border px-3 py-2 text-sm leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]",
          from === "them" && "rounded-2xl rounded-bl-sm border-border bg-card",
          from === "us" && "rounded-2xl rounded-br-sm",
          from === "us" &&
            look === "written" &&
            "border-transparent bg-primary text-primary-foreground",
          from === "us" && look === "made" && "border-foreground/30 bg-card text-foreground",
          from === "us" &&
            look === "draft" &&
            "border-foreground/45 border-dashed bg-transparent text-foreground",
          from === "us" && look === "failed" && "border-destructive bg-card text-foreground",
        )}
      >
        {answers && (
          <div className="mb-1 border-current/40 border-l-2 pl-2 text-xs">
            <span className="block font-medium">{answers.name}</span>
            <span className="line-clamp-2">{answers.text}</span>
          </div>
        )}
        {picture}
        {text}
      </div>
      {meta && (
        <div className="flex items-center gap-1 px-1 text-[0.6875rem] text-muted-foreground [&_svg]:size-[0.6875rem]">
          {meta}
        </div>
      )}
      {why && <div className="px-1 text-right text-destructive text-xs">{why}</div>}
    </div>
  );
}

const Dot = () => <span aria-hidden="true">·</span>;

export interface ConversationProps extends Omit<ComponentProps<"div">, "children"> {
  texts: ConversationText[];
  /** What is said when there are none ("No texts with Hannah yet"). */
  empty: string;
  /** The text being written, as the person would get it: shown in its place at the end. */
  draft?: string;
  /** The words under a draft. */
  draftLabel?: string;
  /** Something above the first text (a button for the earlier ones). */
  before?: ReactNode;
  /** The name a screen reader gives the list. */
  label?: string;
}

export function Conversation({
  texts,
  empty,
  draft,
  draftLabel = "Not sent yet",
  before,
  label = "Conversation",
  className,
  ...props
}: ConversationProps) {
  const end = useRef<HTMLDivElement>(null);
  const count = texts.length;
  const newest = texts.at(-1)?.id;
  // The conversation sits at its newest text: when it opens, when one arrives, as a draft grows.
  useEffect(() => {
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [count, newest, draft]);

  const lastOfOurs = texts.findLast((t) => t.from === "us")?.id;
  let day = "";
  return (
    <div
      data-slot="conversation"
      role="log"
      aria-label={label}
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-muted/55 p-4 [&>:first-child]:mt-auto",
        className,
      )}
      {...props}
    >
      {before}
      {count === 0 && !draft && (
        <div className="mb-auto self-center text-[0.8125rem] text-muted-foreground">{empty}</div>
      )}
      {texts.map((t) => {
        const newDay = t.day !== day;
        day = t.day;
        const ours = t.from === "us";
        const made = ours && t.sentBy !== undefined && t.sentBy.kind !== "person";
        const showState = t.state && (t.failed || t.id === lastOfOurs);
        return (
          <div key={t.id} className="contents">
            {newDay && (
              <div className="self-center pt-1.5 pb-0.5 text-[0.6875rem] text-muted-foreground">
                {t.day}
              </div>
            )}
            {t.instead ? (
              <div className="self-center text-muted-foreground text-xs">{t.instead}</div>
            ) : (
              <MessageBubble
                from={t.from}
                text={t.text}
                answers={t.answers}
                picture={t.picture}
                look={t.failed ? "failed" : made ? "made" : "written"}
                why={t.failed ? t.why : undefined}
                meta={
                  <>
                    {ours && t.sentBy && (
                      <>
                        {t.sentBy.kind === "automatic" && <ZapIcon aria-hidden="true" />}
                        {t.sentBy.kind === "campaign" && <MegaphoneIcon aria-hidden="true" />}
                        <span>{t.sentBy.name}</span>
                        <Dot />
                      </>
                    )}
                    {!ours && t.name && (
                      <>
                        <span>{t.name}</span>
                        <Dot />
                      </>
                    )}
                    <span>{t.time}</span>
                    {t.note && (
                      <>
                        <Dot />
                        <span>{t.note}</span>
                      </>
                    )}
                    {showState && (
                      <>
                        <Dot />
                        <span className={cn(t.failed && "text-destructive")}>{t.state}</span>
                      </>
                    )}
                    {t.action}
                  </>
                }
              />
            )}
          </div>
        );
      })}
      {draft && (
        <MessageBubble from="us" text={draft} look="draft" meta={<span>{draftLabel}</span>} />
      )}
      <div ref={end} aria-hidden="true" />
    </div>
  );
}

export interface ConversationHeadProps extends Omit<ComponentProps<"div">, "children"> {
  name: string;
  /** A line under the name (their number, what they are to the business). */
  detail?: string;
  /** Before the name: a back button on a phone. */
  leading?: ReactNode;
  /** After the name: a call, a link to the person. */
  actions?: ReactNode;
}

/** The top of a conversation: who it is with. */
export function ConversationHead({
  name,
  detail,
  leading,
  actions,
  className,
  ...props
}: ConversationHeadProps) {
  return (
    <div
      data-slot="conversation-head"
      className={cn("flex shrink-0 items-center gap-2.5 border-b px-4 py-2.5", className)}
      {...props}
    >
      {leading}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-sm">{name}</span>
        {detail && <span className="truncate text-muted-foreground text-xs">{detail}</span>}
      </div>
      {actions}
    </div>
  );
}

/** The conversation and the box under it, filling the space it is given. */
export function Chat({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="chat"
      className={cn("flex h-full min-h-0 flex-col bg-background", className)}
      {...props}
    />
  );
}
