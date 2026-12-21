// The library (stage 100): the blocks and sessions saved to add to any program, on their own
// screen. The list, then one opened to change: a block is one block, a session is its blocks, and
// either is written with the same cards a program's session is. A new block is made here; a
// session gets here from a program ("Save session to library").
//
// Changing one changes the library only: a program that added it holds its own copy of the sets.
// It knows nothing of who a program is for.
import type { ScreenLinks } from "@composable-os/client";
import {
  type Block,
  blankBlock,
  blockOfCard,
  changeWords,
  exercisesIn,
  insertBlocks,
  type Layout,
  type LibraryItem,
  lettered,
  type ProgramsHooks,
  removeBlocks,
  type Session,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import {
  CalendarDaysIcon,
  CheckIcon,
  EllipsisIcon,
  LibraryIcon,
  PlusIcon,
  Undo2Icon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { TooltipProvider } from "../ui-tooltip/tooltip.tsx";
import { AddPalette, type ToAdd } from "./add-palette.tsx";
import { type BlockTools, cardFor, SessionBody } from "./class-session.tsx";
import { type SessionReadHooks, useSessionReads } from "./session-reads.tsx";

export type LibraryHooks = SessionReadHooks &
  Pick<
    ProgramsHooks,
    | "useAddToBank"
    | "useLibrary"
    | "useLibraryFind"
    | "useRemoveLibraryItem"
    | "useRestoreLibraryItem"
    | "useWriteLibraryItem"
  >;

const COMMAND =
  typeof navigator !== "undefined" && /Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K";

const layoutOf = (blocks: readonly Block[]): Layout => ({
  weeks: [{ sessions: [{ blocks: [...blocks] }] }],
});

export function LibraryScreen({
  programs,
  recordId,
  links,
}: {
  programs: LibraryHooks;
  /** The item open (`?record=` on the screen's address). */
  recordId?: string;
  links?: ScreenLinks;
}) {
  // Without the admin's links (the blocks page), the open item is held here.
  const [held, setHeld] = useState<string | null>(null);
  const open = recordId ?? held;
  const go = (id: string | null) => {
    if (links) links.go(links.screen("library", id ?? undefined));
    else setHeld(id);
  };
  const library = programs.useLibrary();
  const restore = programs.useRestoreLibraryItem();
  /** The item just deleted, while its Undo is offered (U20). */
  const [gone, setGone] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!gone) return undefined;
    const timer = setTimeout(() => setGone(null), 8000);
    return () => clearTimeout(timer);
  }, [gone]);
  const item = open ? library.items.find((i) => i.id === open) : undefined;
  // One just made is not in the list read before it was: the list is read again, once.
  const asked = useRef<string | null>(null);
  const [looked, setLooked] = useState<string | null>(null);
  const missing = Boolean(open) && !item && !library.isPending;
  useEffect(() => {
    if (!missing || !open || asked.current === open) return;
    asked.current = open;
    void Promise.resolve(library.refetch?.()).then(() => setLooked(open));
  }, [missing, open, library.refetch]);
  if (open && item)
    return (
      <LibraryItemEditor
        key={item.id}
        programs={programs}
        item={item}
        names={library.items}
        backHref={links?.screen("library")}
        onBack={() => {
          void library.refetch?.();
          go(null);
        }}
        onDeleted={() => {
          setGone({ id: item.id, name: item.name });
          void library.refetch?.();
          go(null);
        }}
      />
    );
  if (open && (library.isPending || looked !== open)) return null;
  return (
    <>
      <LibraryList
        programs={programs}
        items={library.items.filter((i) => i.id !== gone?.id)}
        onOpen={go}
      />
      {gone ? (
        <div
          className="fixed right-6 bottom-6 z-30 flex items-center gap-6 rounded-lg border border-border bg-background px-5 py-4 shadow-lg phone:inset-x-4 phone:right-4 phone:bottom-20"
          role="status"
          data-cos="part:programs.library.deleted"
        >
          <span className="text-sm font-medium text-foreground">
            {t("gym.programs.library.deleted", { name: gone.name })}
          </span>
          <Pressable
            className="text-sm font-medium text-foreground underline underline-offset-2"
            press={{
              onClick: () =>
                void restore
                  .mutateAsync(gone.id)
                  .then(() => library.refetch?.())
                  .then(() => setGone(null)),
            }}
          >
            {t("gym.programs.builder.undo")}
          </Pressable>
        </div>
      ) : null}
    </>
  );
}

