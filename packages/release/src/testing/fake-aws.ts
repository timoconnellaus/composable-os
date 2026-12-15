// A fake of the AWS APIs the deploy engine calls (stage 70 step 4): SSM's parameters and Run
// Command, Lambda's functions, ECR's login, and an OCI registry for the image copies. One `fetch`
// answers them all, by host (`<service>.fake.aws`, `registry.fake.aws`, `source.fake.aws`): the
// engine's endpoint option points each service at it. What a command does on the box is the test's:
// `box` is given the script's text and answers as the box would. Nothing here checks a signature.
import { RESULT_LINE } from "../aws/ssm.ts";

export interface FakeBoxAnswer {
  stdout?: string;
  stderr?: string;
  code?: number;
}

export interface FakeLambdaFunction {
  codeSha256: string;
  imageUri?: string;
  versions: string[];
  vpc: { subnetIds: string[]; securityGroupIds: string[] };
  configurationChanges: unknown[];
}

export interface FakeAws {
  fetch: typeof fetch;
  endpoint: (service: string) => string;
  parameters: Map<string, { value: string; secure: boolean }>;
  /** Every script sent to the box, decoded, in order. */
  commands: { step: string; script: string }[];
  functions: Map<string, FakeLambdaFunction>;
  /** Blobs and manifests by repository, in the fleet's registry and the release's. */
  registries: Record<"source" | "target", Map<string, Map<string, Uint8Array>>>;
  /** Every call, as `<service> <action>`. */
  calls: string[];
  /** The fleet registry's host, as ECR names it. */
  registryHost: string;
}

export interface FakeAwsOptions {
  /** What the box answers to a script: by default, `COS-RESULT {"ok":true}`. */
  box?: (step: string, script: string) => FakeBoxAnswer | Promise<FakeBoxAnswer>;
}

/** The step a box script names on its second line (box.ts boxScript). */
export function stepOf(script: string): string {
  return /# cos-step: (.*)/.exec(script)?.[1] ?? "unknown";
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/x-amz-json-1.1" },
  });
