// What `cos` runs on the fleet's box (stage 70 step 4, ADR 1310 decision 34): plain Docker driven
// by SSM Run Command. Each step is one bash script, written here as text and sent by SsmClient.run;
// each prints its answer as one `COS-RESULT <json>` line. No script holds a secret: SSM keeps a
// command's text, so a script that needs one (the image's token, the fleet's secrets) reads it on
// the box with the box's role, and writes it only to a root-owned file of mode 0600.
//
// On the box, under /srv/cos/<name>/ (the module makes it, root's):
//
//   host.env, connections.env     the processes' environment: settings and secrets (0600)
//   next/                         the release being deployed: its environment, until it starts
//   previous/                     the release before: its units and environment (stage 70 step 5's
//                                 rollback restarts them)
//   units/cos-<name>-<role>.service  web, worker and connections: `docker run` of the image by
//                                 digest, linked into systemd
//   aws.config                    the AWS SDK's config: `credential_process` reads the fleet's
//                                 credentials file, which the module's unit keeps fresh in aws/
//   connections/                  the connections process's socket, shared with web and worker
//   docker/                       the Docker config holding the ECR login (the box's own role)
//   aws/credentials.json          the module's: the host role's credentials, renewed by rename, so
//                                 the directory is mounted, not the file
//
// The containers join the fleet's Docker network `cos-<name>`, where the module's Postgres answers
// as `postgres` on the parameter's port; only `web` publishes a port CloudFront reaches. They run as
// the image's user, uid and gid 1000 (CONTAINER_USER), which is why the module makes aws/ and its
// file readable by group 1000 (0750 and 0440, root's). Their output goes to the fleet's log group
// through Docker's awslogs driver, which runs as the box.
import { type Deployment, fleetNetwork } from "../deployment-contract.ts";

/** The fleet's database on its Postgres server; the operator makes it. */
export const FLEET_DATABASE = "cos";
/** The fleet's Postgres administrative role, whose password is `/<name>/secret/postgres`. */
export const POSTGRES_ROLE = "postgres";
/** Postgres's name on the fleet's Docker network (the module's container's alias). */
export const POSTGRES_HOST = "postgres";
/** The containers' user and group: the image's `node` (apps/app/Dockerfile). */
export const CONTAINER_USER = { uid: 1000, gid: 1000 } as const;
/** CloudFront's header naming the viewer (apps/app/src/node/http.ts). */
export const CALLER_ADDRESS_HEADER = "cloudfront-viewer-address";

/** The processes `cos` runs from the image, in the order they are restarted. */
export const PROCESSES = ["connections", "worker", "web"] as const;
export type Process = (typeof PROCESSES)[number];

/**
 * The fleet's secrets, each a SecureString `<secrets.path><NAME>`, read on the box into the
 * processes' environment by that name. `postgres` (the module's) makes DATABASE_URL. Install
 * generates every one but `postgres`; nothing of payments is among them (a client's Stripe keys are
 * its own given secrets: without them payments are simply not offered).
 */
export const FLEET_SECRETS = [
  "COS_ROOT_KEY",
  "COS_SECRETS_PRIVATE_KEY",
  "COS_BINDING_KEY",
  "COS_PROPS_KEY",
  "BETTER_AUTH_SECRET",
  "CONNECTIONS_KEY",
] as const;
/** Secrets only the connections process is given. */
export const CONNECTIONS_ONLY: ReadonlySet<string> = new Set(["CONNECTIONS_KEY"]);
/** The module's secret: the Postgres administrative role's password. */
export const POSTGRES_SECRET = "postgres";

/** What a fleet is, beyond its deployment parameter: `cos fleet install`'s answers. */
export interface FleetSettings {
  environment: "live" | "staging";
  /** The fleet's own domain: clients' staff and desk hostnames are under it. */
  domain: string;
  /** The fleet's one callback hostname (ADR 0616), under its domain. */
  callbackHostname: string;
  /** Public: what a client's given secrets are sealed to (`cos client secret set`). */
  secretsPublicKey: string;
}

