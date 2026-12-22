// One live read's collector (stage 83 step 1, ADR 1030): what an adapter passes in a call's
// context (`ctx.live`) to learn what the read named and who it was made as, so it can answer with
// a ticket. The pipeline fills it; nothing else does. A call without one answers no ticket: an
// operation's `ctx.live.watch` is still checked, and then does nothing.

import { ValidationError } from "../errors.ts";
import type { Principal } from "../principals.ts";
import type { LiveCaller } from "./ticket.ts";
import { LIVE_TOPICS_MAX, liveTopic, liveWatchProblem, screenTopic } from "./topics.ts";

export interface LiveRead {
  /** Set by the pipeline from the call's principal: none for the public. */
  caller?: LiveCaller;
  /** The session the adapter knows the call came with (a staff app's), carried into the ticket. */
  session?: string;
  /** The topics the read named, in order. */
  topics: Set<string>;
}

/** A fresh collector for one call. */
export function liveRead(session?: string): LiveRead {
  return { topics: new Set(), ...(session ? { session } : {}) };
}

/** What a handler's `ctx.live` is (HandlerContext.live). */
export interface LiveHandle {
  /**
   * Names a topic this read's answer depends on: `object`'s declared live `field` holding
   * `value`. Refused (an error) unless the operation declares `live: true` and the object declares
   * the field.
   */
  watch(object: string, field: string, value: string): void;
  /**
   * Host code only (`screen.show`, `screen.select`): topics this call changed that are no record's
   * live field (a screen's showing), announced in its own batch as its records' topics are.
   */
  relay(topics: readonly string[]): void;
  /**
   * Host code only (`screen.current`, stage 83 step 4): names the topic of a screen's showing,
   * which `screen.show` and `screen.select` announce. A screen is a device, not a record, so its
   * topic is declared here rather than by an object's live field.
   */
  watchScreen(deviceId: string): void;
}

/** The caller a ticket names for `principal`, or none (the public, a practitioner). */
export function liveCallerOf(principal: Principal, session?: string): LiveCaller | undefined {
  switch (principal.kind) {
    case "staff":
      return { kind: "staff", id: principal.userId, ...(session ? { session } : {}) };
    case "customer":
      return { kind: "customer", id: principal.customerId, ...(session ? { session } : {}) };
    case "device":
      return { kind: "device", id: principal.deviceId };
    default:
      return undefined;
  }
}

/** The handle a handler is given; `relayed` collects what `relay` is handed. */
export function liveHandle(input: {
  operation: string;
  live: boolean;
  read: LiveRead | undefined;
  relayed: string[];
}): LiveHandle {
  return {
    watch(object, field, value) {
      if (!input.live) {
        throw new ValidationError(
          `${input.operation} does not declare live: true, so it cannot watch ${object}.${field}`,
        );
      }
      const problem = liveWatchProblem(object, field, value);
      if (problem) throw new ValidationError(problem);
      const topics = input.read?.topics;
      if (topics && topics.size < LIVE_TOPICS_MAX)
        topics.add(liveTopic(object, field, String(value)));
    },
    relay(topics) {
      input.relayed.push(...topics);
    },
    watchScreen(deviceId) {
      if (!input.live) {
        throw new ValidationError(`${input.operation} does not declare live: true`);
      }
      const topics = input.read?.topics;
      if (topics && topics.size < LIVE_TOPICS_MAX) topics.add(screenTopic(deviceId));
    },
  };
}
