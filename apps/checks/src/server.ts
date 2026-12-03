// The checks sandbox's server (stage 87 step 4, ADR 1092): the process the checks container runs
// (bundled to bundle/server.mjs by scripts/build.mjs), and what `pnpm --filter @composable-os/checks
// dev` starts on a developer's machine. One route:
//
//   POST /run   { extensions: [{ id, files }] }  ->  { tests, screens, ms }
//   GET  /      "ok" (the container's readiness check)
//
// One run at a time: a second waits for the first, so two runs never share the CPU of a small
// container or see each other's folders while they run. Each run is a job process of its own,
// killed with everything it started at its deadline (supervise.ts). A request whose caller has
// gone (the runner's own timeout) is cancelled: a waiting one never starts, a running one is
// killed. The server never runs an extension's code: it only reads the request and the answer.
import { createServer } from "node:http";
import { badRequest, type SandboxExtension } from "./run.ts";
import { RunCancelled, runChecks } from "./supervise.ts";

/** Largest request accepted: an extension's files are source text, never this large. */
const MAX_BODY = 8 * 1024 * 1024;

const port = Number(process.env.PORT ?? 8080);
let queue: Promise<unknown> = Promise.resolve();

function serialised<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

const server = createServer((req, res) => {
  const answer = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "GET" && (req.url === "/" || req.url === "/health")) {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }
  if (req.method !== "POST" || req.url !== "/run") {
    answer(404, { error: "POST /run" });
    return;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  req.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_BODY) {
      answer(413, { error: "The request is too large" });
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on("end", () => {
    if (res.writableEnded) return;
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      answer(400, { error: "The body is not JSON" });
      return;
    }
    const bad = badRequest(body);
    if (bad) {
      answer(400, { error: `Not a checks request: ${bad}` });
      return;
    }
    const { extensions } = body as { extensions: SandboxExtension[] };
    const cancel = new AbortController();
    res.on("close", () => {
      if (!res.writableFinished) cancel.abort();
    });
    serialised(() => runChecks(extensions, { signal: cancel.signal })).then(
      (result) => answer(200, result),
      (error: unknown) => {
        if (error instanceof RunCancelled || res.destroyed) return;
        answer(500, { error: error instanceof Error ? error.message : String(error) });
      },
    );
  });
});

server.listen(port, () => {
  console.log(`checks sandbox: listening on ${port}`);
});