/** One release on the box. */
export interface BoxRelease {
  name: string;
  deployment: Deployment;
  settings: FleetSettings;
  version: string;
  /** `<account>.dkr.ecr.<region>.amazonaws.com/<repository>@sha256:…`, the fleet's copy. */
  image: string;
  /** Each client's sandbox function's published version, by client id. */
  sandbox: Record<string, string>;
  /** The checks function's published version, when the release has a checks image. */
  checksVersion: string | null;
  /**
   * Where the containers' output goes: the fleet's log group (awslogs, always on a fleet), or
   * Docker's own local files, only for the install test on a box in CI, which has no CloudWatch.
   */
  logs?: "awslogs" | "local";
}

const dirOf = (name: string) => `/srv/cos/${name}`;

/** The root disk's size and free space in kilobytes, as `disk="<size> <free>"` (empty: unread). */
const ROOT_DISK = `disk=$(df -Pk / 2>/dev/null | awk 'NR==2 {print $2, $4}' || true)`;
/** Python: that line as `{ totalBytes, freeBytes }`, or None when it could not be read. */
const DISK_OF = `(lambda p: {"totalBytes": int(p[0]) * 1024, "freeBytes": int(p[1]) * 1024} if len(p) == 2 and all(x.isdigit() for x in p) else None)(disk.split())`;

/** A disk's size and free space, as a box script answers them. */
export interface BoxDisk {
  totalBytes: number;
  freeBytes: number;
}

/** Single-quoted for bash. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/** A script as SsmClient.run sends it: bash, stopping at the first failure, its step named. */
export function boxScript(step: string, body: string): string {
  return `#!/bin/bash\n# cos-step: ${step}\nset -euo pipefail\numask 077\n${body.trim()}\n`;
}

/** The settings every process of the release gets (no secret: these are in the unit's text). */
export function releaseVars(release: BoxRelease): Record<string, string> {
  const { deployment: d, settings } = release;
  return {
    NODE_ENV: "production",
    HOST: "0.0.0.0",
    COS_REGISTRY: "postgres",
    COS_HOST_ENVIRONMENT: settings.environment,
    COS_FLEET_DOMAIN: settings.domain,
    APP_ORIGIN: `https://${settings.domain}`,
    COS_CALLBACK_HOSTNAME: settings.callbackHostname,
    COS_RELEASE_VERSION: release.version,
    COS_CALLER_ADDRESS_HEADER: CALLER_ADDRESS_HEADER,
    // Two fleets of three processes and two Postgres servers share 2 GB: small pools.
    COS_POOL_SIZE: "5",
    COS_BUCKET: d.buckets.files,
    COS_BUCKET_REGION: d.region,
    COS_CONNECTIONS_SOCKET: "/run/cos/connections/connections.sock",
    AWS_REGION: d.region,
    AWS_CONFIG_FILE: "/run/cos/aws.config",
    COS_AWS_CREDENTIALS_FILE: "/run/cos/aws/credentials.json",
    AI_BEDROCK: "true",
    // The AI switch (ADR 1800): off on a live fleet, on elsewhere. A client's own COS_AI setting
    // (`cos client setting set <id> COS_AI on`) goes before it.
    COS_AI: settings.environment === "live" ? "off" : "on",
    // The sandbox (stage 69): each client's function is <prefix>-<client>, called at the version
    // this release published for it (COS_SANDBOX_VERSIONS: client id to version), and its doors.
    COS_SANDBOX_REGION: d.region,
    COS_SANDBOX_FUNCTION_PREFIX: d.sandbox.functionPrefix,
    COS_SANDBOX_VERSIONS: JSON.stringify(release.sandbox),
    COS_SANDBOX_DOOR_ADDRESS: d.box.privateAddress,
    COS_CHECKS_FUNCTION: d.checks.functionName,
    COS_CHECKS_VERSION: release.checksVersion ?? "",
  };
}

/** The AWS SDK's config in the containers: the fleet's credentials file, kept fresh by the module. */
export function awsConfig(region: string): string {
  return `[default]\nregion = ${region}\ncredential_process = /bin/cat /run/cos/aws/credentials.json\n`;
}

