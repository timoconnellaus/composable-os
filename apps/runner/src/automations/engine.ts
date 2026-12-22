// The runner's background work on the queue of our own (stage 68 step 8): per scope (a client's
// schema, its draft's, or a single-client deployment's), the workflow engine that runs
// AutomationWorkflow, and the job kinds the `worker` process hands that scope's due jobs to:
//
// - `automation-event`: the events a change enqueued in its own batch, matched to automations and
//   started as runs (`dispatchAutomationMessages`), then embedded for semantic search;
// - `workflow-slice`: a slice of a workflow instance (the engine's own kind).
//
// `routine-delivery` jobs (a routine's message for the person's assistant thread) have no handler
// here: the app's worker kinds post them into the thread (stage 72 step 3).

import type { AutomationQueueMessage } from "@composable-os/core";
import { AUTOMATION_EVENT_RULES, type JobKind } from "@composable-os/core/queue";
import {
  createWorkflowEngine,
  type Workflow,
  type WorkflowEngine,
  type WorkflowStep,
} from "@composable-os/core/workflows";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { connectionJobKinds } from "../connections/deliver.ts";
import { embedFromEvents } from "../extensions/embeddings.ts";
import { type AutomationRunParams, dispatchAutomationMessages } from "./dispatch.ts";
import { AUTOMATION_WORKFLOW, automationWorkflowDefinition } from "./workflow.ts";

/** Each schema's engine, by its database handle: one per scope a process has run. */
let engines = new WeakMap<object, WorkflowEngine>();

/** What a test may change of the engines it makes. */
export interface EngineTestOptions {
  /** The engines' clock (a test moves time past a sleep without waiting). */
  now?: () => Date;
  /** Wraps the step AutomationWorkflow is handed (a test fails a step on purpose). */
  step?: (step: WorkflowStep) => WorkflowStep;
}

let testOptions: EngineTestOptions = {};

/** For tests: the engines made from now on use `options`; those made before are dropped. */
export function configureAutomationEngines(options: EngineTestOptions = {}): void {
  testOptions = options;
  engines = new WeakMap();
}

/** The workflow engine over `env`'s schema, running AutomationWorkflow. */
export function automationEngine(env: Env): WorkflowEngine {
  let engine = engines.get(env.DB);
  if (!engine) {
    const definition = automationWorkflowDefinition(env);
    const wrap = testOptions.step;
    engine = createWorkflowEngine({
      db: env.DB,
      clientId: jobScopeOf(env),
      workflows: [
        (wrap
          ? {
              ...definition,
              run: (event: Parameters<typeof definition.run>[0], step: WorkflowStep) =>
                definition.run(event, wrap(step)),
            }
          : definition) as never,
      ],
      ...(testOptions.now ? { now: testOptions.now } : {}),
    });
    engines.set(env.DB, engine);
  }
  return engine;
}

/** AutomationWorkflow's binding in `env`'s schema: create, createBatch, get. */
export function automationWorkflow(env: Env): Workflow<AutomationRunParams> {
  return automationEngine(env).workflow<AutomationRunParams>(AUTOMATION_WORKFLOW);
}

/** The automation events kind: a batch of events matched and started, then embedded. */
export function automationEventKind(env: Env): JobKind<AutomationQueueMessage> {
  return {
    ...AUTOMATION_EVENT_RULES,
    async handle(batch) {
      const messages = batch.jobs.map((job) => job.payload);
      await dispatchAutomationMessages(env, messages);
      // Semantic search: embed the records these events changed (ADR 0154). Never throws.
      await embedFromEvents(env, messages);
    },
  };
}

/** The job kinds the runner handles in `env`'s schema. */
export function runnerJobKinds(env: Env): JobKind<never>[] {
  return [
    automationEventKind(env) as JobKind<never>,
    automationEngine(env).kind,
    // Connections' inbound events and wake-ups (stage 73).
    ...connectionJobKinds(env),
  ];
}
