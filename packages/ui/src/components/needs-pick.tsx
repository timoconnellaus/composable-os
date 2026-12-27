// What someone must have first, as staff set it (stage 157; agreed mock-up:
// .kim/mockups/gym/classes, "Who can book": "Needs Reformer Intro"): nothing until "Needs" is
// pressed, then a sentence with its choices in it. A level is that one or higher, or up to
// another ("Needs White belt to Orange belt"); a second thing is "and" or "or"; and it can be for
// people under an age only, or for those new since a day. It keeps no rule: who is let in by it is the host's.
import { Button } from "@composable-os/ui/components/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";

/** One level or skill asked for, of the object `of`. */
export interface PickedNeed {
  of: string;
  id: string;
  /** For a level: no higher than this one. */
  upTo?: string | undefined;
}

/** What is needed; null: nothing. */
export type PickedNeeds = {
  match: "all" | "any";
  under: number | null;
  /** Only people new since this day (`YYYY-MM-DD`) need it. */
  since?: string | undefined;
  items: PickedNeed[];
} | null;

/** A list to choose from (`needs.choices`): a set of levels in order, or skills. */
export interface NeedsList {
  of: string;
  label: string;
  id: string | null;
  title: string | null;
  ordered: boolean;
  items: { id: string; title: string }[];
}

export interface NeedsPickProps {
  lists: readonly NeedsList[];
  value: PickedNeeds;
  onChange: (value: PickedNeeds) => void;
  disabled?: boolean;
  className?: string;
}

const HIGHER = "higher";
const EVERYONE = "everyone";
const NEW = "new";
/** Today where the person setting it is, as `YYYY-MM-DD`. */
const today = () => new Date().toLocaleDateString("en-CA");
const dayWords = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const AGES = [...Array.from({ length: 16 }, (_, i) => i + 3), 21];
const MOST = 10;

const keyOf = (item: Pick<PickedNeed, "of" | "id">) => `${item.of}:${item.id}`;