/** The unit of one process: the image by digest, on the fleet's network, its env and mounts. */
export function unitFile(release: BoxRelease, process: Process): string {
  const { name, deployment: d } = release;
  const dir = dirOf(name);
  const container = `${name}-${process}`;
  const ports =
    process === "web"
      ? [`-p ${d.ports.web}:${d.ports.web}`, `-p ${d.ports.doors.web}:${d.ports.doors.web}`]
      : process === "worker"
        ? [`-p ${d.ports.doors.worker}:${d.ports.doors.worker}`]
        : [];
  const env = [
    ...(process === "web" ? [`-e PORT=${d.ports.web}`] : []),
    ...(process === "web" ? [`-e COS_SANDBOX_DOOR_PORT=${d.ports.doors.web}`] : []),
    ...(process === "worker" ? [`-e COS_SANDBOX_DOOR_PORT=${d.ports.doors.worker}`] : []),
  ];
  const run = [
    "/usr/bin/docker run --rm",
    `--name ${container}`,
    `--network ${fleetNetwork(name)}`,
    `--user ${CONTAINER_USER.uid}:${CONTAINER_USER.gid}`,
    `--env-file ${dir}/host.env`,
    ...(process === "connections" ? [`--env-file ${dir}/connections.env`] : []),
    ...env,
    `-v ${dir}/aws:/run/cos/aws:ro`,
    `-v ${dir}/aws.config:/run/cos/aws.config:ro`,
    `-v ${dir}/connections:/run/cos/connections`,
    ...ports,
    ...(release.logs === "local"
      ? ["--log-driver local"]
      : [
          "--log-driver awslogs",
          `--log-opt awslogs-region=${d.region}`,
          `--log-opt awslogs-group=${d.logGroup}`,
          `--log-opt awslogs-stream=${process}`,
          // A full log buffer drops lines rather than stopping the process.
          "--log-opt mode=non-blocking",
        ]),
    release.image,
    process,
  ];
  return [
    "[Unit]",
    `Description=Composable OS ${name} ${process} ${release.version}`,
    "After=docker.service network-online.target",
    "Requires=docker.service",
    "",
    "[Service]",
    "Restart=always",
    "RestartSec=2",
    // The process finishes what it holds for up to 30 seconds after SIGTERM (stage 68).
    "TimeoutStopSec=40",
    `ExecStartPre=-/usr/bin/docker rm -f ${container}`,
    `ExecStart=${run.join(" \\\n  ")}`,
    `ExecStop=/usr/bin/docker stop -t 35 ${container}`,
    "",
    "[Install]",
    "WantedBy=multi-user.target",
    "",
  ].join("\n");
}

export function unitName(name: string, process: Process): string {
  return `cos-${name}-${process}.service`;
}

/** Step 2 on the box: what the module must give is there. */
export function preflightScript(name: string): string {
  const dir = dirOf(name);
  const network = fleetNetwork(name);
  const gid = CONTAINER_USER.gid;
  return boxScript(
    "preflight",
    `
problems=()
for tool in docker aws python3 systemctl curl stat; do
  command -v "$tool" >/dev/null 2>&1 || problems+=("$tool is not installed on the box")
done
docker info >/dev/null 2>&1 || problems+=("Docker is not running on the box")
docker network inspect ${shellQuote(network)} >/dev/null 2>&1 || problems+=("the box has no Docker network ${network} (the module makes it, with the fleet's Postgres on it as ${POSTGRES_HOST})")
[ -d ${shellQuote(dir)} ] || problems+=("the box has no ${dir}/ (the module makes it)")
creds=${shellQuote(`${dir}/aws/credentials.json`)}
if [ -f "$creds" ]; then
  # The containers run as ${gid}:${gid}: the directory and the file must let that group read.
  read -r dg dm < <(stat -c '%g %a' ${shellQuote(`${dir}/aws`)})
  read -r fg fm < <(stat -c '%g %a' "$creds")
  if [ "$dg" != "${gid}" ] || [ $(( 0$dm & 050 )) -ne $(( 050 )) ]; then
    problems+=("${dir}/aws/ must be group ${gid} with group read and search (0750): it is group $dg, mode $dm")
  fi
  if [ "$fg" != "${gid}" ] || [ $(( 0$fm & 040 )) -eq 0 ]; then
    problems+=("${dir}/aws/credentials.json must be group ${gid} and group-readable (0440): it is group $fg, mode $fm")
  fi
else
  problems+=("the box has no ${dir}/aws/credentials.json (the module's credentials unit writes it)")
fi
python3 - "\${problems[@]+"\${problems[@]}"}" <<'PY'
import json, sys
problems = sys.argv[1:]
print("${"COS-RESULT "}" + json.dumps({"ok": not problems, "problems": problems}))
PY
`,
  );
}

