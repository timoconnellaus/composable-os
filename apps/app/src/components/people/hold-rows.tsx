// What something staff do about a person will do, before it is done (stages 146 and 180): what stops,
// what becomes of their bookings, and the message they get, which staff may change or not send.
import { Button } from "@composable-os/ui/components/button";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Textarea } from "@composable-os/ui/components/textarea";
import type { ReactNode } from "react";
import { formatDateTime } from "#/lib/format";

export function Row({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid gap-0.5 px-4 py-3">
      <p className="text-sm font-medium">{title}</p>
      {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}

/** What becomes of the bookings they have: a choice, and each booking under it. */
export function BookingsRow<Choice extends string>({
  bookings,
  choice,
  choices,
  onChoiceChange,
}: {
  bookings: readonly { id: string; title: string; startsAt: string; zone: string }[];
  choice: Choice;
  /** Each choice as it reads after "3 bookings are". One alone is said, not chosen. */
  choices: Readonly<Record<Choice, string>>;
  onChoiceChange?: (choice: Choice) => void;
}) {
  if (!bookings.length) return <Row title="Nothing they have booked is in that time" />;
  const count = bookings.length === 1 ? "1 booking is" : `${bookings.length} bookings are`;
  return (
    <div className="grid gap-1 px-4 py-2">
      {onChoiceChange ? (
        <SettingSentence
          before={count}
          value={choices[choice]}
          hasAfter={false}
          selectTriggerProps={{
            value: choice,
            onValueChange: (next) => onChoiceChange(next as Choice),
          }}
          selectTriggerChildren={(Object.keys(choices) as Choice[]).map((key) => (
            <SelectItem key={key} value={key}>
              {choices[key]}
            </SelectItem>
          ))}
        />
      ) : (
        <p className="py-1 text-sm font-medium">{`${count} ${choices[choice]}`}</p>
      )}
      <ul className="grid gap-0.5 pb-1 text-sm text-muted-foreground">
        {bookings.map((b) => (
          <li key={b.id}>{`${b.title}, ${formatDateTime(b.startsAt, b.zone)}`}</li>
        ))}
      </ul>
    </div>
  );
}

export function MessageRow({
  name,
  preview,
  ours,
  ready,
  tell = true,
  onTellChange,
  message,
  onMessageChange,
}: {
  name: string;
  /** Who is told; nobody when no address is held. */
  preview: { tells: readonly string[]; child: boolean };
  /** The host's own message, with the words as they were last read. */
  ours: string;
  /** False while a newer one is on its way. */
  ready: boolean;
  tell?: boolean;
  /** Left out: it is always sent, and stays in their account. */
  onTellChange?: (tell: boolean) => void;
  message: string | null;
  onMessageChange: (message: string | null) => void;
}) {
  if (!preview.tells.length && onTellChange) {
    return (
      <Row title="Nobody is told">
        {preview.child
          ? `There is no email address for a parent or guardian of ${name}.`
          : `There is no email address for ${name}.`}
      </Row>
    );
  }
  const who = preview.tells.join(" and ");
  if (!tell && onTellChange) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <p className="text-sm font-medium">{`${who} ${preview.tells.length > 1 ? "are" : "is"} not told`}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-md:h-11"
          onClick={() => onTellChange(true)}
        >
          Tell them
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-2 px-4 py-3">
      <p className="text-sm font-medium" id="hold-message-label">
        {onTellChange
          ? `${who} ${preview.tells.length > 1 ? "get" : "gets"} this email`
          : who
            ? `${who} ${preview.tells.length > 1 ? "get" : "gets"} this message`
            : "No email address is held. This stays in their account."}
      </p>
      {message === null ? (
        <p className="whitespace-pre-line rounded-md bg-muted px-3 py-2 text-sm">{ours}</p>
      ) : (
        <Textarea
          aria-labelledby="hold-message-label"
          maxLength={2000}
          rows={5}
          value={message}
          onChange={(event) => onMessageChange(event.target.value)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:h-11"
          disabled={message === null && !ready}
          onClick={() => onMessageChange(message === null ? ours : null)}
        >
          {message === null ? "Change" : "Use ours"}
        </Button>
        {onTellChange ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="max-md:h-11"
            onClick={() => onTellChange(false)}
          >
            Don't send it
          </Button>
        ) : null}
      </div>
    </div>
  );
}
