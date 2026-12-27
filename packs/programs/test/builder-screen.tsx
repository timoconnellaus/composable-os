// The program builder drawn in a test page (happy-dom), as a coach uses it: a program held in
// memory, the bank's exercises, and what a person presses and types. Its host is made up: only
// what the builder's screen itself does is under test.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  type ProgramEdge,
  ProgramPage,
  type ProgramPageHooks,
  type WorkingCopy,
} from "../blocks/programs-builder/program-page.tsx";
import type { Layout, Prescription } from "../layout.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface BankExercise {
  id: string;
  name: string;
  measure?: string;
}

type Answers = boolean | "fails" | "finds";

export interface BuilderScreen {
  /** The program as it is now. */
  layout: () => Layout;
  /** The names of the exercises made in the bank. */
  made: string[];
  /**
   * Whether the bank answers. While it does not, what is asked of it waits; "fails": a search
   * fails; "finds": it finds, and a new exercise waits to be made.
   */
  answer: (yes: Answers) => Promise<void>;
  field: (label: string) => HTMLInputElement;
  /** What a button or menu entry of this name does (its words, or its label). */
  press: (name: string) => Promise<void>;
  button: (name: string) => HTMLElement | undefined;
  /** Right-clicks what has this name, for its menu. */
  menu: (name: string) => Promise<void>;
  /** Types in a field as a person does: into it, over what is selected, a letter at a time. */
  type: (field: HTMLInputElement, text: string) => Promise<void>;
  key: (key: string, held?: { meta?: boolean; shift?: boolean }) => Promise<void>;
  tab: (to: HTMLElement) => Promise<void>;
  text: () => string;
  wait: (ms: number) => Promise<void>;
  close: () => void;
}

const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
  });

interface Program {
  now: Layout;
  redraw: () => void;
}

function Screen({
  program,
  hooks,
  edge,
}: {
  program: Program;
  hooks: ProgramPageHooks;
  edge: ProgramEdge;
}) {
  const [, draw] = useState(0);
  program.redraw = () => draw((n) => n + 1);
  const copy = {
    program: { id: "pgm_1", values: {} },
    layout: program.now,
    title: "Off season",
    guidance: "",
    state: "saved",
    faults: [],
    message: null,
    clash: null,
    settle: () => undefined,
    change: (next: Layout) => {
      program.now = next;
      program.redraw();
    },
    rename: () => undefined,
    saveNow: async () => true,
    onceSaved: async () => true,
    putBack: async () => undefined,
  } as unknown as WorkingCopy;
  return <ProgramPage programs={hooks} programId="pgm_1" copy={copy} edge={edge} />;
}

/** The card at a place (each from 0), as one exercise's sets, rest and notes. */
export function cardAt(layout: Layout, at: { week?: number; session?: number } = {}): Prescription {
  const item = layout.weeks[at.week ?? 0]?.sessions[at.session ?? 0]?.blocks[0]?.items[0];
  const card = item?.kind === "all" ? item.exercises[0] : undefined;
  if (!card) throw new Error("no card there");
  return card;
}

