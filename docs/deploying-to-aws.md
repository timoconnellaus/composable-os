# Deploying to AWS: the deployment contract

What a fleet's infrastructure must give `cos` before `cos fleet install` or `cos fleet upgrade`
can put a release on it ([stage 70](stages/70-deploy-to-aws.md), [ADR 1310](adr/1310-one-target-aws.md)
decision 5). The infrastructure itself is OpenTofu kept in the private product repository; this
repository holds no module. This page and its schema are what that module is written and tested
against.

- **The schema:** [`packages/release/deployment-contract.schema.json`](../packages/release/deployment-contract.schema.json)
  (JSON Schema 2020-12), published in every release as `deployment-contract.schema.json` and
  listed in its `SHA256SUMS`. The module's tests check the parameter they would write against the
  schema of the release they target.
- **The code:** `packages/release/src/deployment-contract.ts` (`readDeployment`,
  `parseDeployment`, `ssmParameterSource`). The schema file is generated from it
  (`pnpm --filter @composable-os/release contract-schema`), and a test fails when the two differ.

## The contract number

The contract is numbered, from 1. A release's manifest names the lowest number it runs on, and
`cos` refuses a parameter whose number is lower, listing each change the module must make to
reach it. A number only ever adds: a module that meets contract N meets every lower one, so a
parameter newer than `cos` knows is read and its extra fields ignored. Up to the number `cos`
knows, a field it does not know is refused as a mistake.

| Contract | What it asks of the module |
| --- | --- |
| 1 | The parameter below, every field; the box, the roles and the fixed places below |

## The parameter

`/<name>/deployment`: an SSM parameter, standard tier, type `String`, holding one JSON object.
`<name>` is the fleet's name prefix, the host's id and the environment (`composable-staging`,
`composable-live`). Every name of the fleet starts with it. No field holds a secret.

| Field | What |
| --- | --- |
| `contract` | The contract number the parameter meets |
| `region` | The fleet's region (`ap-southeast-2`). `cos` refuses a parameter naming another region than the one it read it in |
| `box.instanceId` | The box's EC2 instance id, which `cos` sends SSM commands to |
| `box.privateAddress` | The box's private IPv4 address, which the sandbox function's runs call the doors on |
| `ports.web` | The fleet's web port on the box: the only one CloudFront's VPC origin reaches |
| `ports.doors.web`, `ports.doors.worker` | The sandbox doors of the web and worker processes ([stage 69](stages/69-lambda-sandbox.md)): reachable only from the fleet's sandbox security group |
| `ports.postgres` | The fleet's Postgres server, reachable only from the fleet's container network |
| `buckets.files` | The fleet's files bucket |
| `buckets.backups` | The fleet's backup bucket: WAL, base backups, nightly dumps. Not the files bucket |
| `sandbox.functionName` | The fleet's sandbox function |
| `sandbox.securityGroupId` | The security group the sandbox function's runs use |
| `checks.functionName` | The fleet's checks function (stage 69 step 8) |
| `checks.repository` | The fleet's private ECR repository the checks image is copied into, by name only: the registry is the account's in the region, so no account id is written |
| `cloudfront.distributionId` | The fleet's multi-tenant distribution; a client's own domain is a tenant of it |
| `cloudfront.domain` | The distribution's own domain (`….cloudfront.net`) |
| `secrets.path` | Where the fleet's secrets live as SecureString parameters, under `/<name>/` (`/<name>/secret/`) |
| `image.repository` | The GHCR repository the box pulls the host image from, by digest (`ghcr.io/<owner>/<name>`) |
| `image.tokenParameter` | The SecureString parameter, under `/<name>/`, holding the read-only token for that repository |
| `logGroup` | The fleet's CloudWatch log group |

Beyond the schema, `cos` checks that the four ports are four different ports and that the two
buckets are two buckets.

An example (every id made up):

```json
{
  "contract": 1,
  "region": "ap-southeast-2",
  "box": { "instanceId": "i-0123456789abcdef0", "privateAddress": "10.40.1.23" },
  "ports": { "web": 8081, "doors": { "web": 9081, "worker": 9082 }, "postgres": 5433 },
  "buckets": { "files": "composable-staging-files", "backups": "composable-staging-backups" },
  "sandbox": { "functionName": "composable-staging-sandbox", "securityGroupId": "sg-0abc1234def567890" },
  "checks": { "functionName": "composable-staging-checks", "repository": "composable-staging/checks" },
  "cloudfront": { "distributionId": "E2EXAMPLE1ABCD", "domain": "d1example.cloudfront.net" },
  "secrets": { "path": "/composable-staging/secret/" },
  "image": {
    "repository": "ghcr.io/composable-os/products-host",
    "tokenParameter": "/composable-staging/secret/ghcr-token"
  },
  "logGroup": "/composable-staging/host"
}
```

## Fixed places

Not in the parameter, because they do not vary:

| Place | What |
| --- | --- |
| `/<name>/secret/postgres` | The password of the fleet's Postgres administrative role (SecureString), under `secrets.path` |
| `/<name>/release` | Written by `cos` after each deploy: the release on the box. The module does not manage it |
| `/srv/cos/<name>/` | On the box, owned by root: where `cos` writes the fleet's unit files and environment |
| `/srv/cos/<name>/aws/credentials.json` | On the box, 0400, root: the fleet's host-role credentials, kept fresh by the module's credentials unit; `cos` mounts it read-only into the fleet's containers |

## What the box must provide

- Docker, and the SSM agent with the box registered as a managed instance.
- A Postgres server for each fleet, reachable from that fleet's containers on `ports.postgres`,
  with an administrative role whose password is in `/<name>/secret/postgres`.
- `/srv/cos/<name>/`, owned by root.
- The credentials unit: it assumes each fleet's host role every 45 minutes and writes that fleet's
  credentials file. Containers cannot reach the instance metadata (hop limit 1).
- Inbound only from CloudFront's VPC origin on each fleet's `ports.web`, and from each fleet's
  sandbox security group on that fleet's doors. No SSH key; port 22 closed.

The containers are `cos`'s: the module installs none.

## What the deployer role may do

Per fleet, and nothing else:

- `ssm:SendCommand` on the box with the `AWS-RunShellScript` document, and reading the command's
  output.
- Reading and writing the parameters under `/<name>/`.
- Lambda `UpdateFunctionCode` and `PublishVersion` on the fleet's sandbox function and checks
  function.
- CloudFront distribution tenants under the fleet's prefix.
- Pushing to the fleet's checks ECR repository.

## What the host's processes may do

Through the fleet's host role: the fleet's files bucket; invoking the fleet's sandbox and checks
functions; the fleet's log group; and what [stage 71](stages/71-models-vectors-mail-on-aws.md) adds
(SES, Bedrock). Never Secrets Manager, SSM, or anything of another fleet.

## What `cos` says when the parameter is wrong

`cos` reads the parameter before it changes anything and stops on the first parameter that does
not meet the contract, listing every problem at once, each naming the field and what it must be:

```
/composable-staging/deployment does not meet the deployment contract:
- box.instanceId is missing
- ports.web and ports.postgres are both 8081: each needs a port of its own
```

A missing parameter means the module has not been applied in that account and region. A number
too low lists the change for each number between the parameter's and the release's.

## Switches

The module's switches (`rds`, `multi_az`, `load_balancer`, `nat`, `fargate_host`) are off, and
contract 1 describes that shape only. A switch that changes what `cos` must do (Postgres off the
box, for one) adds its fields under a later contract number.
