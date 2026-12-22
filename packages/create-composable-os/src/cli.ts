// Entry point for `cos` (stage 24: one command; `npm create composable-os` is src/create.ts).
import { Redactor, terminalIo } from "./io.ts";

const redactor = new Redactor();

if (process.argv[2] === "review") {
  // `cos review` (stage 105 step 4) loads only its own chunk: its Claude Code hooks run after every
  // tool call. It keeps a connection to the host open, so it exits as soon as its output is
  // written.
  const { runReview } = await import("./review/run.ts");
  const code = await runReview(process.argv.slice(3), {
    io: terminalIo(redactor),
    env: process.env,
    ...(process.argv[1] ? { script: process.argv[1] } : {}),
  });
  const flushed = (stream: NodeJS.WriteStream) =>
    new Promise<void>((done) => stream.write("", () => done()));
  await Promise.all([flushed(process.stdout), flushed(process.stderr)]);
  process.exit(code);
}

const { ghAvailable, ghVerifier } = await import("./gh.ts");
const { runCli } = await import("./main.ts");
const code = await runCli(process.argv.slice(2), {
  io: terminalIo(redactor),
  redactor,
  env: process.env,
  ghVerifier: (await ghAvailable()) ? ghVerifier : null,
});
process.exitCode = code;