/**
 * Step 3: the image pulled by digest from the fleet's ECR repository, logged in with the box's own
 * role (no token is kept).
 */
export function pullScript(name: string, deployment: Deployment, image: string): string {
  const registry = image.split("/")[0] as string;
  return boxScript(
    "pull",
    `
export AWS_REGION=${shellQuote(deployment.region)}
export DOCKER_CONFIG=${shellQuote(`${dirOf(name)}/docker`)}
mkdir -p "$DOCKER_CONFIG"
if docker image inspect ${shellQuote(image)} >/dev/null 2>&1; then
  echo "the image is on the box already"
else
  aws ecr get-login-password | docker login ${shellQuote(registry)} -u AWS --password-stdin >/dev/null
  docker pull --quiet ${shellQuote(image)}
fi
docker image inspect ${shellQuote(image)} >/dev/null
echo 'COS-RESULT {"ok":true}'
`,
  );
}

/** An image's repository on the box: its reference without the digest. */
function repositoryOf(image: string): string {
  const at = image.lastIndexOf("@");
  return at === -1 ? image : image.slice(0, at);
}

/**
 * After a deploy is recorded: the fleet's host images the box no longer needs removed (issue #927;
 * each release's image is pulled by digest and nothing else takes one away). Kept: the images in
 * `keep` (the running release's and the one before, which a rollback restarts) and any image a
 * unit of any fleet on the box names, running or in previous/, so the box's own files have the
 * last word and a second fleet sharing the repository loses nothing. Only references in this
 * fleet's repository are looked at. An image Docker will not remove (a container still uses it)
 * stays. Then Docker's build cache is pruned, and the root disk's free space answered.
 */
export function tidyImagesScript(keep: string[]): string {
  const repository = repositoryOf(keep[0] as string);
  return boxScript(
    "tidy",
    `
repository=${shellQuote(repository)}
keep=(${keep.map(shellQuote).join(" ")})
units=$(cat /srv/cos/*/units/*.service /srv/cos/*/previous/*.service 2>/dev/null || true)
removed=()
kept=()
while IFS= read -r ref; do
  [ -n "$ref" ] || continue
  case "$ref" in *"@<none>") continue ;; esac
  wanted=no
  for k in "\${keep[@]}"; do
    if [ "$k" = "$ref" ]; then wanted=yes; fi
  done
  if [ "$wanted" = no ] && grep -qF -- "$ref" <<<"$units"; then wanted=yes; fi
  if [ "$wanted" = no ] && docker image rm "$ref" >/dev/null 2>&1; then
    removed+=("$ref")
  else
    kept+=("$ref")
  fi
done < <(docker image ls --digests --format '{{.Repository}}@{{.Digest}}' "$repository" 2>/dev/null | sort -u)
docker builder prune --force >/dev/null 2>&1 || true
${ROOT_DISK}
python3 - "$disk" "\${#removed[@]}" "\${removed[@]+"\${removed[@]}"}" "\${kept[@]+"\${kept[@]}"}" <<'PY'
import json, sys
disk, count, refs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
print("${"COS-RESULT "}" + json.dumps({"ok": True, "removed": refs[:count], "kept": refs[count:], "disk": ${DISK_OF}}))
PY
`,
  );
}

/**
 * Step 4's first half: the release's environment written to next/, from its settings and the
 * fleet's secrets, read here on the box (never sent in a command). Refuses a missing secret by name.
 */
