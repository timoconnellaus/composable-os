// What stands in the library in this drawing, and what can be done to it.
import { toast } from "@composable-os/ui/components/sonner";
import { useState } from "react";
import type { CardAction } from "./exercise-card.tsx";
import { FLIPPED, type LibraryItem, swapsOf } from "./library.ts";
import { REMOVED, THINGS } from "./library-samples.ts";
import { leaveToast } from "./notes.tsx";
import type { Phase } from "./phases.ts";
import { type Saved, workoutToSave } from "./saved.ts";
import {
  type Content,
  contentOf,
  copyOfThing,
  itemsOf,
  type Kind,
  newThing,
  sameAs,
  savedOf,
  type Thing,
  thingOfItem,
  thingOfSaved,
} from "./shelf.ts";

export function useLibrary() {
  const [things, setThings] = useState(THINGS);
  const [removed, setRemoved] = useState(REMOVED);
  const [openId, setOpenId] = useState<string>();
  const open = things.find((t) => t.id === openId);
  const undo = (label: string, back: () => void) =>
    toast(label, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          back();
        },
      },
    });
  const add = (thing: Thing) => setThings((all) => [...all, thing]);
  const put = (id: string, change: (thing: Thing) => Thing) =>
    setThings((all) => all.map((t) => (t.id === id ? change(t) : t)));

  const remove = (thing: Thing) => {
    const at = things.indexOf(thing);
    const keeps = thing.kind === "exercise" && !!thing.given;
    setThings((all) => all.filter((t) => t.id !== thing.id));
    if (keeps) setRemoved((all) => [...all, thing]);
    if (openId === thing.id) setOpenId(undefined);
    undo(`${contentOf(thing).name || `New ${thing.kind}`} removed`, () => {
      setRemoved((all) => all.filter((t) => t.id !== thing.id));
      setThings((all) => all.toSpliced(at, 0, thing));
    });
  };
  const actionsFor = (thing: Thing): CardAction[] => [
    {
      label: "Duplicate",
      onSelect: () => {
        const copy = copyOfThing(thing);
        add(copy);
        setOpenId(copy.id);
      },
    },
    ...(thing.given && thing.draft
      ? [
          {
            label: "Discard changes",
            onSelect: () => {
              put(thing.id, (t) => ({ ...t, draft: undefined }));
              undo("Changes discarded", () => put(thing.id, (t) => ({ ...t, draft: thing.draft })));
            },
          },
        ]
      : []),
    { label: "Remove from library", onSelect: () => remove(thing) },
  ];

  const publish = (thing: Thing, programs: string[]) => {
    const { id, kind, given, draft } = thing;
    const next = draft && { ...draft, name: draft.name.trim() };
    put(id, ({ blank: _, ...t }) => ({
      ...t,
      ...(next ? { given: next, draft: undefined } : {}),
      uses: t.uses.map((u) =>
        programs.includes(u.program)
          ? { ...u, has: undefined }
          : { ...u, has: u.has ?? (next ? given : undefined) },
      ),
    }));
    if (kind === "exercise" && next?.item) linkBack(given, next);
    const n = programs.length;
    const updated = `${n} ${n === 1 ? "program" : "programs"} updated`;
    toast(next ? (n > 0 ? `Published, ${updated}` : "Published") : updated);
  };
  /** An alternative works both ways, so the others say it too. */
  const linkBack = (was: Content | undefined, { name, item }: Content) => {
    const before = was?.item ? swapsOf({ ...was.item, name: was.name }) : [];
    const after = item ? swapsOf({ ...item, name }) : [];
    const linked = (to: LibraryItem): LibraryItem => {
      const own = after.find((s) => s.name === to.name);
      if (!own && !before.some((s) => s.name === to.name)) return to;
      const others = swapsOf(to).filter((s) => s.name !== name && s.name !== was?.name);
      return { ...to, swaps: [...others, ...(own ? [{ name, how: FLIPPED[own.how] }] : [])] };
    };
    setThings((all) =>
      all.map((t) =>
        t.kind === "exercise" && t.given?.item
          ? { ...t, given: { ...t.given, item: linked({ ...t.given.item, name: t.given.name }) } }
          : t,
      ),
    );
  };

  return {
    things,
    removed,
    open,
    library: itemsOf(things),
    saved: savedOf(things),
    actionsFor,
    publish,
    onOpen: (thing: Thing) => setOpenId(thing.id),
    onNew: (kind: Kind) => {
      const thing = newThing(kind);
      add(thing);
      setOpenId(thing.id);
    },
    /** One with nothing in it yet is not kept. */
    onBack: () => {
      setThings((all) =>
        all.filter((t) => t.id !== openId || !t.blank || !sameAs(t.draft, t.blank)),
      );
      setOpenId(undefined);
    },
    onChange: (id: string, change: (now: Content) => Content) =>
      put(id, (t) => {
        const draft = change(contentOf(t));
        return { ...t, draft: sameAs(draft, t.given) ? undefined : draft };
      }),
    onBringBack: (thing: Thing) => {
      setRemoved((all) => all.filter((t) => t.id !== thing.id));
      add(thing);
    },
    onCreate: (item: LibraryItem) => add(thingOfItem(item)),
    onSave: (one: Saved) => add(thingOfSaved(one)),
    onSaveProgram: (name: string, phases: Phase[]) =>
      add({
        id: crypto.randomUUID(),
        kind: "program",
        given: {
          name,
          phases: phases.map((p) => ({
            ...p,
            weeks: p.weeks.map((w) => ({ ...w, own: w.own && workoutToSave(w.own) })),
          })),
        },
        uses: [],
      }),
  };
}
