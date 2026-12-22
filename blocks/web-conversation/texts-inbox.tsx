// The business's texts (stage 98 step 4, ADR 1320), for the web: everyone it has texts with on the
// left, the newest first, and the open person's whole history on the right with the box under it.
// "Needs a reply" lists the people whose newest text is theirs. On a phone the list and the chat
// take turns. A page gives it the person open (its address keeps them) or lets it keep its own.
//
// The host decides who is listed and what may be sent; this draws its answers.
import { type TextsHooks, textWhenWords } from "@composable-os/client";
import { ArrowLeftIcon, MessageSquareIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { initialsOf, PersonTexts } from "./person-texts.tsx";

type Hooks = Pick<TextsHooks, "useTextPeople" | "useThread" | "useSendText"> &
  Partial<Pick<TextsHooks, "useSavedTexts" | "useSaveText">>;

export function TextsInbox({
  texts,
  personId,
  onOpen,
  onEditSaved,
  personActions,
  className,
}: {
  texts: Hooks;
  /** The person open, when the page keeps it (in its address). Without it the block keeps it. */
  personId?: string | null;
  onOpen?: (personId: string | null) => void;
  /** Opens the page saved messages are edited on. */
  onEditSaved?: () => void;
  /** Beside the open person's name: a link to them. */
  personActions?: (personId: string) => ReactNode;
  className?: string;
}) {
  const [own, setOwn] = useState<string | null>(null);
  const [only, setOnly] = useState<"all" | "waiting">("all");
  const open = personId === undefined ? own : personId;
  // How many people wait for a reply: the host counts them.
  const waiting = texts.useTextPeople(false).data?.waiting ?? 0;
  const show = (id: string | null) => {
    if (personId === undefined) setOwn(id);
    onOpen?.(id);
  };
  return (
    <div
      className={cn("flex min-h-0 flex-1 overflow-hidden rounded-md border", className)}
      data-cos="list:texts.people"
    >
      <div
        className={cn(
          "flex min-h-0 w-full flex-col md:w-80 md:shrink-0 md:border-r",
          open && "hidden md:flex",
        )}
      >
        <div className="shrink-0 border-b p-2">
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={only}
            onValueChange={(value) => value && setOnly(value as "all" | "waiting")}
            aria-label="Which people"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="waiting">
              Needs a reply
              {waiting > 0 && <Badge variant="secondary">{waiting}</Badge>}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <People texts={texts} only={only} open={open} onOpen={show} />
      </div>
      <div className={cn("min-h-0 min-w-0 flex-1", !open && "hidden md:block")}>
        {open ? (
          <PersonTexts
            key={open}
            texts={texts}
            personId={open}
            onEditSaved={onEditSaved}
            leading={
              <Button
                variant="ghost"
                size="icon-sm"
                className="md:hidden"
                aria-label="Back"
                onClick={() => show(null)}
              >
                <ArrowLeftIcon />
              </Button>
            }
            actions={personActions?.(open)}
          />
        ) : (
          <div className="grid h-full place-content-center p-6 text-muted-foreground text-sm">
            Choose someone to see their texts
          </div>
        )}
      </div>
    </div>
  );
}

function People({
  texts,
  only,
  open,
  onOpen,
}: {
  texts: Pick<TextsHooks, "useTextPeople">;
  only: "all" | "waiting";
  open: string | null;
  onOpen: (personId: string) => void;
}) {
  const list = texts.useTextPeople(only === "waiting");
  if (list.isPending) {
    return (
      <div className="grid gap-2 p-2" aria-busy="true">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }
  if (list.error || !list.data) {
    return (
      <div className="p-3">
        <FieldError>The texts could not be loaded. Try again soon.</FieldError>
      </div>
    );
  }
  if (!list.data.items.length) {
    return (
      <div className="p-3">
        <EmptyState
          className="border-0 p-6 md:p-6"
          icon={MessageSquareIcon}
          title={only === "waiting" ? "Nobody is waiting for a reply" : "No texts yet"}
        />
      </div>
    );
  }
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="People">
      {list.data.items.map(({ person, last, needsReply }) => (
        <li key={person.id} className="border-b">
          <Button
            variant="ghost"
            className={cn(
              "h-auto w-full justify-start gap-2.5 rounded-none px-3 py-2.5 text-left font-normal",
              person.id === open && "bg-accent",
            )}
            aria-current={person.id === open ? "true" : undefined}
            data-cos="row:texts.person"
            onClick={() => onOpen(person.id)}
          >
            <Avatar className="size-8">
              <AvatarFallback className="text-xs">{initialsOf(person.name)}</AvatarFallback>
            </Avatar>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium text-sm">{person.name}</span>
              <span className="truncate text-muted-foreground text-xs">
                {last.direction === "out" && last.source === "staff" ? "You: " : ""}
                {last.body}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1 text-muted-foreground text-xs">
              {textWhenWords(last.occurredAt)}
              {needsReply && (
                <span className="size-2 rounded-full bg-primary">
                  <span className="sr-only">Needs a reply</span>
                </span>
              )}
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
