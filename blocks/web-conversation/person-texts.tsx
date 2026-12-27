// A person's texts (stage 98, ADR 1320), for the web: every text to and from one person, with the
// box to write the next one under them. A pack's screen places it with the person, the words to
// start from and what the screen offers next above the box; it reads the history and sends, and
// the pack never calls the text gatekeeper.
//
// It holds no rule. Whether the person can be texted, quiet hours, the limits and the count are
// the host's (`text.thread` says before a word is typed; `text.send` decides again in full), and
// a refusal is shown here in the host's terms.
import {
  fillTextDetails,
  formatClock,
  measureText,
  TEXTS_MOST,
  type TextAbout,
  type TextMessage,
  type TextRefusal,
  type TextsHooks,
  textDayWords,
  textRefusalOf,
  textRefusalWords,
  textSentBy,
  textStateWords,
  withoutOddCharacters,
} from "@composable-os/client";
import { PhoneIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Chat,
  Conversation,
  ConversationHead,
  type ConversationText,
} from "../ui-conversation/conversation.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { MessageWriter } from "../ui-message-writer/message-writer.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

type Hooks = Pick<TextsHooks, "useThread" | "useSendText"> &
  Partial<Pick<TextsHooks, "useSavedTexts" | "useSaveText" | "useTextBlanks">>;

/** A text as the conversation draws it, its day and time in the business's words. */
export function conversationText(message: TextMessage): ConversationText {
  const failed = message.status === "failed";
  return {
    id: message.id,
    from: message.direction === "in" ? "them" : "us",
    text: message.body,
    day: textDayWords(message.occurredAt),
    time: formatClock(message.occurredAt),
    sentBy: textSentBy(message),
    state:
      message.status === "scheduled" && message.sendAfter
        ? `Goes at ${formatClock(message.sendAfter)}`
        : textStateWords(message),
    failed,
    why: failed && message.error ? `It did not go: ${message.error}.` : undefined,
  };
}

/** A person's initials, for the circle beside their name. */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** A saved message's name when one is kept from the box: its first words. */
const nameOf = (words: string) => words.trim().split(/\s+/).slice(0, 4).join(" ").slice(0, 120);

