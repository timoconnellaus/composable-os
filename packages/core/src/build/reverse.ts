// How each builder tool's change is undone once live (stage 87, ADR 1090 decision 22): the
// `build` declarations the screen operations carry (views and dashboards) are made here, so each
// kind of reverse is written once. A change is published by replaying it on live as the person publishing; just
// before it is replayed, its reverse reads what it is about to replace (`earlier`), and after it
// applied, `undo` gives the call that puts that back. History's "go back" is a draft of those.
import type { BuildLabel, BuildRead, BuildTool, BuildUndo } from "../operation.ts";

type Values = Record<string, unknown>;

function asObject(value: unknown): Values {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Values) : {};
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
