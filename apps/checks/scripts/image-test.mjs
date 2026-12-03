#!/usr/bin/env node
// Builds the checks image from the checkout and proves it (stage 87 step 4, ADR 1092): run with no
// network (`--network none`, as the container runs with `enableInternet = false`), it passes a
// tested extension, refuses a tool no test names, a test that reaches the internet fails, and the
// checkout and its toolchain cannot be written by the user the checks run as. Built from the
// tracked files only (build-image.mjs).
// Run by the release workflow for each release, and by hand:
//
//   pnpm --filter @composable-os/checks image:test            build, then test
//   pnpm --filter @composable-os/checks image:test --no-build  test the image already built
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  contractOnlyTest,
  projectsDeclares,
  projectsIndex,
  projectsTest,
} from "../test/fixtures.ts";
import { buildImage } from "./build-image.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const tag = process.env.CHECKS_IMAGE ?? "cos-checks:test";

const docker = (...args) => execFileSync("docker", args, { cwd: root, encoding: "utf8" }).trim();

if (!process.argv.includes("--no-build")) {
  const code = await buildImage(tag);
  if (code !== 0) process.exit(code);
}

// No network: the container's only way in is the published port, through Docker's proxy.
const id = docker("run", "-d", "--rm", "--network", "none", tag, "sleep", "infinity");
const fail = (message) => {
  console.error(`checks image: ${message}`);
  spawnSync("docker", ["rm", "-f", id]);
  process.exit(1);
};
try {
  // `--network none` has no published ports, so the run is sent from inside the container.
  spawnSync("docker", ["exec", "-d", id, "node", "bundle/server.mjs"]);
  const post = (body) => {
    const script = `const r = await fetch("http://127.0.0.1:8080/run", { method: "POST", body: process.argv[1] }); console.log(await r.text());`;
    const out = spawnSync(
      "docker",
      ["exec", id, "node", "--input-type=module", "-e", script, JSON.stringify(body)],
      { encoding: "utf8" },
    );
    if (out.status !== 0) fail(`the run failed: ${out.stderr}`);
    return JSON.parse(out.stdout);
  };
  for (let i = 0; ; i++) {
    const up = spawnSync("docker", [
      "exec",
      id,
      "node",
      "-e",
      'fetch("http://127.0.0.1:8080/").then(r=>process.exit(r.ok?0:1),()=>process.exit(1))',
    ]);
    if (up.status === 0) break;
    if (i > 60) fail("the server did not start");
    await new Promise((r) => setTimeout(r, 500));
  }
  const network = spawnSync("docker", [
    "exec",
    id,
    "node",
    "-e",
    'fetch("https://example.com").then(()=>process.exit(0),()=>process.exit(1))',
  ]);
  if (network.status === 0) fail("the container reached the internet");

  // The checks' user writes only its work folder: never the toolchain, the checkout or the server.
  for (const path of ["node_modules/.cos-probe", "dist/.cos-probe", "/platform/.cos-probe"]) {
    const wrote = spawnSync("docker", ["exec", id, "sh", "-c", `touch ${path}`]);
    if (wrote.status === 0) fail(`the checks' user could write ${path}`);
  }
  const work = spawnSync("docker", [
    "exec",
    id,
    "sh",
    "-c",
    "touch work/.cos-probe && rm work/.cos-probe",
  ]);
  if (work.status !== 0) fail("the checks' user cannot write its work folder");

  const answer = post({
    extensions: [
      {
        id: "projects",
        files: { "index.ts": projectsIndex("projects"), "index.test.ts": projectsTest() },
        declares: projectsDeclares,
      },
      {
        id: "untested",
        files: { "index.ts": projectsIndex("untested"), "index.test.ts": contractOnlyTest },
        declares: projectsDeclares,
      },
      {
        id: "online",
        files: {
          "index.ts": projectsIndex("online"),
          "index.test.ts": `${projectsTest()}
it("reaches the internet", async () => {
  expect((await fetch("https://example.com")).ok).toBe(true);
});
`,
        },
        declares: projectsDeclares,
      },
    ],
  });
  const of = (ext) => answer.tests.issues.filter((i) => i.extension === ext);
  console.log(JSON.stringify(answer, null, 2));
  if (of("projects").length) fail("a tested extension did not pass");
  if (!of("untested").some((i) => /named in no test/.test(i.message)))
    fail("an untested tool passed");
  if (!of("online").some((i) => /reaches the internet/.test(i.message)))
    fail("a test reached the internet");
  console.log(`checks image: ok (${tag}, ${answer.ms} ms)`);
} finally {
  spawnSync("docker", ["rm", "-f", id]);
}