export function settingsScript(release: BoxRelease): string {
  const { name, deployment: d } = release;
  const config = {
    vars: releaseVars(release),
    prefix: d.secrets.path,
    required: [...FLEET_SECRETS, POSTGRES_SECRET],
    connectionsOnly: [...CONNECTIONS_ONLY],
    database: `${POSTGRES_ROLE}@${POSTGRES_HOST}:${d.ports.postgres}/${FLEET_DATABASE}`,
  };
  return boxScript(
    "settings",
    `
dir=${shellQuote(dirOf(name))}
mkdir -p "$dir/next" "$dir/units" "$dir/previous"
install -d -o 1000 -g 1000 -m 0700 "$dir/connections"
AWS_REGION=${shellQuote(d.region)} aws ssm get-parameters-by-path --path ${shellQuote(d.secrets.path)} \\
  --recursive --with-decryption --output json > "$dir/next/secrets.json"
printf '%s' ${shellQuote(awsConfig(d.region))} > "$dir/aws.config"
chmod 0644 "$dir/aws.config"
python3 - "$dir/next" <<'PY'
import json, os, re, sys, urllib.parse
config = json.loads(${JSON.stringify(JSON.stringify(config))})
out = sys.argv[1]
path = os.path.join(out, "secrets.json")
try:
    params = json.load(open(path)).get("Parameters", [])
finally:
    os.remove(path)
secrets = {p["Name"][len(config["prefix"]):]: p["Value"] for p in params if p["Name"].startswith(config["prefix"])}
missing = [n for n in config["required"] if n not in secrets]
bad = [n for n, v in secrets.items() if "\\n" in v or "\\r" in v]
if missing or bad:
    print("COS-RESULT " + json.dumps({"ok": False, "missing": missing, "multiline": bad}))
    sys.exit(3)
role, rest = config["database"].split("@", 1)
host = dict(config["vars"])
host["DATABASE_URL"] = "postgres://%s:%s@%s" % (role, urllib.parse.quote(secrets["postgres"], safe=""), rest)
connections = {}
for key, value in secrets.items():
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", key):
        continue
    (connections if key in config["connectionsOnly"] else host)[key] = value
def write(name, values):
    fd = os.open(os.path.join(out, name), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        for key in sorted(values):
            f.write("%s=%s\\n" % (key, values[key]))
write("host.env", host)
write("connections.env", connections)
print("COS-RESULT " + json.dumps({"ok": True, "host": sorted(host), "connections": sorted(connections)}))
PY
`,
  );
}

/** Step 5 (and preflight's database half): the operator process, once, with next/'s environment. */
export function operatorScript(release: BoxRelease, command: string, args: string[] = []): string {
  const { name } = release;
  const dir = dirOf(name);
  return boxScript(
    `operator ${command}`,
    `
log=$(mktemp)
set +e
docker run --rm --name ${shellQuote(`${name}-operator`)} --network ${shellQuote(fleetNetwork(name))} \\
  --user ${CONTAINER_USER.uid}:${CONTAINER_USER.gid} \\
  --env-file ${shellQuote(`${dir}/next/host.env`)} ${shellQuote(release.image)} \\
  operator ${[command, ...args].map(shellQuote).join(" ")} > "$log" 2>&1
code=$?
set -e
grep '^COS-RESULT ' "$log" | tail -n 1 || true
grep -v '^COS-RESULT ' "$log" | tail -c 8000 || true
rm -f "$log"
exit $code
`,
  );
}

/**
 * Step 6: the units written and linked, the environment of next/ made the current one (the one
 * before kept in previous/), and connections, worker and web restarted in that order; then the web
 * process's own health answered with this version, on the box.
 */