/** A name asked for in a dialog: a new block's, or one renamed. */
function NameDialog({
  title,
  initial,
  action,
  onSave,
  onClose,
}: {
  title: string;
  initial: string;
  action: string;
  /** Saves it; what it throws is said under the field. */
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const typed = name.trim();
  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="sm:max-w-md" data-cos="dialog:programs.libraryitem.new">
        <form
          className="contents"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!typed || pending) return;
            setPending(true);
            try {
              await onSave(typed);
            } catch (error) {
              setProblem(
                (error as { message?: string }).message ?? t("gym.programs.library.notSaved"),
              );
            } finally {
              setPending(false);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Field data-invalid={problem ? true : undefined}>
            <FieldLabel htmlFor="library-item-name">{t("gym.programs.name")}</FieldLabel>
            <Input
              id="library-item-name"
              autoFocus
              value={name}
              maxLength={120}
              aria-invalid={problem ? true : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setProblem(null);
              }}
            />
            {problem ? <FieldError>{problem}</FieldError> : null}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("gym.programs.cancel")}
            </Button>
            <Button type="submit" disabled={!typed || pending}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Why a name cannot be used: another of its kind has it. */
const takenBy = (items: readonly LibraryItem[], kind: string, name: string, but?: string) =>
  items.some(
    (i) => i.kind === kind && i.id !== but && i.name.trim().toLowerCase() === name.toLowerCase(),
  )
    ? t("gym.programs.library.nameTaken", { name })
    : null;

function LibraryList({
  programs,
  items,
  onOpen,
}: {
  programs: LibraryHooks;
  items: readonly LibraryItem[];
  onOpen: (id: string) => void;
}) {
  const phone = useIsMobile() ?? false;
  const write = programs.useWriteLibraryItem();
  const [naming, setNaming] = useState(false);
  const { lookup } = useSessionReads(
    programs,
    exercisesIn({ weeks: [{ sessions: items.map((i) => ({ blocks: i.blocks })) }] }),
  );
  const inside = (item: LibraryItem) =>
    exercisesIn(layoutOf(item.blocks))
      .map((id) => lookup.name(id))
      .filter(Boolean)
      .join(", ");
  const group = (kind: LibraryItem["kind"], heading: string) => {
    const of = items.filter((i) => i.kind === kind);
    if (!of.length) return null;
    const Icon = kind === "session" ? CalendarDaysIcon : LibraryIcon;
    return (
      <section
        className="flex flex-col gap-2"
        aria-label={heading}
        data-cos={`list:programs.libraryitem.${kind}`}
      >
        <h2 className="text-sm font-medium text-muted-foreground">{heading}</h2>
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {of.map((item) => (
            <li key={item.id}>
              <Pressable
                className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
                press={{ onClick: () => onOpen(item.id), "data-cos": "row:programs.libraryitem" }}
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-baseline md:gap-3">
                  <span className="truncate text-sm font-medium text-foreground">{item.name}</span>
                  <span className="truncate text-sm text-muted-foreground">{inside(item)}</span>
                </span>
                {item.savedByName ? (
                  <span className="shrink-0 text-xs text-muted-foreground max-md:hidden">
                    {item.savedByName}
                  </span>
                ) : null}
              </Pressable>
            </li>
          ))}
        </ul>
      </section>
    );
  };
  return (
    <div className="flex min-w-0 flex-col" data-cos="part:programs.library">
      <PageHeader
        title={t("gym.programs.library")}
        count={false}
        actions={
          <Button size={phone ? "touch" : "default"} onClick={() => setNaming(true)}>
            <PlusIcon aria-hidden />
            {t("gym.programs.library.newBlock")}
          </Button>
        }
      />
      <div className="flex min-w-0 flex-col gap-6 px-6 py-6 phone:px-4">
        {group("block", t("gym.programs.library.blocks"))}
        {group("session", t("gym.programs.library.sessions"))}
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("gym.programs.library.empty")}</p>
        ) : null}
      </div>
      {naming ? (
        <NameDialog
          title={t("gym.programs.library.newBlock")}
          initial=""
          action={t("gym.programs.library.create")}
          onSave={async (name) => {
            const why = takenBy(items, "block", name);
            if (why) throw new Error(why);
            const made = await write.mutateAsync({
              kind: "block",
              name,
              blocks: lettered([blankBlock(name)]),
            });
            setNaming(false);
            onOpen(made.id);
          }}
          onClose={() => setNaming(false)}
        />
      ) : null}
    </div>
  );
}

