// The app's one door to the server (`#/server/call-operation`), answered by the scenario being
// drawn: each operation its scenario names gives that answer; any other fails the way a server
// refusal does, so a frame shows an error rather than pretending. An answer may be a function of
// the input, may throw (an `OperationError`, to draw the failure), or may be `pending()` (a load
// that never finishes, to draw loading).
import type { OperationErrorCode } from "../../../../packages/core/src/errors.ts";

type Answer = unknown | ((input: unknown) => unknown);

let answers: Record<string, Answer> = {};

export function setAnswers(next: Record<string, Answer>): void {
  answers = next;
}

const PENDING = Symbol("pending");
let waitingForever = 0;
/** How many calls were answered `pending()`: loads the frame does not wait for to settle. */
export function forever(): number {
  return waitingForever;
}
/** An answer that never arrives: the part stays loading. */
export function pending(): unknown {
  return PENDING;
}

/** A failure as the server reports it. */
export class OperationError {
  constructor(
    readonly code: OperationErrorCode,
    readonly message: string,
  ) {}
}

type Result =
  | { ok: true; data: unknown }
  | { ok: false; error: { code: OperationErrorCode; message: string } };

export async function callOperation({
  data,
}: {
  data: { name: string; input: unknown };
}): Promise<Result> {
  const g = globalThis as { __workbenchCalls?: string[] };
  g.__workbenchCalls ??= [];
  g.__workbenchCalls.push(data.name);
  if (!(data.name in answers)) {
    console.warn(`workbench: no answer for ${data.name}`, data.input);
    return {
      ok: false,
      error: {
        code: "not_found" as const,
        message: `The scenario does not answer ${data.name}`,
      },
    };
  }
  const a = answers[data.name];
  try {
    const value =
      typeof a === "function" ? await (a as (input: unknown) => unknown)(data.input) : a;
    if (value === PENDING) {
      waitingForever++;
      return new Promise(() => {});
    }
    if (value instanceof OperationError)
      return { ok: false, error: { code: value.code, message: value.message } };
    return { ok: true, data: value };
  } catch (error) {
    if (error instanceof OperationError)
      return { ok: false, error: { code: error.code, message: error.message } };
    throw error;
  }
}
