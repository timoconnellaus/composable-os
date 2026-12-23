// ADR 1800: a part of a screen that is only a way into AI is not drawn while AI is off. The menu
// and the assistant's own pages are left out by the host and the routes (ai-switch.test.ts).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecordSummaryCard } from "../src/components/ai/summary.tsx";
import { MeetingPrepButton } from "../src/components/ai/timeline-ai.tsx";
import { onlyWithAi } from "../src/lib/ai.ts";

const session = vi.hoisted(() => ({ ai: true }));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useRouteContext: () => session,
}));

const draw = (part: ReactElement) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>{part}</QueryClientProvider>,
  );

describe("the ways into AI on a record", () => {
  beforeEach(() => {
    session.ai = true;
  });

  it.each([
    ["the AI summary", <RecordSummaryCard key="s" object="person" id="p1" />, "record-summary"],
    ["a meeting's prep brief", <MeetingPrepButton key="m" id="a1" subject="Review" />, "<button"],
  ])("%s is drawn with AI on and not with it off", (_name, part, mark) => {
    expect(draw(part)).toContain(mark);
    session.ai = false;
    expect(draw(part)).toBe("");
  });

  it("a page that is only about AI is not found with AI off", () => {
    expect(() => onlyWithAi({ context: { ai: true } })).not.toThrow();
    let thrown: unknown;
    try {
      onlyWithAi({ context: { ai: false } });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ isNotFound: true });
  });
});
