// A stand-in for the UI's one server function, which needs TanStack Start's build. Tests that render
// components (a2ui-cards.test.tsx) never call it: there is no browser to call it from. A test of
// code that calls operations (act.test.ts) answers them itself with `answerOperations`.

type Call = { name: string; input: Record<string, unknown> };
type Answer = (call: Call) => Promise<unknown> | unknown;

let answer: Answer | null = null;

/** Answers every operation call with `fn` (its result, `{ ok, data }` or `{ ok: false, error }`). */
export function answerOperations(fn: Answer | null): void {
  answer = fn;
}

export async function callOperation(args?: { data: Call }): Promise<never> {
  if (answer && args) return (await answer(args.data)) as never;
  throw new Error("No operations in a render test");
}