interface Step {
  blocks: Block[];
  label: string;
}

function LibraryItemEditor({
  programs,
  item,
  names,
  backHref,
  onBack,
  onDeleted,
}: {
  programs: LibraryHooks;
  item: LibraryItem;
  /** The library's items, for a name another already has. */
  names: readonly LibraryItem[];
  backHref?: string | undefined;
  onBack: () => void;
  /** It was deleted: the list offers its Undo. */
  onDeleted: () => void;
}) {
  const phone = useIsMobile() ?? false;
  const write = programs.useWriteLibraryItem();
  const remove = programs.useRemoveLibraryItem();
  const [blocks, setBlocks] = useState<Block[]>(() => [...item.blocks]);
  const [name, setName] = useState(item.name);
  const [past, setPast] = useState<Step[]>([]);
  const [state, setState] = useState<"saved" | "saving" | "refused">("saved");
  const [renaming, setRenaming] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  /** The adds still on their row's Undo: where, how many, and the step that put them in. */
  const [adds, setAdds] = useState<{ at: number; count: number; step: number }[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const session: Session = { blocks };
  const { progressions, warmups, library, lookup } = useSessionReads(
    programs,
    exercisesIn(layoutOf(blocks)),
  );
  const isSession = item.kind === "session";

  /** Saves what the item holds now, each save after the one before it. */
  const store = (next: Block[]) => {
    setState("saving");
    chain.current = chain.current
      .then(() => write.mutateAsync({ id: item.id, blocks: next }))
      .then(
        () => setState("saved"),
        () => setState("refused"),
      );
  };
  const change = (next: Block[], label: string, keepAdds = false) => {
    setPast([...past, { blocks, label }]);
    setBlocks(next);
    if (!keepAdds) setAdds([]);
    store(next);
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    const made = adds.find((a) => a.step === past.length);
    setAdds(
      made
        ? adds
            .filter((a) => a !== made)
            .map((a) => (a.at > made.at ? { ...a, at: a.at - made.count } : a))
        : [],
    );
    if (made) setAt(made.at);
    setPast(past.slice(0, -1));
    setBlocks(last.blocks);
    store(last.blocks);
  };
  const add = (found: ToAdd, more: boolean) => {
    const put =
      found.kind === "blank"
        ? [blankBlock(found.name)]
        : found.kind === "exercise"
          ? [
              blockOfCard(
                cardFor(layoutOf(blocks), {
                  id: found.exercise.id,
                  name: found.exercise.name,
                  facts: "",
                  type: null,
                  measure: found.exercise.measure,
                }),
              ),
            ]
          : found.blocks;
    const place = Math.min(at ?? blocks.length, blocks.length);
    const fits = put.slice(0, Math.max(0, 10 - blocks.length));
    if (!fits.length) return;
    const next = insertBlocks(session, place, fits).blocks;
    setAdds([
      ...adds.map((a) => (a.at >= place ? { ...a, at: a.at + fits.length } : a)),
      { at: place, count: fits.length, step: past.length + 1 },
    ]);
    change(next, changeWords.added(found.name), true);
    setAt(place + fits.length);
    setQuery("");
    if (!more) setAdding(false);
  };
  const keys = useRef({ undo, at, adding, count: blocks.length, isSession });
  keys.current = { undo, at, adding, count: blocks.length, isSession };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      const now = keys.current;
      const field = (e.target as Element | null)?.closest?.("input, textarea, [contenteditable]");
      const command = e.metaKey || e.ctrlKey;
      if (command && e.key.toLowerCase() === "k" && now.isSession) {
        e.preventDefault();
        setAt(now.at ?? now.count);
        setAdding(true);
        return;
      }
      if (command && e.key.toLowerCase() === "z" && !e.shiftKey) {
        // Typing in a field undoes its own typing; the Add box's empty field has none to undo.
        const emptySearch =
          field instanceof HTMLInputElement && !field.value && field.closest("[data-palette]");
        if (field && !emptySearch) return;
        e.preventDefault();
        now.undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // A press anywhere but the Add box, an Undo and the places to add closes it.
  useEffect(() => {
    if (!adding) return undefined;
    const away = (e: MouseEvent) => {
      if ((e.target as Element).closest?.("[data-palette], [data-undo], [data-gap]")) return;
      setAdding(false);
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  }, [adding]);

  const blockTools: BlockTools = {
    undo: (b) => {
      const made = adds.find((a) => a.at === b);
      if (!made) return null;
      return made.step === past.length
        ? undo
        : () => {
            setAdds(
              adds
                .filter((a) => a !== made)
                .map((a) => (a.at > made.at ? { ...a, at: a.at - made.count } : a)),
            );
            change(
              removeBlocks(session, made.at, made.count).blocks,
              t("gym.programs.palette.remove"),
              true,
            );
          };
    },
    ...(isSession
      ? {
          onRemove: (b: number) => {
            const gone = blocks[b];
            change(
              removeBlocks(session, b, 1).blocks,
              changeWords.removed(gone?.name || gone?.label || ""),
            );
          },
        }
      : {}),
  };
  const last = past.at(-1);
  return (
    <TooltipProvider delayDuration={300}>
      <div
        ref={root}
        className="flex min-w-0 flex-col"
        data-cos="record:programs.libraryitem"
        data-save={state}
      >
        <PageHeader
          title={phone ? <span className="block truncate">{name}</span> : name}
          titleAddon={
            <span
              className="flex items-center gap-1 text-sm text-muted-foreground"
              data-cos="part:programs.library.saveState"
            >
              {state === "saved" ? <CheckIcon className="size-4" aria-hidden /> : null}
              {state === "saved"
                ? t("gym.programs.builder.saved")
                : state === "saving"
                  ? t("gym.programs.builder.saving")
                  : t("gym.programs.builder.notSaved")}
            </span>
          }
          description={
            isSession ? t("gym.programs.library.aSession") : t("gym.programs.library.aBlock")
          }
          back={
            <PageBack
              href={backHref ?? "#"}
              onClick={(e) => {
                if (!backHref) {
                  e.preventDefault();
                  onBack();
                }
              }}
            >
              <PageBackMark />
              {t("gym.programs.library")}
            </PageBack>
          }
          actions={
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size={phone ? "icon-touch" : "icon"}
                aria-label={
                  last
                    ? `${t("gym.programs.builder.undo")}: ${last.label}`
                    : t("gym.programs.builder.undo")
                }
                disabled={!last}
                onClick={undo}
              >
                <Undo2Icon aria-hidden />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size={phone ? "icon-touch" : "icon"}
                    aria-label={t("gym.programs.more")}
                  >
                    <EllipsisIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setRenaming(true)}>
                    {t("gym.programs.builder.rename")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => void remove.mutateAsync(item.id).then(onDeleted)}
                  >
                    {t("gym.programs.builder.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />
        <div
          className={`flex min-w-0 flex-col gap-4 px-6 py-6 phone:px-4 ${adding ? "pb-[70dvh]" : ""}`}
        >
          <SessionBody
            session={session}
            layout={layoutOf(blocks)}
            phone={phone}
            lookup={lookup}
            programs={programs}
            progressions={progressions}
            warmups={warmups}
            others={[]}
            library={library}
            onSession={(next, label) => change(lettered(next.blocks), label)}
            onLongPress={() => undefined}
            empty={null}
            single={!isSession}
            blockTools={blockTools}
            gaps={
              isSession
                ? {
                    at,
                    adding,
                    keys: COMMAND,
                    onOpen: (i) => {
                      if (!adding) setQuery("");
                      setAt(Math.min(i, blocks.length));
                      setAdding(true);
                    },
                  }
                : undefined
            }
          />
        </div>
        {adding && isSession ? (
          <AddPalette
            programs={programs}
            query={query}
            onQuery={setQuery}
            exerciseName={lookup.name}
            onAdd={add}
            onClose={() => setAdding(false)}
          />
        ) : null}
        {renaming ? (
          <NameDialog
            title={t("gym.programs.builder.rename")}
            initial={name}
            action={t("gym.programs.save")}
            onSave={async (next) => {
              const why = takenBy(names, item.kind, next, item.id);
              if (why) throw new Error(why);
              await write.mutateAsync({ id: item.id, name: next });
              setName(next);
              setRenaming(false);
            }}
            onClose={() => setRenaming(false)}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
