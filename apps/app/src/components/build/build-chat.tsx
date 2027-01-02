// The builder's chat (stage 87, ADR 1090, Part B): the business's one chat, each message with who
// wrote it, the builder's replies with a plain checklist under each (the changes its turn recorded,
// and whether each is still in the draft), and the message box. No code and no tool calls are
// shown: the checklist is what the builder did. What the person pointed at in the preview (step 6)
// is a chip over the message box, removable, sent with the next message; each sent message shows
// what it was about.
import { formatClock } from "@composable-os/client";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Textarea } from "@composable-os/ui/components/textarea";
import { cn } from "@composable-os/ui/lib/utils";
import {
  CheckIcon,
  CircleAlertIcon,
  LoaderCircleIcon,
  MapPinIcon,
  SendIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Markdown } from "#/components/markdown";
import type { Pointed } from "#/lib/point";
import type { BuildChatItem, BuildChatState, ChecklistLine } from "#/server/build/chat";
import type { LiveTurn } from "./use-build-chat.ts";

/** What became of a change since its turn recorded it. */
export type ChangeStateOf = (id: string) => "draft" | "failed" | "gone";

function Checklist({ lines, stateOf }: { lines: ChecklistLine[]; stateOf: ChangeStateOf }) {
  return (
    <ul className="mt-2 divide-y rounded-lg border text-sm" data-testid="build-checklist">
      {lines.map((line) => {
        const state = stateOf(line.change);
        return (
          <li key={line.change} className="flex items-start gap-2 px-3 py-2" data-state={state}>
            {state === "failed" ? (
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden />
            )}
            <span className={cn("flex-1", state === "gone" && "text-muted-foreground")}>
              {line.words}
            </span>
            <Badge variant="outline" className="shrink-0">
              {state === "gone"
                ? "Not in the draft"
                : state === "failed"
                  ? "Needs fixing"
                  : line.label}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

/** What a message is about, pointed at in the preview: "Projects board · column Active". */
function PointedChip({ label, onRemove }: { label: string; onRemove?: () => void }) {
  return (
    <Badge
      variant="secondary"
      className="max-w-full gap-1 font-normal"
      title={label}
      data-testid="build-pointed"
    >
      <MapPinIcon aria-hidden />
      <span className="truncate">{label}</span>
      {onRemove ? (
        <Button
          variant="ghost"
          size="icon-xs"
          className="-my-1 -mr-1"
          aria-label={`Remove ${label}`}
          onClick={onRemove}
        >
          <XIcon />
        </Button>
      ) : null}
    </Badge>
  );
}

function ChatItem({
  item,
  stateOf,
  onSeePreview,
}: {
  item: BuildChatItem;
  stateOf: ChangeStateOf;
  onSeePreview?: (() => void) | undefined;
}) {
  if (item.kind === "user") {
    return (
      <div className="flex flex-col items-end gap-1" data-testid="build-message">
        <span className="text-xs text-muted-foreground">
          {item.author?.name ?? "Someone"}
          {item.at ? ` · ${formatClock(item.at)}` : ""}
        </span>
        {item.pointed?.map((label) => (
          <PointedChip key={label} label={label} />
        ))}
        <div className="max-w-[85%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">
          {item.text}
        </div>
      </div>
    );
  }
  if (item.kind === "assistant") {
    return (
      <div className="max-w-[95%]" data-testid="build-reply">
        {item.text.trim() ? <Markdown>{item.text}</Markdown> : null}
        {item.checklist?.length ? <Checklist lines={item.checklist} stateOf={stateOf} /> : null}
        {item.checklist?.length && onSeePreview ? (
          // On a phone the preview is the other tab (stage 87 step 2): this switches to it.
          <Button variant="link" size="sm" className="px-0 lg:hidden" onClick={onSeePreview}>
            See it in the preview
          </Button>
        ) : null}
      </div>
    );
  }
  if (item.kind === "error") {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>{item.message}</AlertDescription>
      </Alert>
    );
  }
  // A tool call is the builder's working, shown as its checklist line, never as code.
  if (item.kind === "tool" && item.checklist?.length) {
    return <Checklist lines={item.checklist} stateOf={stateOf} />;
  }
  return null;
}

export function BuildChat({
  state,
  live,
  error,
  me,
  stateOf,
  pointed,
  onUnpoint,
  onSend,
  onStop,
  onSeePreview,
}: {
  state: BuildChatState | null;
  live: LiveTurn | null;
  error: string | null;
  me: string;
  /** Switches to the preview, where it is a tab of its own (a phone). */
  onSeePreview?: (() => void) | undefined;
  stateOf: ChangeStateOf;
  /** What the person pointed at in the preview, sent with the next message. */
  pointed: readonly Pointed[];
  onUnpoint: (index: number) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const items = state?.items ?? [];
  const someoneElse = state?.running && state.running.by.id !== me ? state.running.by : null;
  const busy = Boolean(live) || Boolean(state?.running);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls when the chat grows.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [items.length, live?.reply]);

  const submit = () => {
    const words = text.trim();
    if (!words) return;
    setText("");
    onSend(words);
  };
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Chat with the builder">
      <div
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
        data-testid="build-chat"
      >
        {items.length === 0 && !live ? (
          <p className="text-sm text-muted-foreground">
            Say how your app's screens should look, in your own words: "Add a dashboard of this
            month's sales", or "A board of open deals by stage for everyone". To talk about
            something on the screen, press Point over the preview and click it. Every change goes in
            the draft, and nothing is live until someone presses Publish. Prices, settings and
            records are changed in the app or with the Assistant.
          </p>
        ) : null}
        {items.map((item, i) => (
          <ChatItem
            key={`${item.turn}-${item.kind}-${item.seq ?? i}`}
            item={item}
            stateOf={stateOf}
            onSeePreview={onSeePreview}
          />
        ))}
        {live ? (
          <>
            <div className="flex flex-col items-end gap-1">
              {live.pointed.map((p) => (
                <PointedChip key={p.label} label={p.label} />
              ))}
              <div className="max-w-[85%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">
                {live.text}
              </div>
            </div>
            <div className="max-w-[95%]" data-testid="build-live-reply">
              {live.reply ? <Markdown>{live.reply}</Markdown> : null}
              <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                Building…
              </p>
            </div>
          </>
        ) : null}
        {someoneElse ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
            {someoneElse.name} is building. Your message waits until they finish.
          </p>
        ) : null}
        {state?.waiting.length ? (
          <p className="text-sm text-muted-foreground" role="status">
            Waiting: {state.waiting.map((w) => `${w.by.name}: "${w.text}"`).join(", ")}
          </p>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <div ref={end} />
      </div>
      <div className="border-t p-3">
        {pointed.length ? (
          <div className="mb-2 flex flex-wrap gap-1">
            {pointed.map((p, i) => (
              <PointedChip key={p.label} label={p.label} onRemove={() => onUnpoint(i)} />
            ))}
          </div>
        ) : null}
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKey}
          placeholder={pointed.length ? "What about it?" : "Describe what you want…"}
          aria-label="Describe what you want"
          rows={3}
          data-testid="build-input"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          {live ? (
            <Button variant="outline" size="sm" onClick={onStop}>
              <SquareIcon /> Stop
            </Button>
          ) : null}
          <Button size="sm" onClick={submit} disabled={!text.trim()} data-testid="build-send">
            <SendIcon /> {busy && !live ? "Send when free" : "Send"}
          </Button>
        </div>
      </div>
    </section>
  );
}
