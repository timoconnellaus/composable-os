#!/usr/bin/env node
// The Node host's entry (stage 68 step 7, ADR 1310): one image, a role per process. This is the one
// module that reads the process environment (scripts/check-module-env.mjs): it reads it once,
// hands it to the built server (`vite build`: dist/server/server.js, the app and the runner in one
// bundle), starts the host in the role COS_ROLE names (`web`, `worker`, `all` or `connections`, the
// process that alone holds provider credentials and serves COS_CONNECTIONS_SOCKET), and on SIGTERM
// finishes what it holds for up to 30 seconds, then exits.
//
//   COS_ROLE=all DATABASE_URL=postgres://… node apps/app/node/main.mjs
import { fileURLToPath } from "node:url";

const server = await import(new URL("../dist/server/server.js", import.meta.url).href);

let settings;
try {
  settings = server.readSettings(process.env);
} catch (error) {
  console.error(`cos-host: ${error.message}`);
  process.exit(1);
}
const host = server.startHost({
  ...settings,
  // The thread that makes members' pictures again (stage 150), beside the server in the build.
  pictures: {
    worker: fileURLToPath(new URL("../dist/server/pictures/worker.js", import.meta.url)),
    wasm: fileURLToPath(new URL("../dist/server/pictures/magick.wasm", import.meta.url)),
  },
});
const web = server.servesHttp(settings.role)
  ? await server.serveHost(host, {
      clientDir: fileURLToPath(new URL("../dist/client", import.meta.url)),
    })
  : null;
server.shutDownOnSignal(host, web);
console.log(
  `cos-host: ${settings.role}${web ? ` on http://${web.address.host}:${web.address.port}` : ""}`,
);
