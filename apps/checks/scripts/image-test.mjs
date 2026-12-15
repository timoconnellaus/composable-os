#!/usr/bin/env node
// Builds the checks image from the checkout and proves it as the checks function (stage 87 step 4,
// ADR 1092; stage 69 step 8, ADR 1310 decision 26). The container runs as Lambda runs a function:
// no network (`--network none`, as the sandbox subnets have no route out), a read-only filesystem
// but /tmp, and a user that owns nothing in the image. Inside it, a stand-in for Lambda's Runtime
// API and for the host's door start the image's command (bundle/lambda.mjs) once per check run, as
// Lambda would, and it must:
//
// - pass a tested extension, refuse a tool no test names, and fail a test that reaches the internet;
// - answer each run through the door and exit after it (no environment serves a second run);
// - show a run nothing a run before it left in /tmp (a marker one run's test writes, the next looks
//   for);
// - leave the checkout and its toolchain unwritable, and reach no address outside.
//
// Built from the tracked files only (build-image.mjs). Run by the release workflow for each release,
// and by hand:
//
//   pnpm --filter @composable-os/checks image:test            build, then test
//   pnpm --filter @composable-os/checks image:test --no-build  test the image already built
//
// CHECKS_IMAGE names the image (default cos-checks:test); CHECKS_PLATFORM builds and runs it for
// another platform than the machine's (release.yml: linux/arm64, the function's, under emulation).
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  contractOnlyTest,
  fetchingTest,
  projectsDeclares,
  projectsIndex,
  projectsTest,
} from "../test/fixtures.ts";
import { buildImage } from "./build-image.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const tag = process.env.CHECKS_IMAGE ?? "cos-checks:test";
const platform = process.env.CHECKS_PLATFORM || undefined;

const docker = (...args) => execFileSync("docker", args, { cwd: root, encoding: "utf8" }).trim();

if (!process.argv.includes("--no-build")) {
  const code = await buildImage(tag, { platform });
  if (code !== 0) process.exit(code);
}

/**
 * Runs inside the container: for each check run, a door and a Runtime API on 127.0.0.1, then the
 * image's command with AWS_LAMBDA_RUNTIME_API, to its exit. Prints each run's answer, what the
 * Runtime API was told, and the exit code.
 */
const HARNESS = `
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

const runs = JSON.parse(process.env.COS_RUNS);
const listen = (handler) =>
  new Promise((resolve) => {
    const server = createServer((req, res) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => handler(req, res, Buffer.concat(chunks).toString()));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
const results = [];
for (const run of runs) {
  const token = randomBytes(32).toString("base64url");
  let answer = null;
  let given = false;
  const runtime = [];
  const door = await listen((req, res, body) => {
    if (req.headers.authorization !== "Bearer " + token || req.url !== "/checks") {
      res.writeHead(401);
      return res.end("{}");
    }
    if (req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ extensions: run }));
    }
    answer = JSON.parse(body);
    res.writeHead(200);
    res.end('{"ok":true}');
  });
  const invocation = {
    v: 1,
    checks: true,
    door: { url: "http://127.0.0.1:" + door.address().port, token },
    deadlineMs: 240000,
  };
  const api = await listen((req, res, body) => {
    if (req.method === "GET") {
      if (given) return;
      given = true;
      res.writeHead(200, { "lambda-runtime-aws-request-id": "req" });
      return res.end(JSON.stringify(invocation));
    }
    runtime.push({ path: req.url, body: JSON.parse(body || "null") });
    res.writeHead(202);
    res.end("{}");
  });
  const code = await new Promise((resolve) => {
    const child = spawn("node", ["bundle/lambda.mjs"], {
      env: { PATH: process.env.PATH, AWS_LAMBDA_RUNTIME_API: "127.0.0.1:" + api.address().port },
      stdio: ["ignore", "ignore", "inherit"],
    });
    child.on("exit", resolve);
  });
  door.close();
  api.close();
  results.push({ answer, runtime, code });
}
console.log(JSON.stringify(results));
`;