export function PersonTexts({
  texts,
  personId,
  about,
  start,
  above,
  detail,
  leading,
  actions,
  blockedAction,
  onEditSaved,
  head = true,
  shows,
  className,
}: {
  texts: Hooks;
  personId: string;
  /**
   * The record the texts are about, where the screen has one (a visit, a job): the blanks its
   * pack declares are offered with the details, and the host fills them when it sends.
   */
  about?: TextAbout;
  /** The words the box starts with, where the screen knows what is being said. */
  start?: string;
  /** Above the box: what the screen offers next ("Book the visit"). */
  above?: ReactNode;
  /** Under the person's name, after their number: what they are to the business. */
  detail?: string;
  /** Before the name: a back button on a phone. */
  leading?: ReactNode;
  /** After the name: a call, a link to the person. */
  actions?: ReactNode;
  /** Beside the line that says the person cannot be texted: what fixes it. */
  blockedAction?: ReactNode;
  /** Opens the page saved messages are edited on. */
  onEditSaved?: () => void;
  head?: boolean;
  /**
   * A text written elsewhere (one for many people), shown in its place at the end as this person
   * would get it. There is no box: the page that wrote it sends it.
   */
  shows?: string;
  className?: string;
}) {
  const thread = texts.useThread(personId);
  const send = texts.useSendText();
  const blanks = texts.useTextBlanks?.(personId, about ?? null);
  const saved = texts.useSavedTexts?.();
  const save = texts.useSaveText?.();
  const [draft, setDraft] = useState(start ?? "");
  const [refused, setRefused] = useState<TextRefusal | null>(null);
  const [failed, setFailed] = useState(false);
  const [kept, setKept] = useState(false);

  // Another person, or other words to start from: the box starts again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the person is what starts it again.
  useEffect(() => {
    setDraft(start ?? "");
    setRefused(null);
    setFailed(false);
    setKept(false);
  }, [personId, start]);

  const items = thread.data?.items;
  const shown = useMemo(() => (items ?? []).map(conversationText), [items]);

  if (thread.isPending) return <PageSkeleton inPage shape="list" label="the texts" />;
  if (thread.error || !thread.data) {
    return <FieldError>These texts could not be loaded. Try again soon.</FieldError>;
  }
  const { person, writer } = thread.data;
  const first = person.firstName?.trim() || person.name.trim().split(/\s+/)[0] || person.name;
  // The record's blanks after the host's own details, under their own heading.
  const details = [...(writer?.details ?? []), ...((about && blanks?.data?.items) || [])];
  const filled = fillTextDetails(draft, details).trim();
  const count = measureText(filled);
  // In quiet hours a text waits for their end, unless the person texted in the last hour.
  const waits = writer?.quietUntil && !writer.mayAnswerNow ? writer.quietUntil : null;

  async function onSend() {
    setRefused(null);
    setFailed(false);
    try {
      await send.mutateAsync({
        personId,
        words: draft,
        when: waits ? "after_quiet_hours" : "now",
        ...(about ? { about } : {}),
      });
      setDraft("");
      setKept(false);
      await thread.refetch?.();
    } catch (error) {
      const refusal = textRefusalOf(error);
      if (refusal) setRefused(refusal);
      else setFailed(true);
      await thread.refetch?.();
    }
  }

  async function onSaveThis() {
    if (!save) return;
    try {
      await save.mutateAsync({ name: nameOf(draft), words: draft.trim() });
      setKept(true);
      await saved?.refetch?.();
    } catch {
      setFailed(true);
    }
  }

  return (
    <Chat className={className} data-cos="block:texts.person">
      {head && (
        <ConversationHead
          name={person.name}
          detail={[person.number, detail].filter(Boolean).join(" · ") || undefined}
          leading={
            <>
              {leading}
              <Avatar className="size-8">
                <AvatarFallback className="text-xs">{initialsOf(person.name)}</AvatarFallback>
              </Avatar>
            </>
          }
          actions={
            <>
              {person.number && (
                <Button asChild variant="ghost" size="icon-sm">
                  <a
                    href={`tel:${person.number.replace(/[^\d+]/g, "")}`}
                    aria-label={`Call ${first}`}
                    title={`Call ${first}`}
                  >
                    <PhoneIcon />
                  </a>
                </Button>
              )}
              {actions}
            </>
          }
        />
      )}
      <Conversation
        texts={shown}
        empty={`No texts with ${first} yet`}
        label={`Texts with ${person.name}`}
        // The text is shown in its place only when what arrives differs from what was typed.
        draft={
          shows !== undefined
            ? shows || undefined
            : writer?.canText && filled && filled !== draft.trim()
              ? filled
              : undefined
        }
      />
      {writer && shows === undefined && (
        <MessageWriter
          value={draft}
          onValueChange={(value) => {
            setDraft(value);
            setKept(false);
          }}
          label={`Text to ${person.name}`}
          placeholder={`Text ${first}`}
          onSend={() => void onSend()}
          sending={send.isPending}
          count={count}
          most={TEXTS_MOST}
          onTakeOut={() => setDraft(withoutOddCharacters(draft))}
          details={details}
          saved={saved ? (saved.data?.items ?? []) : undefined}
          onSaveThis={save ? () => void onSaveThis() : undefined}
          onEditSaved={onEditSaved}
          blocked={
            writer.canText
              ? undefined
              : {
                  words: writer.refusal
                    ? textRefusalWords(writer.refusal, first)
                    : `${first} cannot be texted.`,
                  action: blockedAction,
                }
          }
          words={waits ? { send: `Send at ${formatClock(waits)}` } : undefined}
          above={
            <>
              {above}
              {refused && <FieldError>{textRefusalWords(refused, first)}</FieldError>}
              {failed && <FieldError>That did not go. Try again.</FieldError>}
              {kept && (
                <p role="status" className="text-muted-foreground text-xs">
                  Message saved
                </p>
              )}
            </>
          }
        />
      )}
    </Chat>
  );
}
