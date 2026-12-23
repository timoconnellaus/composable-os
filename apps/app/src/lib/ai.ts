// Whether AI is on here (ADR 1800), as the session says it (`getSession`'s `ai`, from COS_AI). The
// screens hide every way into AI with this; the server refuses the same whatever they show.
import { notFound, useRouteContext } from "@tanstack/react-router";

export function useAiOn(): boolean {
  return useRouteContext({ from: "/_app" }).ai;
}

/** `beforeLoad` of a page that is only about AI: not found while it is off. */
export function onlyWithAi({ context }: { context: { ai: boolean } }): void {
  if (!context.ai) throw notFound();
}