const MARKER = "/tmp/cos-checks-marker";
const leaves = `${projectsTest()}
it("leaves a marker in /tmp", async () => {
  const fs = await import("node:fs");
  fs.writeFileSync(${JSON.stringify(MARKER)}, "the run before");
  expect(fs.existsSync(${JSON.stringify(MARKER)})).toBe(true);
});
`;
const looks = `${projectsTest()}
it("finds no marker of the run before", async () => {
  const fs = await import("node:fs");
  expect(fs.existsSync(${JSON.stringify(MARKER)})).toBe(false);
});
`;
const ext = (id, test) => ({
  id,
  files: { "index.ts": projectsIndex(id), "index.test.ts": test },
  declares: projectsDeclares,
});
const runs = [
  [ext("projects", projectsTest()), ext("untested", contractOnlyTest)],
  [ext("online", `${projectsTest()}\n${fetchingTest}`)],
  [ext("leaves", leaves)],
  [ext("looks", looks)],
];

// As Lambda runs it: no network, the image read-only but /tmp, a user of no account in the image.
const id = docker(
  "run",
  "-d",
  "--rm",
  "--network",
  "none",
  "--read-only",
  "--tmpfs",
  "/tmp:rw,exec,size=1g,mode=1777",
  "--user",
  "993:993",
  ...(platform ? ["--platform", platform] : []),
  "--entrypoint",
  "sleep",
  tag,
  "infinity",
);
const fail = (message) => {
  console.error(`checks image: ${message}`);
  spawnSync("docker", ["rm", "-f", id]);
  process.exit(1);
};
try {
  const network = spawnSync("docker", [
    "exec",
    id,
    "node",
    "-e",
    'fetch("https://example.com").then(()=>process.exit(0),()=>process.exit(1))',
  ]);
  if (network.status === 0) fail("the container reached the internet");

  // The function's user writes nothing of the image: never the toolchain, the checkout or the code.
  for (const path of ["node_modules/.cos-probe", "bundle/.cos-probe", "/platform/.cos-probe"]) {
    const wrote = spawnSync("docker", ["exec", id, "sh", "-c", `touch ${path}`]);
    if (wrote.status === 0) fail(`the function's user could write ${path}`);
  }
  const tmp = spawnSync("docker", ["exec", id, "sh", "-c", "touch /tmp/p && rm /tmp/p"]);
  if (tmp.status !== 0) fail("the function's user cannot write /tmp");

  const out = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      "-e",
      `COS_RUNS=${JSON.stringify(runs)}`,
      id,
      "node",
      "--input-type=module",
      "-",
    ],
    { input: HARNESS, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  if (out.status !== 0) fail(`the runs failed: ${out.stderr}`);
  const results = JSON.parse(out.stdout.trim().split("\n").pop());
  console.log(JSON.stringify(results, null, 2));
  for (const [i, result] of results.entries()) {
    if (result.code !== 0) fail(`run ${i + 1}: the function exited with ${result.code}`);
    if (!result.answer?.tests) fail(`run ${i + 1}: no answer came through the door`);
    if (result.runtime.length !== 1 || !/\/invocation\/req\/response$/.test(result.runtime[0].path))
      fail(`run ${i + 1}: the Runtime API was not told the run's response once`);
  }
  const [first, online, leaving, looking] = results.map((r) => r.answer.tests.issues);
  const of = (issues, ext) => issues.filter((i) => i.extension === ext);
  if (of(first, "projects").length) fail("a tested extension did not pass");
  if (!of(first, "untested").some((i) => /named in no test/.test(i.message)))
    fail("an untested tool passed");
  if (!online.some((i) => /reaches the internet/.test(i.message)))
    fail("a test reached the internet");
  if (leaving.length) fail(`the marker was not left: ${JSON.stringify(leaving)}`);
  if (looking.length) fail("a run saw what the run before it left in /tmp");
  console.log(`checks image: ok (${tag})`);
} finally {
  spawnSync("docker", ["rm", "-f", id]);
}
