// Doing an object's declared action on one record (stage 86 Part F, ADR 1080 decision 3): a tool
// of its pack (`x.<pack>.<tool>`, as a record page's buttons call it) or a state move
// (`record.update` from the state it was read in). How it is undone follows the declaration: a
// final one is held five seconds (U20), a reversible one is undone by its reverse move or tool,
// as `RowAction` takes it. The host refuses what the person may not do; nothing here decides it.
import type { ActAction } from "@composable-os/sdk";
import type { RowActionUndo } from "@composable-os/ui/components/row-action";
import { callOperation } from "#/server/call-operation";
import { currentGlossary, errorWords } from "../../messages/index.ts";
import { callOp, OperationCallError } from "./operations.ts";
import type { ObjectInfo } from "./schema.ts";
import { choiceLabel, keyWords, queueField } from "./slice-map.ts";

interface Move {
  from: string | readonly string[];
  to: string;
  by: readonly string[];
  final?: boolean;
}

function statesOf(info: Pick<ObjectInfo, "states">): { field: string; moves: Move[] } | null {
  const states = info.states as { field?: string; moves?: Move[] } | null;
  return states?.field ? { field: states.field, moves: states.moves ?? [] } : null;
}

const fromIncludes = (move: Move, state: string) =>
  typeof move.from === "string" ? move.from === state : move.from.includes(state);

/** The record a declared action is done on: its id and the values it was read with. */
export interface ActRecord {
  id: string;
  values: Record<string, unknown>;
}

/** One declared action, ready for `RowAction` or a sheet's button. */
export interface Runnable {
  /** Its words: the action's own label, else its tool's or target state's in words. */
  label: string;
  /** Does it, with the sheet's values for a tool's inputs or a move's fields. */
  run: (values?: Record<string, unknown>) => Promise<void>;
  /** How it is undone; none: made at once with nothing to undo. */
  undo: RowActionUndo | undefined;
}

/**
 * A tool's answer that says it did nothing (`moved: false`, the Shop's), as a refusal: in the
 * pack's words when the answer names a key of its message file (`key`, `params`, stage 86 Part
 * H), else its English `message`.
 */
function refusedBy(data: unknown, pack?: string): Error | null {
  const answer = data as {
    moved?: unknown;
    message?: unknown;
    key?: unknown;
    params?: unknown;
  } | null;
  if (answer && answer.moved === false) {
    const words =
      pack && typeof answer.key === "string"
        ? errorWords(
            `${pack}.${answer.key}`,
            answer.params && typeof answer.params === "object"
              ? (answer.params as Readonly<Record<string, string | number>>)
              : undefined,
            currentGlossary(),
          )
        : null;
    return new Error(words ?? (typeof answer.message === "string" ? answer.message : ""));
  }
  return null;
}

async function callTool(
  info: Pick<ObjectInfo, "name" | "extension">,
  tool: string,
  recordInput: string | undefined,
  id: string,
  input: Record<string, unknown> = {},
): Promise<void> {
  const pack = info.extension ?? info.name.split(".")[0] ?? "";
  const short = info.name.split(".")[1] ?? info.name;
  const name = `x.${pack}.${tool}`;
  const result = await callOperation({
    data: { name, input: { ...input, [recordInput ?? `${short}Id`]: id } },
  });
  if (!result.ok) throw new OperationCallError(result.error);
  const refused = refusedBy(result.data, pack);
  if (refused) throw refused;
}

async function moveTo(
  info: Pick<ObjectInfo, "name">,
  id: string,
  field: string,
  to: string,
  from: string | null,
  values: Record<string, unknown> = {},
): Promise<void> {
  await callOp("record.update", {
    object: info.name,
    id,
    ...(from ? { from } : {}),
    values: { ...values, [field]: to },
  });
}

/**
 * `action` on `record`, as a `Runnable`. `written` runs after every write and undo (the caller
 * refetches what it shows). A sheet's field values go to a tool under their input names
 * (`input`, else the field's own name), or with a move as the record's fields.
 */
export function runnable(
  action: ActAction,
  info: Pick<ObjectInfo, "name" | "extension" | "states" | "fields" | "queue">,
  record: ActRecord,
  written: () => Promise<void> | void,
  input: Readonly<Record<string, string>> = {},
): Runnable {
  const states = statesOf(info);
  const field = states?.field ?? queueField({ queue: info.queue, states: info.states });
  const current = field ? record.values[field] : undefined;
  const at = typeof current === "string" ? current : null;
  const renamed = (values: Record<string, unknown> = {}) =>
    Object.fromEntries(Object.entries(values).map(([k, v]) => [input[k] ?? k, v]));
  const after = async () => {
    await written();
  };

  if ("move" in action) {
    const target = action.move;
    const move = states?.moves.find((m) => m.to === target && (!at || fromIncludes(m, at)));
    const reverse =
      at &&
      states?.moves.find((m) => m.to === at && fromIncludes(m, target) && m.by.includes("staff"));
    const stateField = states?.field ?? field ?? "state";
    const label =
      action.label ??
      choiceLabel(
        info.fields.find((f) => f.name === stateField),
        target,
      );
    return {
      label,
      run: async (values) => {
        await moveTo(info, record.id, stateField, target, at, values);
        await after();
      },
      undo: move?.final
        ? { kind: "hold" }
        : reverse && at
          ? {
              kind: "reverse",
              run: async () => {
                await moveTo(info, record.id, stateField, at, target);
                await after();
              },
            }
          : undefined,
    };
  }

  const label = action.label ?? keyWords(action.tool);
  const undo = action.undo;
  return {
    label,
    run: async (values) => {
      // What the declaration always gives it (`with`) comes after: a sheet never overrides it.
      await callTool(info, action.tool, action.record, record.id, {
        ...renamed(values),
        ...(action.with ?? {}),
      });
      await after();
    },
    undo: action.final
      ? { kind: "hold" }
      : undo && "tool" in undo
        ? {
            kind: "reverse",
            run: async () => {
              await callTool(info, undo.tool, undo.record, record.id);
              await after();
            },
          }
        : undo && "move" in undo && field
          ? {
              kind: "reverse",
              run: async () => {
                await moveTo(info, record.id, states?.field ?? field, undo.move, null);
                await after();
              },
            }
          : undefined,
  };
}
