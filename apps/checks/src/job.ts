// One run of the checks (stage 87 step 4, ADR 1092), in a process of its own: the server starts
// it in a process group of its own for each request and kills that group when the run ends,
// passes its deadline or is cancelled (supervise.ts), so nothing the run started outlives it.
//
// Reads `{ tag, workRoot, extensions }` from stdin (the server removes `workRoot` after the run,
// however it ended). Writes `<tag> started <id>` as each extension's checks
// start and `<tag> answer <json>` at the end, one line each; the server reads only lines with its
// tag. Bundled to bundle/job.mjs by scripts/build.mjs.
import { checkExtensions, type SandboxExtension } from "./run.ts";

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
const { tag, workRoot, extensions } = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
  tag: string;
  workRoot: string;
  extensions: SandboxExtension[];
};
const answer = await checkExtensions(extensions, {
  workRoot,
  started: (id) => process.stdout.write(`${tag} started ${id}\n`),
});
process.stdout.write(`${tag} answer ${JSON.stringify(answer)}\n`, () => process.exit(0));