export async function openBuilder(
  start: Layout,
  bank: BankExercise[],
  {
    loads = true,
    warmups = [] as { id: string; name: string }[],
    progressions = [] as { id: string; values: object }[],
  } = {},
): Promise<BuilderScreen> {
  const program: Program = { now: start, redraw: () => undefined };
  let answers: Answers = true;
  let waiting: (() => void)[] = [];
  const made: string[] = [];
  const idle = { data: undefined, isPending: false, error: null, refetch: async () => undefined };
  const saves = {
    isPending: false,
    mutate: () => undefined,
    mutateAsync: async () => ({}),
    reset: () => undefined,
  };
  const row = (e: BankExercise) => ({ id: e.id, values: { name: e.name, measure: e.measure } });
  const hooks = {
    useBank: (query = "") => {
      if (query && !answers) return { ...idle, isPending: true };
      if (query && answers === "fails") return { ...idle, error: new Error("offline") };
      const items = bank.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));
      return { ...idle, data: { items: items.map(row) } };
    },
    useExercises: (ids: string[]) => ({
      ...idle,
      data: { items: bank.filter((e) => ids.includes(e.id)).map(row) },
    }),
    useAddToBank: () => ({
      ...saves,
      mutateAsync: async (name: string) => {
        if (answers !== true) await new Promise<void>((done) => waiting.push(done));
        made.push(name);
        bank.push({ id: `ex_made_${made.length}`, name });
        return { id: `ex_made_${made.length}`, name };
      },
    }),
    useWarmups: () => ({
      ...idle,
      data: { items: warmups.map((w) => ({ id: w.id, values: { name: w.name, content: {} } })) },
    }),
    useProgressionPage: () => ({ ...idle, data: { items: progressions } }),
    usePrograms: () => ({ ...idle, data: { items: [] } }),
    useVersions: () => ({ ...idle, data: { items: [] } }),
    usePhases: () => ({ ...idle, data: { items: [] } }),
    useLibraryFind: () => ({ ...idle, data: { results: [] } }),
    usePublishedVersion: () => idle,
    usePublishOffered: () => false,
    usePublish: () => saves,
    useRestoreVersion: () => saves,
    useSaveWarmup: () => saves,
    useWriteProgression: () => saves,
    useSavePhase: () => saves,
    useDeletePhase: () => saves,
    useLibrarySave: () => saves,
  } as unknown as ProgramPageHooks;
  const edge = { kind: "client", subtitle: null, loads, publish: false } as ProgramEdge;
  const el = document.createElement("div");
  document.body.append(el);
  const root: Root = createRoot(el);
  await act(async () => root.render(<Screen program={program} hooks={hooks} edge={edge} />));
  await settle();

  const words = (node: Element) =>
    node.getAttribute("aria-label") ?? (node.textContent ?? "").trim();
  const button = (name: string) => {
    const named = (what: string) =>
      [...document.querySelectorAll<HTMLElement>(what)].filter((node) => words(node) === name);
    // An open menu is over the rest of the screen: its entry is the one pressed.
    return named("[role^=menuitem]").at(-1) ?? named("button, [role=option]")[0];
  };
  const leave = async (to: HTMLElement | null) => {
    await act(async () => {
      const from = document.activeElement as HTMLElement | null;
      if (to) to.focus();
      else from?.blur();
    });
    await settle();
  };
  return {
    layout: () => program.now,
    made,
    answer: async (yes) => {
      answers = yes;
      const asked = waiting;
      if (yes === true) waiting = [];
      await act(async () => {
        if (yes === true) for (const go of asked) go();
        program.redraw();
      });
      await settle();
    },
    field: (label) => {
      const found = [...document.querySelectorAll("input")].find(
        (node) => node.getAttribute("aria-label") === label,
      );
      if (!found) throw new Error(`no field ${label}: ${document.body.textContent}`);
      return found;
    },
    button,
    press: async (name) => {
      const node = button(name);
      if (!node) throw new Error(`nothing to press says ${name}: ${document.body.textContent}`);
      const menu = node.getAttribute("role")?.startsWith("menuitem");
      const opens = node.getAttribute("aria-haspopup") === "menu";
      await act(async () => {
        const mouse = { bubbles: true, button: 0, pointerType: "mouse" };
        node.dispatchEvent(new PointerEvent("pointerdown", mouse));
        if (opens && !menu) return;
        node.click();
      });
      await settle();
    },
    menu: async (name) => {
      await act(async () => {
        button(name)?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, button: 2 }));
      });
      await settle();
    },
    type: async (field, text) => {
      if (document.activeElement !== field) await leave(field);
      for (const letter of text) {
        await act(async () => {
          const from = field.selectionStart ?? field.value.length;
          const to = field.selectionEnd ?? field.value.length;
          const next = field.value.slice(0, from) + letter + field.value.slice(to);
          field.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, data: letter }));
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
            field,
            next,
          );
          field.setSelectionRange(from + 1, from + 1);
          field.dispatchEvent(new InputEvent("input", { bubbles: true, data: letter }));
        });
      }
    },
    key: async (key, held = {}) => {
      await act(async () => {
        (document.activeElement ?? document.body).dispatchEvent(
          new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
            metaKey: Boolean(held.meta),
            shiftKey: Boolean(held.shift),
          }),
        );
      });
      await settle();
    },
    tab: leave,
    text: () => document.body.textContent ?? "",
    wait: (ms) => act(() => new Promise<void>((done) => void setTimeout(done, ms))),
    close: () => {
      act(() => root.unmount());
      el.remove();
    },
  };
}