export function NeedsPick({ lists, value, onChange, disabled, className }: NeedsPickProps) {
  const [adding, setAdding] = useState(false);
  const items = value?.items ?? [];
  if (!lists.length && !items.length) return null;

  const change = (next: PickedNeed[], over: Partial<NonNullable<PickedNeeds>> = {}) =>
    onChange(
      next.length
        ? {
            match: value?.match ?? "all",
            under: value?.under ?? null,
            ...(value?.since ? { since: value.since } : {}),
            ...over,
            items: next,
          }
        : null,
    );
  const add = (
    <Button
      type="button"
      variant="ghost"
      className="-ml-3 w-fit max-md:h-11"
      disabled={disabled}
      onClick={() => setAdding(true)}
    >
      <PlusIcon />
      {items.length ? "Something else it needs" : "Needs"}
    </Button>
  );
  if (!items.length && !adding) return <div className={className}>{add}</div>;

  const levels = lists.filter((list) => list.ordered);
  const skills = lists.filter((list) => !list.ordered);
  const groups = [
    ...levels.map((list) => ({ title: list.title ?? list.label, lists: [list] })),
    ...(skills.length ? [{ title: "Skills", lists: skills }] : []),
  ];
  const taken = new Set(items.map(keyOf));
  /** The choice of one thing: `at` is the one it changes, none for a new one. */
  const thing = (at: number | null) => {
    const now = at === null ? undefined : items[at];
    const here = now && lists.some((l) => l.of === now.of && l.items.some((i) => i.id === now.id));
    return (
      <Select
        value={now && here ? keyOf(now) : ""}
        disabled={disabled}
        onValueChange={(picked) => {
          const list = lists.find((l) => l.items.some((i) => `${l.of}:${i.id}` === picked));
          if (!list) return;
          const next = { of: list.of, id: picked.slice(list.of.length + 1) };
          change(at === null ? [...items, next] : items.map((one, i) => (i === at ? next : one)));
          setAdding(false);
        }}
      >
        <SelectTrigger
          className="w-auto max-w-full max-md:h-11"
          aria-label={at === null || at === 0 ? "What it needs" : "What else it needs"}
        >
          <SelectValue placeholder={now ? "Not here any more" : "Choose a level or skill"} />
        </SelectTrigger>
        <SelectContent>
          {groups.map((group) => (
            <SelectGroup key={group.title}>
              <SelectLabel>{group.title}</SelectLabel>
              {group.lists.flatMap((list) =>
                list.items
                  .filter((item) => {
                    const key = `${list.of}:${item.id}`;
                    return !taken.has(key) || (now && keyOf(now) === key);
                  })
                  .map((item) => (
                    <SelectItem key={item.id} value={`${list.of}:${item.id}`}>
                      {item.title}
                    </SelectItem>
                  )),
              )}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    );
  };
  /** For a level: this or higher, or up to another of its list. */
  const highest = (item: PickedNeed, at: number) => {
    const list = levels.find((l) => l.of === item.of && l.items.some((i) => i.id === item.id));
    const above = list?.items.slice(list.items.findIndex((i) => i.id === item.id)) ?? [];
    if (above.length < 2) return null;
    return (
      <Select
        value={item.upTo ?? HIGHER}
        disabled={disabled}
        onValueChange={(picked) =>
          change(
            items.map((one, i) =>
              i === at
                ? { of: one.of, id: one.id, ...(picked === HIGHER ? {} : { upTo: picked }) }
                : one,
            ),
          )
        }
      >
        <SelectTrigger className="w-auto max-w-full max-md:h-11" aria-label="How high">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={HIGHER}>or higher</SelectItem>
          {above.map((level, i) => (
            <SelectItem key={level.id} value={level.id}>
              {i === 0 ? "only" : `to ${level.title}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  };
  const removing = (label: string, onClick: () => void) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="max-md:size-11"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <XIcon />
    </Button>
  );
  const joined = (at: number) =>
    at === 0 ? (
      <span>Needs</span>
    ) : at === 1 && items.length > 1 ? (
      <Select
        value={value?.match ?? "all"}
        disabled={disabled}
        onValueChange={(match) => change(items, { match: match === "any" ? "any" : "all" })}
      >
        <SelectTrigger className="w-auto max-md:h-11" aria-label="All of them, or any one">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">and</SelectItem>
          <SelectItem value="any">or</SelectItem>
        </SelectContent>
      </Select>
    ) : (
      <span>{value?.match === "any" ? "or" : "and"}</span>
    );
  const ages = value?.under && !AGES.includes(value.under) ? [...AGES, value.under] : AGES;
  return (
    <div role="group" aria-label="Needs" className={cn("grid gap-2 text-sm", className)}>
      {items.map((item, at) => (
        <div key={keyOf(item)} className="flex flex-wrap items-center gap-2">
          {joined(at)}
          {thing(at)}
          {highest(item, at)}
          {removing("Take it off", () => change(items.filter((_, i) => i !== at)))}
        </div>
      ))}
      {adding ? (
        <div className="flex flex-wrap items-center gap-2">
          {joined(items.length)}
          {thing(null)}
          {removing("Leave it", () => setAdding(false))}
        </div>
      ) : null}
      {items.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>For</span>
          <Select
            value={value?.since ? NEW : value?.under ? String(value.under) : EVERYONE}
            disabled={disabled}
            onValueChange={(picked) =>
              change(items, {
                under: picked === EVERYONE || picked === NEW ? null : Number(picked),
                since: picked === NEW ? (value?.since ?? today()) : undefined,
              })
            }
          >
            <SelectTrigger className="w-auto max-md:h-11" aria-label="Who needs it">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EVERYONE}>everyone</SelectItem>
              <SelectItem value={NEW}>
                {value?.since
                  ? `people new since ${dayWords(value.since)}`
                  : "new people, from today"}
              </SelectItem>
              {[...ages]
                .sort((a, b) => a - b)
                .map((age) => (
                  <SelectItem key={age} value={String(age)}>
                    {`people under ${age}`}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {items.length && !adding && items.length < MOST ? add : null}
    </div>
  );
}
