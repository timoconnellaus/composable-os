"use client";

// The message writer (stage 98, ADR 1320 decision 14): the one box a text is written in, for every
// product. Three tools (emoji, a detail, saved messages), a count and Send. A detail reads
// `{first name}` on a tint. No bold, italics or headings: a text cannot show them.
//
// The count is quiet: "86 / 160" while it fits one text, "212 characters · 2 texts" past it. An
// emoji is spoken of only when it is the reason for a second text, with "Take it out". Past the
// most a text may be, Send is off and one line says so. When the person cannot be texted, one
// line replaces the box and nobody types past it.
//
// It holds no rule: the caller gives it the count (the host's own counting, the typed client's
// `measureText`) and the host decides every send again.
import { Button } from "@composable-os/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import {
  BookmarkIcon,
  BracesIcon,
  LockIcon,
  PlusIcon,
  SettingsIcon,
  SmileIcon,
} from "lucide-react";
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";

/** The emoji a business uses. A phone's own keyboard has the rest. */
export const WRITER_EMOJI = [
  "👍",
  "🙏",
  "😊",
  "😀",
  "😂",
  "🎉",
  "💪",
  "🔥",
  "❤️",
  "👏",
  "🙌",
  "👋",
  "✅",
  "⭐",
  "📅",
  "⏰",
  "📍",
  "📞",
  "🏋️",
  "🧘",
  "🥊",
  "🏃",
  "🔧",
  "🚐",
  "🏠",
  "💧",
  "⚡",
  "🔑",
  "☀️",
  "🌧️",
  "🎁",
  "🤝",
] as const;

/** What a text costs to send: the caller's count of the words as the person would get them. */
export interface WriterCount {
  /** Characters counted. */
  units: number;
  /** How many one text holds: 160, or 70 with a character plain SMS cannot hold. */
  perText: number;
  texts: number;
  /** The characters that make it hold 70 (an emoji), each once. */
  odd: string[];
  /** How many texts it would be without them. */
  leanTexts: number;
}

export interface WriterDetail {
  /** What is put in the box, between braces: `first name`. */
  key: string;
  /** This person's own value, shown beside it. */
  value?: string | null;
  /** The heading it is listed under ("The person"). */
  group?: string;
}

export interface WriterSaved {
  id: string;
  name: string;
  words: string;
}

export interface MessageWriterWords {
  send: string;
  emoji: string;
  detail: string;
  saved: string;
  saveThis: string;
  editSaved: string;
  noSaved: string;
  characters: string;
  texts: string;
  each: string;
  takeItOut: string;
  takeThemOut: string;
  costs: (texts: number, odd: string, lean: number, each: boolean) => string;
  tooLong: (texts: number, most: number) => string;
}

const WORDS: MessageWriterWords = {
  send: "Send",
  emoji: "Emoji",
  detail: "Add a detail",
  saved: "Saved messages",
  saveThis: "Save this message",
  editSaved: "Edit saved messages",
  noSaved: "No saved messages yet",
  characters: "characters",
  texts: "texts",
  each: "each",
  takeItOut: "Take it out",
  takeThemOut: "Take them out",
  costs: (texts, odd, lean, each) =>
    `${texts} texts${each ? " each" : ""}. Without ${odd} it fits in ${lean}.`,
  tooLong: (texts, most) => `This is ${texts} texts long. The most is ${most}.`,
};

export interface MessageWriterProps extends Omit<ComponentProps<"div">, "children" | "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
  /** The name a screen reader gives the box ("Text to Aroha Ngata"). */
  label: string;
  placeholder?: string;
  /** Sends what is written. Without it there is no Send button: the page sends. */
  onSend?: () => void;
  sending?: boolean;
  disabled?: boolean;
  /** The count of the words as the person would get them. Without it nothing is counted (email). */
  count?: WriterCount;
  /** The most texts one message may be. */
  most?: number;
  /** Written once for many people: the count says "each". */
  many?: boolean;
  /** Takes the characters that cost a second text out of what is written. */
  onTakeOut?: () => void;
  details?: WriterDetail[];
  saved?: WriterSaved[];
  /** Keeps what is written as a saved message. */
  onSaveThis?: () => void;
  /** Opens the page saved messages are edited on. */
  onEditSaved?: () => void;
  /** False leaves the emoji tool off (a phone's keyboard has them). */
  emoji?: boolean;
  /** One line in place of the box, when the person cannot be texted, and what fixes it. */
  blocked?: { words: string; action?: ReactNode };
  /** Above the box: what the screen offers next ("Book the visit"). */
  above?: ReactNode;
  /** The box alone, on a page: no line above it and room for a few lines. */
  alone?: boolean;
  words?: Partial<MessageWriterWords>;
  /** The id of the text field, for a label on the page. */
  fieldId?: string;
}

