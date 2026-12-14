// `cloudflare:workflows` on the Node host (stage 68 step 7): the runner's AutomationWorkflow imports
// its error at load. Nothing on the Node host runs a Cloudflare Workflow; stage 68 step 8 moves
// AutomationWorkflow onto the engine (step 6) and this stand-in goes.
export class NonRetryableError extends Error {
  constructor(message: string, name?: string) {
    super(message);
    this.name = name ?? "NonRetryableError";
  }
}