export function unitsScript(release: BoxRelease): string {
  const { name, deployment: d, settings } = release;
  const dir = dirOf(name);
  const writes = PROCESSES.map(
    (p) =>
      `cat > "$dir/units/${unitName(name, p)}.new" <<'COS_UNIT'\n${unitFile(release, p)}COS_UNIT`,
  ).join("\n");
  const units = PROCESSES.map((p) => unitName(name, p));
  return boxScript(
    "restart",
    `
dir=${shellQuote(dir)}
[ -f "$dir/next/host.env" ] || { echo "the release's environment was not written (the settings step)"; exit 3; }
# A client command's operator of the release before goes with it.
docker rm -f ${shellQuote(operatorSessionName(name))} >/dev/null 2>&1 || true
${writes}
for f in host.env connections.env; do [ -f "$dir/$f" ] && cp -p "$dir/$f" "$dir/previous/$f"; done
for u in ${units.join(" ")}; do
  [ -f "$dir/units/$u" ] && cp -p "$dir/units/$u" "$dir/previous/$u"
  mv "$dir/units/$u.new" "$dir/units/$u"
  chmod 0644 "$dir/units/$u"
done
mv "$dir/next/host.env" "$dir/host.env"
mv "$dir/next/connections.env" "$dir/connections.env"
for u in ${units.join(" ")}; do
  [ -e "/etc/systemd/system/$u" ] || systemctl link "$dir/units/$u" >/dev/null
done
systemctl daemon-reload
for u in ${units.join(" ")}; do
  systemctl enable "$u" >/dev/null 2>&1
  systemctl restart "$u"
done
health=""
for i in $(seq 1 90); do
  health=$(curl -fsS -m 3 -H ${shellQuote(`Host: ${settings.callbackHostname}`)} \\
    "http://127.0.0.1:${d.ports.web}/api/health" 2>/dev/null || true)
  if printf '%s' "$health" | grep -q ${shellQuote(`"version":"${release.version}"`)}; then break; fi
  health=""
  sleep 1
done
active=$(for u in ${units.join(" ")}; do printf '%s=%s ' "$u" "$(systemctl is-active "$u" || true)"; done)
python3 - "$health" "$active" <<'PY'
import json, sys
health, active = sys.argv[1], dict(x.split("=", 1) for x in sys.argv[2].split())
ok = bool(health) and all(v == "active" for v in active.values())
print("COS-RESULT " + json.dumps({"ok": ok, "health": json.loads(health) if health else None, "active": active}))
sys.exit(0 if ok else 4)
PY
`,
  );
}

/** The container that serves one client command's operator calls (operator `serve`). */
export function operatorSessionName(name: string): string {
  return `${name}-operator-session`;
}

/** Where the operator's socket is on the box (and, mounted, in its container). */
const OPERATOR_SOCKET = "/run/cos/operator/op.sock";

/** The line a box script gives a compressed answer on: zlib, then base64. */
export const PACKED_RESULT_LINE = "COS-RESULT-Z ";

/**
 * One operator call for the client commands (stage 70 step 5): the release's operator serving on
 * a Unix socket (started by the first call of a command, with the running release's image and
 * environment, and ended by itself after a quiet minute), then the call, `{ command, args, input }`
 * sent base64-encoded and its answer printed compressed (an SSM command's output is cut at 24,000
 * characters). The call holds no secret: a given secret is sealed to the fleet's key before it is
 * sent (registry-sealing), and a first admin is named by its token's SHA-256 only.
 */
