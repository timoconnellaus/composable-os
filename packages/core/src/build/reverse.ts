// How each builder tool's change is undone once live (stage 87, ADR 1090 decision 22): the
// `build` declarations the operations carry are made here, so the three kinds of reverse are
// written once. A change is published by replaying it on live as the person publishing; just
// before it is replayed, its reverse reads what it is about to replace (`earlier`), and after it
// applied, `undo` gives the call that puts that back. History's "go back" is a draft of those.
import type { BuildLabel, BuildRead, BuildTool, BuildUndo } from "../operation.ts";

type Values = Record<string, unknown>;

function asObject(value: unknown): Values {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Values) : {};
}

/** The keys of `values` as `from` holds them, null for one it lacks (null resets or clears). */
export function earlierValues(values: Values, from: unknown): Values {
  const held = asObject(from);
  return Object.fromEntries(Object.keys(values).map((key) => [key, held[key] ?? null]));
}

/** Plain words for a value in a change's line: short text, a yes or no, or "a value". */
export function wordsFor(value: unknown): string {
  if (value === null || value === undefined || value === "") return "none";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (value.startsWith("data:")) return "an image";
    return value.length > 60 ? `${value.slice(0, 57)}…` : value;
  }
  return "changed";
}

/** A field name as words: `orgName` → "org name", `x_deals.stage` → "stage". */
export function fieldWords(name: string): string {
  const last = name.split(".").pop() ?? name;
  return last
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();
}

/** "Name: value; other: value" for a set of values. */
export function valuesWords(values: Values, names: Record<string, string> = {}): string {
  const parts = Object.entries(values).map(([key, value]) => {
    const name = names[key] ?? fieldWords(key);
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${wordsFor(value)}`;
  });
  return parts.join("; ") || "No change";
}

/**
 * A setting (ADR 1090, Part F): the earlier value, read on live at Publish, is what the same
 * operation is called with to undo it. `read` names the read and its input; `values` picks the
 * values the change set, and `input` makes the reverse input from the earlier ones.
 */
export function settingTool<In, Out>(options: {
  operation: string;
  label?: BuildLabel;
  read: { operation: string; input: (input: In) => unknown; pick?: (read: unknown) => unknown };
  values: (input: In) => Values;
  input: (input: In, earlier: Values) => unknown;
  words: (input: In) => string;
}): BuildTool<In, Out> {
  return {
    label: options.label ?? "Setting",
    words: options.words,
    reverse: {
      kind: "setting",
      operations: [options.operation],
      async earlier(input: In, read: BuildRead) {
        const answer = await read(options.read.operation, options.read.input(input));
        return earlierValues(options.values(input), options.read.pick?.(answer) ?? answer);
      },
      undo(input: In, _output: Out, earlier: unknown): BuildUndo {
        return { operation: options.operation, input: options.input(input, asObject(earlier)) };
      },
    },
  };
}

interface RecordInput {
  object: string;
  id?: string;
  values?: Values;
}

/**
 * A record of a pack's own object (`record.create`, `update`, `delete`, `restore`): the reverse
 * is computed from the change. A made record goes to the Trash; an update sets the fields it
 * changed back to the values it replaced; a deleted record is restored, a restored one deleted.
 */
export function recordTool(
  action: "create" | "update" | "delete" | "restore",
): BuildTool<RecordInput, unknown> {
  const what = (input: RecordInput) => input.object.split(".").pop() ?? input.object;
  return {
    label: "Record",
    words: (input) => {
      const name = what(input);
      if (action === "create") return `New ${name}: ${valuesWords(input.values ?? {})}`;
      if (action === "update") return `Changed a ${name}: ${valuesWords(input.values ?? {})}`;
      if (action === "delete") return `Moved a ${name} to the Trash`;
      return `Restored a ${name} from the Trash`;
    },
    reverse: {
      kind: "record",
      operations:
        action === "create" || action === "restore"
          ? ["record.delete"]
          : action === "update"
            ? ["record.update"]
            : ["record.restore"],
      ...(action === "update"
        ? {
            async earlier(input: RecordInput, read: BuildRead) {
              const record = await read("record.get", { object: input.object, id: input.id });
              return earlierValues(input.values ?? {}, asObject(record).values);
            },
          }
        : {}),
      undo(input: RecordInput, output: unknown, earlier: unknown): BuildUndo | null {
        const id = input.id ?? (asObject(output).id as string | undefined);
        if (!id) return null;
        if (action === "create" || action === "restore") {
          return { operation: "record.delete", input: { object: input.object, id } };
        }
        if (action === "delete") {
          return { operation: "record.restore", input: { object: input.object, id } };
        }
        return { operation: "record.update", input: { object: input.object, id, values: earlier } };
      },
    },
  };
}

/**
 * A thing made by one operation and removed by another (a view, a dashboard, a journey): its
 * reverse is the named operation, called with the id the change made.
 */
export function madeTool<In, Out>(options: {
  label: BuildLabel;
  remove: string;
  words: (input: In) => string;
}): BuildTool<In, Out> {
  return {
    label: options.label,
    words: options.words,
    reverse: {
      kind: "operation",
      operations: [options.remove],
      undo(_input: In, output: Out): BuildUndo | null {
        const id = asObject(output).id;
        return typeof id === "string" ? { operation: options.remove, input: { id } } : null;
      },
    },
  };
}

/**
 * A thing changed in place by its own update (a view, a dashboard, a journey's working copy):
 * the reverse is the same update with what the thing held before, read by `read` at Publish.
 */
export function changedTool<In extends { id: string }, Out>(options: {
  label: BuildLabel;
  operation: string;
  read: string;
  /** The update's input that puts the earlier thing back. */
  input: (earlier: Values, input: In) => Values;
  words: (input: In) => string;
}): BuildTool<In, Out> {
  return {
    label: options.label,
    words: options.words,
    reverse: {
      kind: "operation",
      operations: [options.operation],
      earlier: (input: In, read: BuildRead) => read(options.read, { id: input.id }),
      undo(input: In, _output: Out, earlier: unknown): BuildUndo {
        return {
          operation: options.operation,
          input: { id: input.id, ...options.input(asObject(earlier), input) },
        };
      },
    },
  };
}

/**
 * A thing removed for good (a view, a dashboard): the reverse makes it again from what it held,
 * read at Publish. It comes back with a new id.
 */
export function removedTool<In extends { id: string }, Out>(options: {
  label: BuildLabel;
  create: string;
  read: string;
  input: (earlier: Values) => Values;
  words: (input: In) => string;
}): BuildTool<In, Out> {
  return {
    label: options.label,
    words: options.words,
    reverse: {
      kind: "operation",
      operations: [options.create],
      earlier: (input: In, read: BuildRead) => read(options.read, { id: input.id }),
      undo(_input: In, _output: Out, earlier: unknown): BuildUndo {
        return { operation: options.create, input: options.input(asObject(earlier)) };
      },
    },
  };
}
