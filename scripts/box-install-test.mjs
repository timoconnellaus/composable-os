#!/usr/bin/env node
// The install test on a box in CI (stage 70 step 4): `cos fleet install`, then `cos fleet upgrade
// --again`, of the release being built, onto this runner as the fleet's box. Everything the
// infrastructure module would give is made here the way the module makes it (the Docker network
// cos-<name> with Postgres on it as `postgres`, /srv/cos/<name>/aws/credentials.json readable by
// group 1000, /<name>/deployment and /<name>/secret/postgres), and AWS is a fake on this machine:
// SSM's Run Command runs each script with bash as root here, ECR is a registry container on
// localhost:5000, and the edge is a proxy that sets the callback hostname. The image is the
// release's real one, copied from GHCR by cos itself; the processes, the operator and the
// migrations are the real ones, against a real Postgres.
//
//   node scripts/box-install-test.mjs --bundle-dir <dir> --version <x.y.z> [--host fixture]
//
// Needs Linux on arm64 (the image's platform), Docker, systemd, sudo without a password, the AWS
// CLI, and GITHUB_TOKEN able to read the image's package. Without one of them it says what is
// missing: the test is skipped (exit 0) on a developer's machine, and fails in GitHub Actions, where
// a green run is read as an install that worked.
import { spawn, spawnSync } from "node:child_process";
import { createServer, request as httpRequest } from "node:http";
import { arch, platform } from "node:os";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    "bundle-dir": { type: "string" },
    version: { type: "string" },
    host: { type: "string", default: "fixture" },
  },
});
const bundleDir = values["bundle-dir"];
const version = values.version;
if (!bundleDir || !version) {
  console.error("usage: node scripts/box-install-test.mjs --bundle-dir <dir> --version <x.y.z>");
  process.exit(2);
}