export function operatorCallScript(
  name: string,
  image: string,
  call: { command: string; args?: string[]; input?: string },
): string {
  const dir = dirOf(name);
  const container = operatorSessionName(name);
  const body = new TextEncoder().encode(
    JSON.stringify({ command: call.command, args: call.args ?? [], input: call.input ?? "" }),
  );
  let binary = "";
  for (let i = 0; i < body.length; i += 0x8000) {
    binary += String.fromCharCode(...body.subarray(i, i + 0x8000));
  }
  return boxScript(
    `operator call ${call.command}`,
    `
dir=${shellQuote(dir)}
sock="$dir/operator/op.sock"
container=${shellQuote(container)}
image=${shellQuote(image)}
[ -f "$dir/host.env" ] || { echo "the fleet has no running release on the box (cos fleet install)"; exit 3; }
running=$(docker inspect -f '{{.State.Running}} {{.Config.Image}}' "$container" 2>/dev/null || true)
if [ "$running" != "true $image" ] || [ ! -S "$sock" ]; then
  docker rm -f "$container" >/dev/null 2>&1 || true
  install -d -o ${CONTAINER_USER.uid} -g ${CONTAINER_USER.gid} -m 0700 "$dir/operator"
  rm -f "$sock"
  docker run -d --rm --name "$container" --network ${shellQuote(fleetNetwork(name))} \\
    --user ${CONTAINER_USER.uid}:${CONTAINER_USER.gid} --env-file "$dir/host.env" \\
    -v "$dir/aws:/run/cos/aws:ro" -v "$dir/aws.config:/run/cos/aws.config:ro" \\
    -v "$dir/operator:/run/cos/operator" "$image" operator serve ${OPERATOR_SOCKET} >/dev/null
  for i in $(seq 1 120); do [ -S "$sock" ] && break; sleep 0.5; done
  if [ ! -S "$sock" ]; then
    docker logs --tail 40 "$container" 2>&1 || true
    echo "the operator did not start on the box"
    exit 3
  fi
fi
answer=$(mktemp)
printf '%s' ${shellQuote(btoa(binary))} | base64 -d \\
  | curl -sS --max-time 1700 --unix-socket "$sock" -H 'content-type: application/json' \\
    --data-binary @- http://operator/ > "$answer"
python3 - "$answer" <<'PY'
import base64, json, sys, zlib
raw = open(sys.argv[1], "rb").read()
json.loads(raw)
print("${PACKED_RESULT_LINE}" + base64.b64encode(zlib.compress(raw, 9)).decode())
PY
rm -f "$answer"
`,
  );
}

/**
 * Each client's sandbox function's version in the running release's environment (after `cos
 * client add` made one, or `remove` deleted one), then worker and web restarted with it and the
 * web process's health answered on the box. A client with no version has its runs refused (stage
 * 69), so this is what makes a new client's function used.
 */
export function sandboxVersionsScript(
  release: Pick<BoxRelease, "name" | "deployment" | "settings" | "version" | "sandbox">,
): string {
  const { name, deployment: d, settings } = release;
  const dir = dirOf(name);
  const units = (["worker", "web"] as const).map((p) => unitName(name, p));
  return boxScript(
    "sandbox versions",
    `
dir=${shellQuote(dir)}
[ -f "$dir/host.env" ] || { echo "the fleet has no running release on the box"; exit 3; }
python3 - "$dir/host.env" <<'PY'
import os, sys
path = sys.argv[1]
value = ${JSON.stringify(JSON.stringify(release.sandbox))}
lines = [l for l in open(path).read().splitlines() if not l.startswith("COS_SANDBOX_VERSIONS=")]
lines.append("COS_SANDBOX_VERSIONS=" + value)
fd = os.open(path + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as f:
    f.write("\\n".join(sorted(lines)) + "\\n")
os.replace(path + ".new", path)
PY
for u in ${units.join(" ")}; do systemctl restart "$u"; done
health=""
for i in $(seq 1 90); do
  health=$(curl -fsS -m 3 -H ${shellQuote(`Host: ${settings.callbackHostname}`)} \\
    "http://127.0.0.1:${d.ports.web}/api/health" 2>/dev/null || true)
  if printf '%s' "$health" | grep -q ${shellQuote(`"version":"${release.version}"`)}; then break; fi
  health=""
  sleep 1
done
[ -n "$health" ] || { echo "the web process did not answer its health after the restart"; exit 4; }
echo 'COS-RESULT {"ok":true}'
`,
  );
}

/**
 * `cos fleet status`'s look at the box: each process's unit and container, the release's files and
 * the root disk's free space.
 */