const DETAIL = /\{([^{}]+)\}/g;
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** What is written, with each known detail on a tint, drawn behind the words. */
function Marked({ value, known }: { value: string; known: Set<string> }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const match of value.matchAll(DETAIL)) {
    const start = match.index ?? 0;
    if (!known.has((match[1] ?? "").trim())) continue;
    if (start > at) parts.push(value.slice(at, start));
    parts.push(
      <mark
        key={start}
        className="rounded bg-primary/40 text-transparent shadow-[0_0_0_1px] shadow-primary/40"
      >
        {match[0]}
      </mark>,
    );
    at = start + match[0].length;
  }
  parts.push(value.slice(at));
  return <>{parts}</>;
}

const TOOL =
  "size-11 text-muted-foreground hover:text-foreground md:size-8 [&_svg]:size-[1.125rem]";
const OPTION =
  "flex w-full items-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50";

export function MessageWriter({
  value,
  onValueChange,
  label,
  placeholder,
  onSend,
  sending = false,
  disabled = false,
  count,
  most = 2,
  many = false,
  onTakeOut,
  details = [],
  saved,
  onSaveThis,
  onEditSaved,
  emoji = true,
  blocked,
  above,
  alone = false,
  words: given,
  fieldId,
  className,
  ...props
}: MessageWriterProps) {
  const words = { ...WORDS, ...given };
  const ownId = useId();
  const id = fieldId ?? ownId;
  const field = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const [open, setOpen] = useState<"emoji" | "detail" | "saved" | null>(null);

  if (blocked) {
    return (
      <div
        data-slot="message-writer"
        data-blocked="true"
        className={cn(
          "flex shrink-0 items-center gap-2 border-t px-4 py-3.5 text-[0.8125rem] text-muted-foreground",
          className,
        )}
        {...props}
      >
        <LockIcon className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="flex-1">{blocked.words}</span>
        {blocked.action}
      </div>
    );
  }

  const keep = () => {
    caret.current = field.current?.selectionStart ?? null;
  };
  /** Puts words in where the caret was, and gives the box its place back. */
  const put = (text: string) => {
    const at = Math.min(caret.current ?? value.length, value.length);
    onValueChange(value.slice(0, at) + text + value.slice(at));
    caret.current = at + text.length;
    setOpen(null);
    requestAnimationFrame(() => {
      field.current?.focus();
      const end = caret.current ?? 0;
      field.current?.setSelectionRange(end, end);
    });
  };
  const start = (text: string) => {
    onValueChange(text);
    caret.current = text.length;
    setOpen(null);
    requestAnimationFrame(() => field.current?.focus());
  };

  const written = value.trim().length > 0;
  const long = count !== undefined && count.texts > most;
  const costly = count !== undefined && count.odd.length > 0 && count.leanTexts < count.texts;
  const tally =
    !written || !count
      ? ""
      : count.texts <= 1
        ? `${count.units} / ${count.perText}`
        : `${count.units} ${words.characters} · ${count.texts} ${words.texts}${many ? ` ${words.each}` : ""}`;
  const canSend = written && !disabled && !sending && !long;
  const known = new Set(details.map((d) => d.key));
  const groups = [...new Set(details.map((d) => d.group ?? ""))];

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends from a keyboard that has a modifier; Enter alone is a new line, as on a phone.
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && onSend && canSend) {
      event.preventDefault();
      onSend();
    }
  };

  const tool = (
    name: "emoji" | "detail" | "saved",
    icon: ReactNode,
    title: string,
    body: ReactNode,
    wide: string,
  ) => (
    <Popover open={open === name} onOpenChange={(on) => setOpen(on ? name : null)}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={TOOL}
          aria-label={title}
          title={title}
          onPointerDown={keep}
        >
          {icon}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className={cn("p-1.5", wide)} aria-label={title}>
        {body}
      </PopoverContent>
    </Popover>
  );

  return (
    <div
      data-slot="message-writer"
      className={cn(
        "flex shrink-0 flex-col gap-1.5 bg-background",
        !alone && "border-t px-4 py-3",
        className,
      )}
      {...props}
    >
      {above}
      <div className="rounded-md border border-input bg-card focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/35">
        <div
          className={cn(
            "grid [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:m-0 [&>*]:box-border [&>*]:border-0 [&>*]:px-3 [&>*]:pt-2.5 [&>*]:pb-1 [&>*]:text-sm [&>*]:leading-5 [&>*]:whitespace-pre-wrap [&>*]:[overflow-wrap:anywhere]",
            alone ? "[&>*]:min-h-26" : "[&>*]:min-h-11 md:[&>*]:min-h-9",
          )}
        >
          <div className="pointer-events-none text-transparent" aria-hidden="true">
            <Marked value={value} known={known} />
            {"\u200b"}
          </div>
          <textarea
            ref={field}
            id={id}
            rows={1}
            value={value}
            aria-label={label}
            placeholder={placeholder}
            disabled={disabled}
            onChange={(event) => onValueChange(event.target.value)}
            onKeyDown={onKeyDown}
            onKeyUp={keep}
            onClick={keep}
            onBlur={keep}
            className="h-full resize-none overflow-hidden bg-transparent font-[inherit] text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
        <div className="flex items-center gap-0.5 px-1.5 pt-1 pb-1.5">
          {emoji &&
            tool(
              "emoji",
              <SmileIcon />,
              words.emoji,
              <div className="grid grid-cols-8 gap-0.5">
                {WRITER_EMOJI.map((e) => (
                  <Button
                    key={e}
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-lg md:size-8"
                    aria-label={e}
                    onClick={() => put(e)}
                  >
                    {e}
                  </Button>
                ))}
              </div>,
              "w-max max-w-[calc(100vw-2rem)]",
            )}
          {details.length > 0 &&
            tool(
              "detail",
              <BracesIcon />,
              words.detail,
              <div className="max-h-76 overflow-y-auto">
                {groups.map((group) => (
                  <div key={group}>
                    {group && (
                      <div className="px-2 pt-1.5 pb-0.5 text-[0.6875rem] text-muted-foreground">
                        {group}
                      </div>
                    )}
                    {details
                      .filter((d) => (d.group ?? "") === group)
                      .map((d) => (
                        <Button
                          key={d.key}
                          type="button"
                          variant="ghost"
                          className={cn(OPTION, "h-auto justify-between font-normal")}
                          onClick={() => put(`{${d.key}}`)}
                        >
                          <span>{capital(d.key)}</span>
                          {d.value && (
                            <span className="max-w-44 truncate text-muted-foreground">
                              {d.value}
                            </span>
                          )}
                        </Button>
                      ))}
                  </div>
                ))}
              </div>,
              "w-72",
            )}
          {saved !== undefined &&
            tool(
              "saved",
              <BookmarkIcon />,
              words.saved,
              <>
                <div className="max-h-60 overflow-y-auto">
                  {saved.length === 0 && (
                    <div className="px-2 py-1.5 text-muted-foreground text-sm">{words.noSaved}</div>
                  )}
                  {saved.map((s) => (
                    <Button
                      key={s.id}
                      type="button"
                      variant="ghost"
                      className={cn(OPTION, "h-auto flex-col gap-px font-normal whitespace-normal")}
                      onClick={() => start(s.words)}
                    >
                      <span className="font-medium">{s.name}</span>
                      <span className="line-clamp-2 text-muted-foreground text-xs">{s.words}</span>
                    </Button>
                  ))}
                </div>
                {(onSaveThis || onEditSaved) && <div className="-mx-1.5 my-1 h-px bg-border" />}
                {onSaveThis && (
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn(OPTION, "h-auto items-center justify-start font-normal")}
                    disabled={!written}
                    onClick={() => {
                      setOpen(null);
                      onSaveThis();
                    }}
                  >
                    <PlusIcon aria-hidden="true" />
                    {words.saveThis}
                  </Button>
                )}
                {onEditSaved && (
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn(OPTION, "h-auto items-center justify-start font-normal")}
                    onClick={() => {
                      setOpen(null);
                      onEditSaved();
                    }}
                  >
                    <SettingsIcon aria-hidden="true" />
                    {words.editSaved}
                  </Button>
                )}
              </>,
              "w-84 max-w-[calc(100vw-2rem)]",
            )}
          <span
            data-slot="message-count"
            className={cn(
              "ml-auto px-2.5 text-xs whitespace-nowrap tabular-nums",
              count && count.texts > 1 ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {tally}
          </span>
          {onSend && (
            <Button type="button" size="sm" disabled={!canSend} onClick={onSend}>
              {words.send}
            </Button>
          )}
        </div>
      </div>
      {long && count ? (
        <p role="status" className="text-right text-destructive text-xs">
          {words.tooLong(count.texts, most)}
        </p>
      ) : costly && count ? (
        <p
          role="status"
          className="flex flex-wrap items-center justify-end gap-2 text-muted-foreground text-xs"
        >
          <span>
            {words.costs(count.texts, count.odd.slice(0, 3).join(" "), count.leanTexts, many)}
          </span>
          {onTakeOut && (
            <Button type="button" variant="link" size="inline" onClick={onTakeOut}>
              {count.odd.length > 1 ? words.takeThemOut : words.takeItOut}
            </Button>
          )}
        </p>
      ) : null}
    </div>
  );
}
