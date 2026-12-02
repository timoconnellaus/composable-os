// The workbench's API, served by its dev server: the shell reads every part's status and its
// comments, and the owner's comments, replies, closings and reopenings are written to the
// committed review files (store.mjs). The agent works through the command, which reads the same
// files.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
// @ts-expect-error: a plain ES module, shared with the command (bin/workbench.mjs).
import * as store from "./store.mjs";

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

function send(res: ServerResponse, status: number, value: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(value));
}

export function workbenchApi(_root: string): Plugin {
  return {
    name: "workbench-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://workbench");
        if (!url.pathname.startsWith("/api/")) return next();
        // A picture of the media library (`/api/media/<id>`, as the app's parts draw one): a
        // placeholder of its own colour, so a picker or an image field draws without the host.
        if (url.pathname.startsWith("/api/media/") && req.method === "GET") {
          const id = decodeURIComponent(url.pathname.slice("/api/media/".length));
          let hash = 0;
          for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) % 360;
          res.statusCode = 200;
          res.setHeader("content-type", "image/svg+xml");
          res.setHeader("cache-control", "no-store");
          return res.end(
            `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="hsl(${(hash * 137) % 360} 45% 62%)"/><circle cx="110" cy="95" r="32" fill="hsl(${(hash * 137) % 360} 45% 82%)"/><path d="M0 240 L120 140 L190 200 L240 160 L320 230 L320 240 Z" fill="hsl(${(hash * 137) % 360} 40% 40%)"/></svg>`,
          );
        }
        try {
          const part = url.searchParams.get("part") ?? "";
          const thread = url.searchParams.get("thread") ?? "";
          if (url.pathname === "/api/status" && req.method === "GET")
            return send(res, 200, { parts: store.allStatus(), review: store.readReview() });
          if (url.pathname === "/api/conversation" && req.method === "GET")
            return send(res, 200, {
              review: store.readReview(),
              messages: store.conversation(),
            });
          if (url.pathname === "/api/threads" && req.method === "GET") {
            if (!store.validPart(part)) return send(res, 400, { error: "part" });
            return send(res, 200, { threads: store.readThreads(part) });
          }
          if (url.pathname === "/api/threads" && req.method === "POST") {
            if (!store.validPart(part)) return send(res, 400, { error: "part" });
            const input = await body(req);
            if (typeof input.text !== "string" || !input.text.trim())
              return send(res, 400, { error: "text" });
            return send(res, 200, { thread: store.addThread(part, input) });
          }
          if (url.pathname === "/api/messages" && req.method === "POST") {
            const input = await body(req);
            if (typeof input.text !== "string" || !input.text.trim())
              return send(res, 400, { error: "text" });
            if (thread)
              return send(res, 200, { thread: store.addMessage(thread, "owner", input.text) });
            store.addReviewMessage(input.text);
            return send(res, 200, { ok: true });
          }
          if (url.pathname === "/api/state" && req.method === "POST") {
            const input = await body(req);
            if (input.state !== "closed" && input.state !== "open")
              return send(res, 400, { error: "state" });
            return send(res, 200, { thread: store.setState(thread, "owner", input.state) });
          }
          return send(res, 404, { error: "not found" });
        } catch (error) {
          return send(res, 500, { error: error instanceof Error ? error.message : String(error) });
        }
      });
      // A scenario, record or review file changed on disk (the agent's command wrote it): the
      // shell refetches.
      server.watcher.add([`${store.WORKBENCH}/records`, `${store.WORKBENCH}/review`]);
      const changed = (file: string) => {
        if (/\/(records|review)\/.*\.json$/.test(file))
          server.ws.send({ type: "custom", event: "workbench:changed", data: { file } });
      };
      server.watcher.on("change", changed);
      server.watcher.on("add", changed);
    },
  };
}