export function statusScript(name: string): string {
  const dir = dirOf(name);
  const units = PROCESSES.map((p) => unitName(name, p));
  return boxScript(
    "status",
    `
dir=${shellQuote(dir)}
out=$(mktemp)
for u in ${units.join(" ")}; do
  printf '%s %s\\n' "$u" "$(systemctl is-active "$u" 2>/dev/null || true)" >> "$out"
done
containers=$(docker ps --filter ${shellQuote(`name=^${name}-`)} --format '{{.Names}} {{.Status}}' 2>/dev/null || true)
previous=no
[ -f "$dir/previous/host.env" ] && previous=yes
${ROOT_DISK}
python3 - "$out" "$containers" "$previous" "$disk" <<'PY'
import json, sys
units = dict(l.split(" ", 1) for l in open(sys.argv[1]).read().splitlines() if " " in l)
containers = dict(l.split(" ", 1) for l in sys.argv[2].splitlines() if " " in l)
disk = sys.argv[4]
print("COS-RESULT " + json.dumps({"ok": True, "units": units, "containers": containers, "previous": sys.argv[3] == "yes", "disk": ${DISK_OF}}))
PY
rm -f "$out"
`,
  );
}

/**
 * `cos fleet rollback` on the box: the previous release's units and environment (kept in
 * previous/ by the last deploy) swapped with the running ones, its image pulled again if the box
 * no longer has it, the processes restarted, and the web process's health answered at `version`.
 * The database is not touched.
 */
export function rollbackScript(
  name: string,
  deployment: Deployment,
  settings: FleetSettings,
  previous: { version: string; image: string },
): string {
  const dir = dirOf(name);
  const units = PROCESSES.map((p) => unitName(name, p));
  const registry = previous.image.split("/")[0] as string;
  return boxScript(
    "rollback",
    `
dir=${shellQuote(dir)}
for f in host.env connections.env ${units.join(" ")}; do
  [ -f "$dir/previous/$f" ] || { echo "the box keeps no previous $f: nothing to roll back to"; exit 3; }
done
grep -q ${shellQuote(`COS_RELEASE_VERSION=${previous.version}`)} "$dir/previous/host.env" || {
  echo "the box's previous release is not ${previous.version}"; exit 3; }
export AWS_REGION=${shellQuote(deployment.region)}
export DOCKER_CONFIG="$dir/docker"
if ! docker image inspect ${shellQuote(previous.image)} >/dev/null 2>&1; then
  aws ecr get-login-password | docker login ${shellQuote(registry)} -u AWS --password-stdin >/dev/null
  docker pull --quiet ${shellQuote(previous.image)}
fi
docker rm -f ${shellQuote(operatorSessionName(name))} >/dev/null 2>&1 || true
mkdir -p "$dir/swap"
for f in host.env connections.env; do
  cp -p "$dir/$f" "$dir/swap/$f"; cp -p "$dir/previous/$f" "$dir/$f"; mv "$dir/swap/$f" "$dir/previous/$f"
done
for u in ${units.join(" ")}; do
  cp -p "$dir/units/$u" "$dir/swap/$u"; cp -p "$dir/previous/$u" "$dir/units/$u"; mv "$dir/swap/$u" "$dir/previous/$u"
done
systemctl daemon-reload
for u in ${units.join(" ")}; do systemctl restart "$u"; done
health=""
for i in $(seq 1 90); do
  health=$(curl -fsS -m 3 -H ${shellQuote(`Host: ${settings.callbackHostname}`)} \\
    "http://127.0.0.1:${deployment.ports.web}/api/health" 2>/dev/null || true)
  if printf '%s' "$health" | grep -q ${shellQuote(`"version":"${previous.version}"`)}; then break; fi
  health=""
  sleep 1
done
[ -n "$health" ] || { echo "the web process did not answer its health at ${previous.version}"; exit 4; }
echo 'COS-RESULT {"ok":true}'
`,
  );
}

/** Stops the fleet's processes (a breaking migration is applied with nothing running on the old code). */
export function stopScript(name: string): string {
  const units = PROCESSES.map((p) => unitName(name, p));
  return boxScript(
    "stop",
    `
for u in ${[...units].reverse().join(" ")}; do
  systemctl stop "$u" 2>/dev/null || true
done
docker rm -f ${shellQuote(operatorSessionName(name))} >/dev/null 2>&1 || true
echo 'COS-RESULT {"ok":true}'
`,
  );
}
