// What the client commands call for the operator's actions (ADR 0618): on AWS the operator process
// on the fleet's box, through SSM (aws-clients.ts, packages/release aws/operator.ts); in the tests a
// stand-in.
/** What the commands call: the operator's Worker, or a test's stand-in. */
export interface Operator {
  op<T = Record<string, unknown>>(action: string, body?: Record<string, unknown>): Promise<T>;
  putFile(client: string, key: string, bytes: Uint8Array, contentType?: string): Promise<void>;
  getExport(path: string): Promise<Uint8Array>;
  /**
   * Takes the operator's session for this command before it changes anything (session.ts), so a
   * command refused because another holds it has written nothing. Absent on a test's stand-in.
   */
  claim?(): Promise<void>;
}
