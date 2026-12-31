// What a page was doing when it did not start: helpers.ts's `open` puts this in its error, so the
// job's log says why. The trace holds the same, but only for someone who can download CI's report.
import { readFileSync } from "node:fs";
import type { Page, Request } from "@playwright/test";
import { SERVER_LOG } from "./dev-server.mjs";

const LAST = 30;

interface Watch {
  /** How many pages this tab has opened: a long run in one tab can fill its memory (issue #1397). */
  opened: number;
  /** The open page's requests sent and not answered in full, with when each was sent. */
  waiting: Map<Request, number>;
  /** Navigations, failed requests, error answers, page errors and console errors, in order. */
  events: string[];
}

const watches = new WeakMap<Page, Watch>();

/** Starts noting what `page` asks for and says; a second call for the same page does nothing. */
export function watchPage(page: Page): void {
  if (watches.has(page)) return;
  const watch: Watch = { opened: 0, waiting: new Map(), events: [] };
  watches.set(page, watch);
  const note = (text: string) => {
    const line = text.split("\n", 1)[0]?.slice(0, 300);
    watch.events.push(`${new Date().toISOString().slice(11, 23)} ${line}`);
    if (watch.events.length > LAST) watch.events.shift();
  };
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      watch.opened += 1;
      // The page before is gone, and Playwright reports no end for what it still waited for.
      watch.waiting.clear();
      note(`navigation ${request.url()}`);
    }
    watch.waiting.set(request, Date.now());
  });
  page.on("requestfinished", (request) => watch.waiting.delete(request));
  page.on("requestfailed", (request) => {
    watch.waiting.delete(request);
    note(`failed ${request.method()} ${request.url()}: ${request.failure()?.errorText}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) note(`${response.status()} ${response.url()}`);
  });
  page.on("load", () => note("load"));
  page.on("crash", () => note("the page crashed"));
  page.on("pageerror", (error) => note(`page error: ${error.message || error.name}`));
  page.on("console", (message) => {
    if (message.type() === "error" || message.text().startsWith("[vite]"))
      note(`console ${message.type()}: ${message.text()}`);
  });
}

/** Asks the server for `url` from outside the page: is it the server that is stuck, or the browser? */
async function answerTime(url: string): Promise<string> {
  const from = Date.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000), redirect: "manual" });
    await response.arrayBuffer();
    return `${response.status} in ${Date.now() - from} ms`;
  } catch (error) {
    return `no answer in ${Date.now() - from} ms (${error})`;
  }
}

function serverSaid(): string[] {
  try {
    const lines = readFileSync(SERVER_LOG, "utf8").trimEnd().split("\n");
    // Printed for most requests under e2e, so it would leave room for nothing else.
    return lines.filter((line) => !line.includes("Base URL is not set")).slice(-LAST);
  } catch {
    return ["(no server log)"];
  }
}

/** The report, as text for an error's message. */
export async function pageStartReport(page: Page): Promise<string> {
  const watch = watches.get(page);
  const now = Date.now();
  const waiting = [...(watch?.waiting ?? [])].map(
    ([request, sent]) =>
      `${request.method()} ${request.url()} (${request.resourceType()}, ${now - sent} ms)`,
  );
  const origin = new URL(page.url()).origin;
  const part = (title: string, lines: string[]) =>
    `${title}:\n${(lines.length > 0 ? lines : ["(none)"]).map((l) => `  ${l.slice(0, 400)}`).join("\n")}`;
  return [
    `Pages opened in this tab: ${watch?.opened ?? 0}`,
    part("Requests still waiting", waiting.slice(0, LAST)),
    part("What the page did last", watch?.events ?? []),
    part("The server, asked from outside the page", [
      `/api/health: ${await answerTime(`${origin}/api/health`)}`,
      `/@vite/client: ${await answerTime(`${origin}/@vite/client`)}`,
    ]),
    part("The server's last lines", serverSaid()),
  ].join("\n");
}