const awsError = (type: string, status = 400, message = "") =>
  json({ __type: type, message }, status);

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Base64(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return btoa(String.fromCharCode(...digest));
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

/** Puts an image (one manifest and its blobs) in a registry of the fake; returns its digest. */
export async function putFakeImage(
  aws: FakeAws,
  which: "source" | "target",
  repository: string,
  layers: Uint8Array[],
): Promise<string> {
  const store = aws.registries[which];
  const repo = store.get(repository) ?? new Map<string, Uint8Array>();
  store.set(repository, repo);
  const config = new TextEncoder().encode(JSON.stringify({ architecture: "arm64", os: "linux" }));
  const blobs = [config, ...layers];
  const digests: string[] = [];
  for (const blob of blobs) {
    const d = `sha256:${await sha256Hex(blob)}`;
    repo.set(`blob:${d}`, blob);
    digests.push(d);
  }
  const manifest = new TextEncoder().encode(
    JSON.stringify({
      schemaVersion: 2,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      config: { digest: digests[0], mediaType: "application/vnd.oci.image.config.v1+json" },
      layers: digests.slice(1).map((digest) => ({ digest })),
    }),
  );
  const digest = `sha256:${await sha256Hex(manifest)}`;
  repo.set(`manifest:${digest}`, manifest);
  return digest;
}

export function fakeAws(options: FakeAwsOptions = {}): FakeAws {
  const aws: FakeAws = {
    fetch: null as unknown as typeof fetch,
    endpoint: (service) => `https://${service}.fake.aws`,
    parameters: new Map(),
    commands: [],
    functions: new Map(),
    registries: { source: new Map(), target: new Map() },
    calls: [],
    registryHost: "111122223333.dkr.ecr.ap-southeast-2.amazonaws.com",
  };
  const invocations = new Map<string, FakeBoxAnswer & { status: string }>();
  let commandCount = 0;
  let uploadCount = 0;
  const box =
    options.box ??
    ((): FakeBoxAnswer => ({ stdout: `${RESULT_LINE}${JSON.stringify({ ok: true })}\n` }));

  const ssm = async (target: string, body: Record<string, unknown>): Promise<Response> => {
    const action = target.replace("AmazonSSM.", "");
    aws.calls.push(`ssm ${action}`);
    if (action === "GetParameter") {
      const p = aws.parameters.get(String(body.Name));
      if (!p) return awsError("ParameterNotFound");
      const value = p.secure && body.WithDecryption !== true ? "(encrypted)" : p.value;
      return json({ Parameter: { Name: body.Name, Value: value } });
    }
    if (action === "PutParameter") {
      const name = String(body.Name);
      if (aws.parameters.has(name) && body.Overwrite !== true) {
        return awsError("ParameterAlreadyExists");
      }
      aws.parameters.set(name, { value: String(body.Value), secure: body.Type === "SecureString" });
      return json({ Version: 1 });
    }
    if (action === "GetParametersByPath") {
      const path = String(body.Path);
      const prefix = path.endsWith("/") ? path : `${path}/`;
      const all = [...aws.parameters.entries()].filter(([n]) => n.startsWith(prefix));
      const start = body.NextToken ? Number(body.NextToken) : 0;
      const size = Number(body.MaxResults ?? 10);
      const page = all.slice(start, start + size);
      return json({
        Parameters: page.map(([Name, p]) => ({
          Name,
          Value: p.secure && body.WithDecryption !== true ? "(encrypted)" : p.value,
        })),
        ...(start + size < all.length ? { NextToken: String(start + size) } : {}),
      });
    }
    if (action === "SendCommand") {
      const params = body.Parameters as { commands: string[] };
      const line = params.commands[0] ?? "";
      const encoded = /^echo (\S+) \| base64 -d \| bash$/.exec(line)?.[1];
      if (!encoded) return awsError("InvalidParameters");
      const script = new TextDecoder().decode(fromBase64(encoded));
      const step = stepOf(script);
      aws.commands.push({ step, script });
      const answer = await box(step, script);
      const id = `cmd-${++commandCount}`;
      const code = answer.code ?? 0;
      invocations.set(id, { ...answer, code, status: code === 0 ? "Success" : "Failed" });
      return json({ Command: { CommandId: id } });
    }
    if (action === "GetCommandInvocation") {
      const got = invocations.get(String(body.CommandId));
      if (!got) return awsError("InvocationDoesNotExist");
      return json({
        Status: got.status,
        StandardOutputContent: got.stdout ?? "",
        StandardErrorContent: got.stderr ?? "",
        ResponseCode: got.code,
      });
    }
    return awsError("UnknownOperation");
  };

  const lambda = async (method: string, url: URL, body: string): Promise<Response> => {
    const match = /^\/2015-03-31\/functions\/([^/]+)(\/.*)?$/.exec(url.pathname);
    if (!match) return awsError("ResourceNotFoundException", 404);
    const name = decodeURIComponent(match[1] as string);
    const rest = match[2] ?? "";
    aws.calls.push(`lambda ${method} ${rest || "/"} ${name}`);
    const fn = aws.functions.get(name);
    if (!fn) return awsError("ResourceNotFoundException", 404, `Function not found: ${name}`);
    if (method === "GET" && rest === "/configuration") {
      return json({
        CodeSha256: fn.codeSha256,
        LastUpdateStatus: "Successful",
        State: "Active",
        PackageType: fn.imageUri ? "Image" : "Zip",
        VpcConfig: { SubnetIds: fn.vpc.subnetIds, SecurityGroupIds: fn.vpc.securityGroupIds },
      });
    }
    const parsed = body ? (JSON.parse(body) as Record<string, unknown>) : {};
    if (method === "PUT" && rest === "/code") {
      if (typeof parsed.ZipFile === "string") {
        fn.codeSha256 = await sha256Base64(fromBase64(parsed.ZipFile));
      } else if (typeof parsed.ImageUri === "string") {
        fn.imageUri = parsed.ImageUri;
        fn.codeSha256 = parsed.ImageUri.split("@sha256:")[1] ?? "image";
      }
      return json({ CodeSha256: fn.codeSha256 });
    }
    if (method === "PUT" && rest === "/configuration") {
      const vpc = parsed.VpcConfig as
        | { SubnetIds: string[]; SecurityGroupIds: string[] }
        | undefined;
      // The deployer's IAM condition: a configuration change names the sandbox network.
      if (!vpc) return awsError("AccessDeniedException", 403, "no VpcConfig");
      fn.vpc = { subnetIds: vpc.SubnetIds, securityGroupIds: vpc.SecurityGroupIds };
      fn.configurationChanges.push(parsed);
      return json({});
    }
    if (method === "POST" && rest === "/versions") {
      if (parsed.CodeSha256 && parsed.CodeSha256 !== fn.codeSha256) {
        return awsError("PreconditionFailedException", 412);
      }
      const version = String(fn.versions.length + 1);
      fn.versions.push(fn.codeSha256);
      return json({ Version: version });
    }
    return awsError("UnknownOperation", 404);
  };

  const registry = async (
    which: "source" | "target",
    method: string,
    url: URL,
    body: Uint8Array | null,
  ): Promise<Response> => {
    const m = /^\/v2\/(.+?)\/(manifests|blobs)\/(.+)$/.exec(url.pathname);
    aws.calls.push(`registry ${which} ${method} ${url.pathname}`);
    if (!m) return new Response("not found", { status: 404 });
    const [, repository, kind, ref] = m as unknown as [string, string, string, string];
    const store = aws.registries[which];
    const repo = store.get(repository) ?? new Map<string, Uint8Array>();
    store.set(repository, repo);
    if (kind === "blobs" && ref === "uploads/" && method === "POST") {
      return new Response(null, {
        status: 202,
        headers: { location: `/v2/${repository}/blobs/uploads/${++uploadCount}` },
      });
    }
    if (kind === "blobs" && ref.startsWith("uploads/") && method === "PUT") {
      const digest = url.searchParams.get("digest") ?? "";
      const bytes = body ?? new Uint8Array();
      if (`sha256:${await sha256Hex(bytes)}` !== digest) {
        return new Response("digest mismatch", { status: 400 });
      }
      repo.set(`blob:${digest}`, bytes);
      return new Response(null, { status: 201 });
    }
    if (kind === "blobs") {
      const blob = repo.get(`blob:${ref}`);
      if (!blob) return new Response(null, { status: 404 });
      return new Response(method === "HEAD" ? null : (blob as BodyInit), { status: 200 });
    }
    if (method === "PUT") {
      const bytes = body ?? new Uint8Array();
      const digest = `sha256:${await sha256Hex(bytes)}`;
      repo.set(`manifest:${digest}`, bytes);
      if (!ref.startsWith("sha256:")) repo.set(`tag:${ref}`, new TextEncoder().encode(digest));
      return new Response(null, { status: 201 });
    }
    const manifest = repo.get(`manifest:${ref}`);
    if (!manifest) return new Response(null, { status: 404 });
    return new Response(manifest as BodyInit, {
      headers: { "content-type": "application/vnd.oci.image.manifest.v1+json" },
    });
  };

  aws.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const method = request.method;
    const raw =
      method === "GET" || method === "HEAD" ? null : new Uint8Array(await request.arrayBuffer());
    const text = raw ? new TextDecoder().decode(raw) : "";
    if (url.host === "ssm.fake.aws") {
      return ssm(request.headers.get("x-amz-target") ?? "", text ? JSON.parse(text) : {});
    }
    if (url.host === "lambda.fake.aws") return lambda(method, url, text);
    if (url.host === "ecr.fake.aws") {
      aws.calls.push("ecr GetAuthorizationToken");
      return json({
        authorizationData: [
          {
            authorizationToken: btoa("AWS:token"),
            proxyEndpoint: `https://${aws.registryHost}`,
          },
        ],
      });
    }
    if (url.host === aws.registryHost) return registry("target", method, url, raw);
    if (url.host === "source.fake.aws") return registry("source", method, url, raw);
    return new Response(`the fake AWS does not answer ${url.host}`, { status: 599 });
  }) as typeof fetch;
  return aws;
}

/** A sandbox function as the client commands make it (stage 70 step 5), in the fake. */
export function addFakeFunction(
  aws: FakeAws,
  name: string,
  vpc: FakeLambdaFunction["vpc"] = { subnetIds: [], securityGroupIds: [] },
): FakeLambdaFunction {
  const fn: FakeLambdaFunction = {
    codeSha256: "initial",
    versions: [],
    vpc,
    configurationChanges: [],
  };
  aws.functions.set(name, fn);
  return fn;
}