const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`]).status === 0;
const missing = [
  platform() === "linux" ? null : "Linux",
  arch() === "arm64" ? null : "an arm64 machine (the box's platform)",
  ...["docker", "systemctl", "aws", "python3", "curl", "sudo"].map((c) => (has(c) ? null : c)),
  spawnSync("sudo", ["-n", "true"]).status === 0 ? null : "sudo without a password",
  process.env.GITHUB_TOKEN ? null : "GITHUB_TOKEN (to read the image's package)",
].filter(Boolean);
if (missing.length) {
  const ci = process.env.GITHUB_ACTIONS === "true";
  console.log(
    `::${ci ? "error" : "notice"}::The install test on a box did not run: no ${missing.join(", no ")}`,
  );
  process.exit(ci ? 1 : 0);
}

const name = `${values.host}-staging`;
const PG_PORT = 5433;
const WEB_PORT = 8081;
const CALLBACK = "callback.fleet.test";
const REGISTRY = "localhost:5000";
const pgPassword = `pg-${Math.random().toString(36).slice(2)}`;

function sh(command, options = {}) {
  console.log(`$ ${command}`);
  const run = spawnSync("bash", ["-c", command], { stdio: "inherit", ...options });
  if (run.status !== 0 && !options.allowFail) throw new Error(`failed: ${command}`);
  return run.status;
}

// ---- what the module makes on the box ------------------------------------------------------------
function setUpBox() {
  sh(`docker rm -f cos-box-registry ${name}-postgres >/dev/null 2>&1 || true`);
  sh(`docker run -d --name cos-box-registry -p 5000:5000 registry:2`);
  sh(`docker network inspect cos-${name} >/dev/null 2>&1 || docker network create cos-${name}`);
  sh(
    `docker run -d --name ${name}-postgres --network cos-${name} --network-alias postgres ` +
      `-e POSTGRES_PASSWORD=${pgPassword} -e PGPORT=${PG_PORT} pgvector/pgvector:pg17`,
  );
  // The credentials unit's file: credential_process's format, root's, readable by group 1000.
  const creds = JSON.stringify({
    Version: 1,
    AccessKeyId: "AKIAFAKEBOXTEST",
    SecretAccessKey: "not-a-real-secret",
    SessionToken: "not-a-real-token",
    Expiration: new Date(Date.now() + 3600_000).toISOString(),
  });
  sh(
    `sudo install -d -m 0700 -o root -g root /srv/cos /srv/cos/${name} && ` +
      `sudo install -d -m 0750 -o root -g 1000 /srv/cos/${name}/aws && ` +
      `printf '%s' '${creds}' | sudo tee /srv/cos/${name}/aws/credentials.json >/dev/null && ` +
      `sudo chown root:1000 /srv/cos/${name}/aws/credentials.json && sudo chmod 0440 /srv/cos/${name}/aws/credentials.json`,
  );
  for (let i = 0; i < 60; i++) {
    if (sh(`docker exec ${name}-postgres pg_isready -p ${PG_PORT} -q`, { allowFail: true }) === 0) {
      return;
    }
    spawnSync("sleep", ["1"]);
  }
  throw new Error("Postgres did not start");
}

// ---- the fake AWS ------------------------------------------------------------------------------------
const parameters = new Map();
const deployment = {
  contract: 2,
  region: "ap-southeast-2",
  box: { instanceId: "i-0000000000000b0c5", privateAddress: "10.0.0.10" },
  ports: { web: WEB_PORT, doors: { web: 9081, worker: 9082 }, postgres: PG_PORT },
  buckets: { files: `${name}-files`, backups: `${name}-backups` },
  sandbox: {
    functionPrefix: `${name}-sandbox`,
    securityGroupId: "sg-00000000000000b0c",
    subnetIds: ["subnet-00000000000000b0c"],
    roleArn: "arn:aws:iam::000000000000:role/box-test-sandbox",
  },
  checks: { functionName: `${name}-checks`, repository: `${name}/checks` },
  cloudfront: {
    fleet: { distributionId: "EBOXTEST00000", domain: "dboxtest.cloudfront.net" },
    clients: null,
  },
  secrets: { path: `/${name}/secret/` },
  image: { repository: `${name}/host` },
  logGroup: `/${name}`,
};
parameters.set(`/${name}/deployment`, JSON.stringify(deployment));
parameters.set(`/${name}/secret/postgres`, pgPassword);
const checksFunction = { sha: "initial", versions: 0 };
const invocations = new Map();
let commands = 0;

function runOnBox(id, script, port) {
  const entry = { status: "InProgress", stdout: "", stderr: "", code: -1 };
  invocations.set(id, entry);
  const env = {
    PATH: process.env.PATH,
    AWS_ENDPOINT_URL: `http://127.0.0.1:${port}`,
    AWS_ACCESS_KEY_ID: "AKIAFAKEBOXTEST",
    AWS_SECRET_ACCESS_KEY: "not-a-real-secret",
    AWS_REGION: deployment.region,
    AWS_DEFAULT_REGION: deployment.region,
  };
  const child = spawn(
    "sudo",
    ["env", ...Object.entries(env).map(([k, v]) => `${k}=${v}`), "bash"],
    {
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  child.stdout.on("data", (d) => {
    entry.stdout += d;
  });
  child.stderr.on("data", (d) => {
    entry.stderr += d;
  });
  child.on("close", (code) => {
    entry.code = code ?? -1;
    entry.status = code === 0 ? "Success" : "Failed";
    const step = /# cos-step: (.*)/.exec(script)?.[1];
    console.log(`--- box: ${step}: ${entry.status}\n${entry.stdout}${entry.stderr}`);
  });
  child.stdin.end(script);
}

function startFakeAws() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const text = Buffer.concat(chunks).toString("utf8");
      const port = server.address().port;
      const send = (status, body) => {
        res.writeHead(status, { "content-type": "application/x-amz-json-1.1" });
        res.end(JSON.stringify(body));
      };
      // The edge: the callback hostname's health, as CloudFront would forward it.
      if (req.url === "/edge/api/health") {
        const proxied = httpRequest(
          { host: "127.0.0.1", port: WEB_PORT, path: "/api/health", headers: { host: CALLBACK } },
          (answer) => {
            res.writeHead(answer.statusCode ?? 502, answer.headers);
            answer.pipe(res);
          },
        );
        proxied.on("error", () => send(502, { error: "the box did not answer" }));
        proxied.end();
        return;
      }
      const target = String(req.headers["x-amz-target"] ?? "");
      const body = text && target ? JSON.parse(text) : {};
      if (target === "AmazonSSM.GetParameter") {
        const value = parameters.get(body.Name);
        return value === undefined
          ? send(400, { __type: "ParameterNotFound" })
          : send(200, { Parameter: { Name: body.Name, Value: value } });
      }
      if (target === "AmazonSSM.PutParameter") {
        if (parameters.has(body.Name) && !body.Overwrite) {
          return send(400, { __type: "ParameterAlreadyExists" });
        }
        parameters.set(body.Name, body.Value);
        return send(200, { Version: 1 });
      }
      if (target === "AmazonSSM.GetParametersByPath") {
        const prefix = body.Path.endsWith("/") ? body.Path : `${body.Path}/`;
        const found = [...parameters].filter(([n]) => n.startsWith(prefix));
        return send(200, { Parameters: found.map(([Name, Value]) => ({ Name, Value })) });
      }
      if (target === "AmazonSSM.SendCommand") {
        const line = body.Parameters.commands[0];
        const encoded = /^echo (\S+) \| base64 -d \| bash$/.exec(line)?.[1];
        if (!encoded) return send(400, { __type: "InvalidParameters" });
        const id = `cmd-${++commands}`;
        runOnBox(id, Buffer.from(encoded, "base64").toString("utf8"), port);
        return send(200, { Command: { CommandId: id } });
      }
      if (target === "AmazonSSM.GetCommandInvocation") {
        const got = invocations.get(body.CommandId);
        if (!got) return send(400, { __type: "InvocationDoesNotExist" });
        return send(200, {
          Status: got.status,
          StandardOutputContent: got.stdout.slice(-24000),
          StandardErrorContent: got.stderr.slice(-8000),
          ResponseCode: got.code,
        });
      }
      if (target.endsWith("GetAuthorizationToken")) {
        return send(200, {
          authorizationData: [
            {
              authorizationToken: Buffer.from("AWS:box-test").toString("base64"),
              proxyEndpoint: `http://${REGISTRY}`,
            },
          ],
        });
      }
      // Lambda: no client has a sandbox function; the checks function takes its image.
      const fn = /^\/2015-03-31\/functions\/([^/]+)(\/.*)?$/.exec(req.url ?? "");
      if (fn) {
        if (decodeURIComponent(fn[1]) !== deployment.checks.functionName) {
          return send(404, { Type: "User", message: "Function not found" });
        }
        if (req.method === "GET") {
          return send(200, { CodeSha256: checksFunction.sha, LastUpdateStatus: "Successful" });
        }
        if (fn[2] === "/code") {
          checksFunction.sha = JSON.parse(text).ImageUri ?? "zip";
          return send(200, {});
        }
        if (fn[2] === "/versions") return send(201, { Version: String(++checksFunction.versions) });
      }
      send(400, { __type: "UnknownOperation", message: `${req.method} ${req.url} ${target}` });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

// Not spawnSync: the fake AWS that `cos` calls is served by this process, which must go on answering.
async function cos(args, port) {
  console.log(`$ cos ${args.join(" ")}`);
  const child = spawn("node", ["packages/create-composable-os/dist/cli.js", ...args], {
    stdio: "inherit",
    env: {
      ...process.env,
      COS_AWS_ENDPOINT: `http://127.0.0.1:${port}`,
      COS_HEALTH_ORIGIN: `http://127.0.0.1:${port}/edge`,
      COS_BOX_LOGS: "local",
      AWS_ACCESS_KEY_ID: "AKIAFAKEDEPLOYER",
      AWS_SECRET_ACCESS_KEY: "not-a-real-secret",
      AWS_REGION: deployment.region,
    },
  });
  const status = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  if (status !== 0) throw new Error(`cos ${args[0]} ${args[1]} failed (${status})`);
}

async function main() {
  setUpBox();
  const server = await startFakeAws();
  const port = server.address().port;
  const common = ["--env", "staging", "--host", values.host, "--version", version];
  const from = ["--bundle-dir", bundleDir, "--unverified"];
  try {
    await cos(
      [
        "fleet",
        "install",
        ...common,
        ...from,
        "--domain",
        "fleet.test",
        "--callback-hostname",
        CALLBACK,
      ],
      port,
    );
    let record = JSON.parse(parameters.get(`/${name}/release`));
    if (record.version !== version) throw new Error(`recorded ${record.version}, not ${version}`);
    // No payments setting anywhere: none was made, and the fleet runs.
    const names = [...parameters.keys()].join(" ");
    if (/STRIPE/i.test(names)) throw new Error(`a payments setting was made: ${names}`);
    await cos(["fleet", "upgrade", ...common, ...from, "--again"], port);
    record = JSON.parse(parameters.get(`/${name}/release`));
    if (record.previous?.version !== version)
      throw new Error("the upgrade recorded no previous release");
    sh(`curl -fsS -H 'Host: ${CALLBACK}' http://127.0.0.1:${WEB_PORT}/api/health`);
    console.log("The install test on a box passed.");
  } finally {
    server.close();
    sh(`sudo systemctl --no-pager status 'cos-${name}-*' || true`, { allowFail: true });
    for (const p of ["web", "worker", "connections"]) {
      sh(`sudo docker logs --tail 50 ${name}-${p} 2>&1 || true`, { allowFail: true });
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
