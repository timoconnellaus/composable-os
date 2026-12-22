// A program, full screen: its weeks across the top, its schedule's sessions, and the open session's
// blocks, with a place to add before, between and after. It knows nothing of classes: who the
// program is for and when its sessions are come in as a Schedule (model.ts).
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Kbd } from "@composable-os/ui/components/kbd";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import {
  ArrowLeftIcon,
  BookmarkIcon,
  CheckIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { addDays, dateLine, newId } from "../model.ts";
import {
  countOf,
  endOfProgram,
  fresh,
  type Part,
  PHASES,
  type Program,
  type Saved,
  type Schedule,
  type Source,
  weeksOf,
} from "./model.ts";
import { type Found, Palette } from "./palette.tsx";
import { Cell, SaveDialog, type Saving } from "./pieces.tsx";

/** Room above the session while the palette is open, so its first block can be read under it. */
const ROOM = 320;
const COMMAND = /Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K";
const letter = (i: number) => String.fromCharCode(65 + i);
const hex = (name: string) => PHASES[name] ?? "#64748b";

export function Builder({
  schedule,
  program,
  sources,
  library,
  week: start,
  onProgram,
  onLibrary,
  onDone,
}: {
  schedule: Schedule;
  program: Program;
  /** The programs it can take sessions from. */
  sources: Source[];
  library: Saved[];
  /** The week it opens on, from 1. */
  week: number;
  onProgram: (program: Program) => void;
  onLibrary: (library: Saved[]) => void;
  onDone: () => void;
}) {
  const [week, setWeek] = useState(start);
  const [day, setDay] = useState(schedule.sessions[0]?.key ?? "");
  /** Where the next add goes: before the block at this place. The arrow keys move it. */
  const [at, setAt] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  /** What was added since the box was last opened, each with all the blocks it put in. */
  const [adds, setAdds] = useState<string[][]>([]);
  const page = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState<(Saving & { block?: string }) | null>(null);
  const [lit, setLit] = useState<string[]>([]);
  const [naming, setNaming] = useState("");
  /** A level just added from a menu: the cursor goes to it as the menu closes. */
  const added = useRef("");
  useEffect(() => {
    if (!lit.length) return;
    const done = setTimeout(() => setLit([]), 2400);
    return () => clearTimeout(done);
  }, [lit]);
  useEffect(() => {
    if (naming) document.getElementById(naming)?.focus();
  }, [naming]);

  let from = 1;
  const phases = program.phases.map((x, i) => {
    const first = from;
    from += x.weeks;
    return { ...x, i, first, last: from - 1 };
  });
  const phase = phases.find((x) => week >= x.first && week <= x.last) ?? phases[0];
  const parts = phase?.sessions[day] ?? [];
  const dayName = schedule.sessions.find((d) => d.key === day)?.name ?? "";
  const put = (next: Part[]) =>
    onProgram({
      ...program,
      phases: program.phases.map((x, i) =>
        i === phase?.i ? { ...x, sessions: { ...x.sessions, [day]: next } } : x,
      ),
    });
  const change = (id: string, to: Partial<Part>) => {
    put(parts.map((p) => (p.id === id ? { ...p, ...to } : p)));
    // Once written in, it is not taken out by a press on Undo.
    setAdds(adds.filter((x) => !x.includes(id)));
  };
  /** A change said aloud, with the way back. */
  const said = (words: string) => {
    const was = program;
    const kept = library;
    toast.dismiss();
    toast.success(words, {
      action: {
        label: "Undo",
        onClick: () => {
          onProgram(was);
          onLibrary(kept);
        },
      },
    });
  };
  const open = (i: number) => {
    if (!adding) {
      setQuery("");
      setAdds([]);
    }
    toast.dismiss();
    setAt(Math.min(i, parts.length));
    setAdding(true);
    // Already open: the press took the cursor out of its field.
    document.querySelector<HTMLInputElement>("[data-palette] input")?.focus();
  };
  const close = () => setAdding(false);
  /** The gap's own button, so the keys carry on from where the last one went. */
  const rest = (i: number) =>
    requestAnimationFrame(() =>
      page.current
        ?.querySelector<HTMLElement>(`[data-gap="${i}"] button`)
        ?.focus({ preventScroll: true }),
    );
  const add = (found: Found, more: boolean) => {
    const place = at ?? parts.length;
    const next = fresh(found.parts);
    put([...parts.slice(0, place), ...next, ...parts.slice(place)]);
    setLit(next.map((p) => p.id));
    setAdds([...adds, next.map((p) => p.id)]);
    setAt(place + next.length);
    setQuery("");
    if (!more) {
      close();
      rest(place + next.length);
      // With the box gone, the first of what went in is brought into view.
      requestAnimationFrame(() =>
        page.current
          ?.querySelector(`[data-part="${next[0]?.id}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
    } else if (matchMedia("(pointer: fine)").matches)
      // On a phone this would bring the keyboard back up over the program.
      document.querySelector<HTMLInputElement>("[data-palette] input")?.focus();
  };
  /** Takes out everything one add put in. */
  const undo = (ids: string[]) => {
    const place = parts.findIndex((p) => ids.includes(p.id));
    put(parts.filter((p) => !ids.includes(p.id)));
    setAdds(adds.filter((x) => x !== ids));
    if (place >= 0) setAt(place);
    if (!adding) rest(place);
  };
  const move = (next: () => void) => {
    close();
    setAdds([]);
    setAt(null);
    next();
  };

  // The page keeps its place as the room above it comes and goes.
  useLayoutEffect(() => {
    if (!adding) return;
    const on = page.current;
    on?.scrollBy({ top: ROOM });
    return () => on?.scrollBy({ top: -ROOM });
  }, [adding]);
  // Where the next one goes, with what was just added above it, is kept out from under the palette.
  useEffect(() => {
    const on = page.current;
    if (!adding || !on) return;
    const spot = on.querySelector(`[data-gap="${at}"]`);
    const last = on.querySelector(`[data-part="${adds.at(-1)?.[0]}"]`) ?? spot;
    const under = document.querySelector("[data-palette]")?.getBoundingClientRect().bottom ?? 0;
    if (!spot || !last) return;
    const { bottom } = spot.getBoundingClientRect();
    const { top } = last.getBoundingClientRect();
    const first = Math.max(under, on.getBoundingClientRect().top) + 16;
    const over = bottom - innerHeight + 16;
    const by = top < first ? top - first : over > 0 ? Math.min(over, top - first) : 0;
    if (by) on.scrollBy({ top: by, behavior: "smooth" });
  }, [adding, adds, at]);
  // A press anywhere but the palette, an Undo and the places to add closes it. Scrolling
  // the program is not a press.
  useEffect(() => {
    if (!adding) return;
    const away = (e: MouseEvent) => {
      const on = e.target as Element;
      if (on.closest?.("[data-palette], [data-undo], [data-gap]")) return;
      setAdding(false);
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  }, [adding]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        return open(at ?? parts.length);
      }
      const field = (e.target as Element).closest?.("input, textarea, [contenteditable]");
      const last = adds.at(-1);
      if (e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
        // In a field with words in it, undo is the field's own.
        if (
          !last ||
          (field instanceof HTMLInputElement && field.value) ||
          field?.matches("textarea")
        )
          return;
        e.preventDefault();
        return undo(last);
      }
      const down = e.key === "ArrowDown";
      if (adding || (!down && e.key !== "ArrowUp")) return;
      if (field) return;
      e.preventDefault();
      const next =
        at === null
          ? down
            ? 0
            : parts.length
          : Math.max(0, Math.min(parts.length, at + (down ? 1 : -1)));
      setAt(next);
      const gap = page.current?.querySelector<HTMLElement>(`[data-gap="${next}"]`);
      gap?.querySelector("button")?.focus({ preventScroll: true });
      gap?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const gap = (i: number) => (
    <div
      data-gap={i}
      className={cn(
        "flex items-center gap-3 before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border",
        at === i && "before:h-0.5 before:bg-foreground after:h-0.5 after:bg-foreground",
      )}
    >
      <Button
        variant="outline"
        size="sm"
        className={cn(at === i && "border-foreground")}
        aria-label={`Add${parts.length ? (i === 0 ? " before A" : ` after ${letter(i - 1)}`) : ""}`}
        onClick={() => open(i)}
      >
        <PlusIcon />
        Add
        {at === i && !adding ? <Kbd className="max-md:hidden">{COMMAND}</Kbd> : null}
      </Button>
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="flex shrink-0 items-center gap-3 border-b px-6 py-3 max-md:px-4">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Back to ${schedule.name}`}
          onClick={onDone}
        >
          <ArrowLeftIcon />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-xl font-bold max-md:text-lg">{program.name}</h1>
          <span className="truncate text-sm text-muted-foreground">
            {schedule.name}, {dateLine(program.from)} to{" "}
            {dateLine(addDays(endOfProgram(program), -1))}
          </span>
        </div>
        <span className="flex items-center gap-1 text-sm text-muted-foreground max-md:hidden">
          <CheckIcon className="size-4" />
          Saved
        </span>
        <Button onClick={onDone}>Done</Button>
      </header>
      <div className="flex shrink-0 flex-col gap-3 border-b px-6 py-3 max-md:px-4">
        <div className="overflow-x-auto">
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${weeksOf(program)}, minmax(4.25rem, 1fr))` }}
          >
            {phases.map((x) =>
              Array.from({ length: x.weeks }, (_, n) => {
                const w = x.first + n;
                return (
                  <button
                    key={w}
                    type="button"
                    aria-label={`Week ${w}, ${x.name}`}
                    aria-pressed={w === week}
                    className={cn(
                      "flex h-12 cursor-pointer flex-col justify-center rounded-sm border-2 border-transparent px-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      w === week && "border-foreground",
                    )}
                    style={{ backgroundColor: `${hex(x.name)}${n ? "22" : "55"}` }}
                    onClick={() => move(() => setWeek(w))}
                  >
                    <span className="truncate font-semibold">{n ? "" : x.name}</span>
                    <span className="whitespace-nowrap">Week {w}</span>
                  </button>
                );
              }),
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Session"
            className="mr-auto"
            value={day}
            onValueChange={(v) => v && move(() => setDay(v))}
          >
            {schedule.sessions.map((d) => (
              <ToggleGroupItem key={d.key} value={d.key} aria-label={d.name} className="px-4">
                {schedule.sessions.length > 4 ? d.short : d.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            variant="ghost"
            size="sm"
            disabled={!countOf(parts)}
            onClick={() =>
              setSaving({ kind: "session", name: `${program.name} ${dayName}`, parts })
            }
          >
            <BookmarkIcon />
            Save session to library
          </Button>
        </div>
      </div>
      <div
        ref={page}
        className="min-h-0 flex-1 overflow-y-auto px-6 pt-3 pb-12 [overflow-anchor:none] max-md:px-4"
        style={adding ? { paddingTop: ROOM + 12, paddingBottom: "70dvh" } : undefined}
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <h2 className="text-sm text-muted-foreground">
            {phase && phase.weeks > 1
              ? `${dayName}, the same in weeks ${phase.first} to ${phase.last}`
              : `${dayName}, week ${week}`}
          </h2>
          {gap(0)}
          {parts.map((p, i) => (
            <Fragment key={p.id}>
              <section
                data-part={p.id}
                aria-label={p.name || "New block"}
                className={cn(
                  "flex scroll-my-4 flex-col rounded-lg border bg-card transition-shadow",
                  lit.includes(p.id) && "ring-2 ring-primary",
                )}
              >
                <div className="flex items-center gap-2 border-b px-3 py-2 max-md:flex-wrap">
                  <span className="w-6 shrink-0 text-center text-lg font-bold">{letter(i)}</span>
                  <Cell
                    id={`part-${p.id}`}
                    className="min-w-0 flex-1 font-semibold"
                    aria-label={`Block ${letter(i)} name`}
                    placeholder="Block name"
                    value={p.name}
                    onChange={(e) => change(p.id, { name: e.target.value })}
                  />
                  <Cell
                    className={cn(
                      "w-32 shrink-0 text-right text-muted-foreground max-md:w-24",
                      // On a phone Undo takes its place, and it goes under the name.
                      adds.some((x) => x[0] === p.id) &&
                        "max-md:order-last max-md:ml-8 max-md:w-[calc(100%-2rem)] max-md:text-left",
                    )}
                    aria-label={`Block ${letter(i)} rounds`}
                    placeholder="4 rounds"
                    value={p.how}
                    onChange={(e) => change(p.id, { how: e.target.value })}
                  />
                  {adds.some((x) => x[0] === p.id) ? (
                    <Button
                      data-undo
                      variant="outline"
                      size="sm"
                      aria-label={`Undo adding ${p.name || p.exercises[0]?.name || "block"}`}
                      onClick={() => undo(adds.find((x) => x[0] === p.id) ?? [])}
                    >
                      <Undo2Icon />
                      Undo
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="max-md:hidden"
                      aria-label={`Save ${p.name || "this block"} to library`}
                      disabled={!countOf([p])}
                      onClick={() =>
                        setSaving({ kind: "block", name: p.name, parts: [p], block: p.id })
                      }
                    >
                      <BookmarkIcon />
                      Save to library
                    </Button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`More for ${p.name}`}>
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        className="md:hidden"
                        disabled={!countOf([p])}
                        onSelect={() =>
                          setSaving({ kind: "block", name: p.name, parts: [p], block: p.id })
                        }
                      >
                        Save to library
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => {
                          setAt(null);
                          put(parts.filter((x) => x !== p));
                          said(`${p.name || "Block"} removed`);
                        }}
                      >
                        Remove
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {p.exercises.map((e, n) => {
                  const edit = (to: Partial<typeof e>) =>
                    change(p.id, {
                      exercises: p.exercises.map((x) => (x.id === e.id ? { ...x, ...to } : x)),
                    });
                  const levels = e.levels ?? [];
                  const addLevel = () => {
                    const id = newId();
                    const first = levels.length
                      ? levels
                      : [{ id: newId(), name: e.name, sets: e.sets }];
                    edit({ levels: [...first, { id, name: "", sets: "" }] });
                    added.current = `ex-${id}`;
                  };
                  const code = `${letter(i)}${n + 1}`;
                  return (
                    <Fragment key={e.id}>
                      <div className="flex items-center gap-2 px-3 py-1">
                        <span className="w-6 shrink-0 text-center text-xs text-muted-foreground">
                          {code}
                        </span>
                        <Cell
                          id={`ex-${e.id}`}
                          className="min-w-0 flex-1"
                          aria-label={`Exercise ${code}`}
                          placeholder="Exercise"
                          value={e.name}
                          onChange={(v) => edit({ name: v.target.value })}
                        />
                        {levels.length ? null : (
                          <Cell
                            className="w-40 shrink-0 max-md:w-28"
                            aria-label={`Sets ${code}`}
                            placeholder="3 × 8"
                            value={e.sets}
                            onChange={(v) => edit({ sets: v.target.value })}
                          />
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground"
                              aria-label={`More for ${e.name || "exercise"}`}
                            >
                              <MoreHorizontalIcon />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            onCloseAutoFocus={(v) => {
                              if (!added.current) return;
                              v.preventDefault();
                              document.getElementById(added.current)?.focus();
                              added.current = "";
                            }}
                          >
                            <DropdownMenuItem onSelect={addLevel}>
                              {levels.length ? "Add level" : "Add levels"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() =>
                                change(p.id, {
                                  exercises: p.exercises.filter((x) => x.id !== e.id),
                                })
                              }
                            >
                              Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {levels.map((l, r) => {
                        const set = (to: Partial<typeof l>) =>
                          edit({
                            levels: levels.map((x) => (x.id === l.id ? { ...x, ...to } : x)),
                          });
                        return (
                          <div
                            key={l.id}
                            className="flex items-center gap-2 py-0.5 pr-3 pl-12 max-md:gap-1 max-md:pl-3"
                          >
                            <span className="w-14 shrink-0 text-sm text-muted-foreground">
                              Level {r + 1}
                            </span>
                            <Cell
                              id={`ex-${l.id}`}
                              className="min-w-0 flex-1"
                              aria-label={`Level ${r + 1} of ${code}`}
                              placeholder="Exercise"
                              value={l.name}
                              onChange={(v) => set({ name: v.target.value })}
                            />
                            <Cell
                              className="w-40 shrink-0 max-md:w-20"
                              aria-label={`Sets for level ${r + 1} of ${code}`}
                              placeholder="3 × 8"
                              value={l.sets}
                              onChange={(v) => set({ sets: v.target.value })}
                            />
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground"
                              aria-label={`Remove level ${r + 1}`}
                              onClick={() => {
                                const left = levels.filter((x) => x.id !== l.id);
                                const { levels: _, ...plain } = e;
                                const only = left[0];
                                change(p.id, {
                                  exercises: p.exercises.map((x) =>
                                    x.id !== e.id
                                      ? x
                                      : left.length > 1 || !only
                                        ? { ...e, levels: left }
                                        : { ...plain, name: only.name, sets: only.sets },
                                  ),
                                });
                              }}
                            >
                              <XIcon />
                            </Button>
                          </div>
                        );
                      })}
                    </Fragment>
                  );
                })}
                <Button
                  variant="ghost"
                  size="sm"
                  className="mx-3 my-1 self-start text-muted-foreground"
                  onClick={() => {
                    const id = newId();
                    change(p.id, { exercises: [...p.exercises, { id, name: "", sets: "" }] });
                    setNaming(`ex-${id}`);
                  }}
                >
                  <PlusIcon />
                  Exercise
                </Button>
              </section>
              {gap(i + 1)}
            </Fragment>
          ))}
        </div>
      </div>
      {adding ? (
        <Palette
          library={library}
          sources={sources}
          query={query}
          onQuery={setQuery}
          onAdd={add}
          onClose={() => {
            close();
            rest(at ?? parts.length);
          }}
        />
      ) : null}
      {saving ? (
        <SaveDialog
          saving={saving}
          library={library}
          onClose={() => setSaving(null)}
          onSave={(name) => {
            onLibrary([
              ...library,
              {
                id: newId(),
                kind: saving.kind,
                name,
                by: "Tess Walker",
                parts: fresh(saving.parts),
              },
            ]);
            setSaving(null);
            said(`${name} saved to library`);
          }}
          onUpdate={(s) => {
            onLibrary(
              library.map((x) =>
                x.id === s.id ? { ...x, by: "Tess Walker", parts: fresh(saving.parts) } : x,
              ),
            );
            setSaving(null);
            said(`${s.name} updated in the library`);
          }}
          onUse={(s) => {
            const next = fresh(s.parts);
            put(saving.block ? parts.flatMap((p) => (p.id === saving.block ? next : [p])) : next);
            setLit(next.map((p) => p.id));
            setSaving(null);
            said(`${s.name} is now in ${dayName}`);
          }}
        />
      ) : null}
    </div>
  );
}
