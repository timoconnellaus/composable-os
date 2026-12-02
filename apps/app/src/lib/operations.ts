// Typed client for calling operations from the UI:
//
//   const person = await callOp("person.create", { givenName: "Ada" });
//   //    ^? Person — input and output types come from the operation's zod schemas.
//
// Errors are thrown as OperationCallError with the pipeline's stable `code` (forbidden,
// invalid_input, conflict, not_found, denied, review_not_supported, ...). An error with a key the
// app's message files hold reads in their words (stage 86 Part H).
import type {
  CoreInput,
  CoreOperationName,
  CoreOutput,
  OperationErrorCode,
} from "@composable-os/core";
import { callOperation } from "#/server/call-operation";
import { currentGlossary, errorWords } from "../../messages/index.ts";

export class OperationCallError extends Error {
  override name = "OperationCallError";
  readonly code: OperationErrorCode;
  readonly details: unknown;
  /** Its words' key and parameters (stage 86 Part H), when the host sent them. */
  readonly key: string | undefined;
  readonly params: Readonly<Record<string, string | number>> | undefined;
  /** The host's English message, which the model reads; `message` is what a person reads. */
  readonly hostMessage: string;

  constructor(error: {
    code: OperationErrorCode;
    message: string;
    key?: string;
    params?: Readonly<Record<string, string | number>>;
    details?: unknown;
  }) {
    // A key the app knows reads in its message file's words; any other error keeps the host's.
    super(errorWords(error.key, error.params, currentGlossary()) ?? error.message);
    this.code = error.code;
    this.details = error.details;
    this.key = error.key;
    this.params = error.params;
    this.hostMessage = error.message;
  }
}

export async function callOp<N extends CoreOperationName>(
  name: N,
  input: CoreInput<N>,
): Promise<CoreOutput<N>> {
  const result = await callOperation({ data: { name, input } });
  if (!result.ok) throw new OperationCallError(result.error);
  return result.data as CoreOutput<N>;
}
